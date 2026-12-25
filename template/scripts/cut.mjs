// Cut the pauses, fillers and retakes out of one take, by waveform and words.
//   node scripts/cut.mjs raw/take.mp4 [--from "first words"] [--to "last words"] [--drop "words"]... [--no-retakes]
// Reads raw/take.mp4.words.json (scripts/transcribe.mjs). Writes public/take.mp4 (picture, 30 fps),
// public/voice.wav (cut speech at -17 LUFS), src/edit.json (kept parts with startFrom/endAt, retimed captions)
// and out/video.srt (subtitles).
// Pieces are named by their words, never by typed seconds.
import {createTikTokStyleCaptions, serializeSrt} from "@remotion/captions";
import {execFileSync} from "node:child_process";
import {mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {duration, ffmpeg, loudness, norm} from "./lib.mjs";

const FPS = 30;
const LONG = 0.25;                      // a pause: quiet for longer than this, s
const SENT = 0.4, INSIDE = 0.15;        // pause kept after a sentence end / inside a sentence
const HEAD = 0.05, TAIL = 0.15;         // pads before the first sound and after the last
const LEAD = 0.1, OUT = 0.2;            // pads when the piece is chosen with --from / --to
const SEAM = 0.02, EDGE = 0.066;        // audio fades at each seam / at the file's ends
const RESTART_WORDS = 8, RESTART_GAP = 0.3;
const FILLER = /^(э+м*|а?м+|u+[hm]+|h+m+|e+r+m*)$/;
const SPEECH_LUFS = -17;

const args = process.argv.slice(2);
const take = args.shift();
let from, to, retakes = true;
const drops = [];
while (args.length) {
  const flag = args.shift();
  if (flag === "--from") from = args.shift();
  else if (flag === "--to") to = args.shift();
  else if (flag === "--drop") drops.push(args.shift());
  else if (flag === "--no-retakes") retakes = false;
  else throw new Error(`unknown option ${flag}`);
}
if (!take) throw new Error('usage: node scripts/cut.mjs <take> [--from "words"] [--to "words"] [--drop "words"] [--no-retakes]');

let words = JSON.parse(readFileSync(`${take}.words.json`, "utf8"))
  .filter((w) => norm(w.text))
  .map((w) => ({text: w.text.trim(), s: w.startMs / 1000, e: w.endMs / 1000}));

// 10 ms loudness windows. Quiet = under the room floor + 8 dB, but at least 35 dB under the speech counts as quiet.
const pcm = ffmpeg("-i", take, "-vn", "-ac", "1", "-ar", "8000", "-f", "f32le", "-");
const samples = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length));
const db = Array.from({length: Math.floor(samples.length / 80)}, (_, i) => {
  let sum = 0;
  for (let k = i * 80; k < i * 80 + 80; k++) sum += samples[k] ** 2;
  return 20 * Math.log10(Math.sqrt(sum / 80) + 1e-9);
});
const sorted = [...db].sort((a, b) => a - b);
const percentile = (p) => sorted[Math.floor((sorted.length - 1) * p)];
const line = Math.max(percentile(0.1) + 8, percentile(0.95) - 35);
const quiet = db.map((v) => v < line);
const pauses = [];
for (let i = 0; i < quiet.length; i++) {
  if (!quiet[i]) continue;
  let j = i;
  while (j < quiet.length && quiet[j]) j++;
  if ((j - i) / 100 > LONG) pauses.push([i / 100, j / 100]);
  i = j;
}

// whisper's word spans often run over a pause: clip them to the sound.
for (const w of words) {
  for (const [a, b] of pauses) {
    if (w.s >= a && w.s < b && b < w.e) w.s = b;
    else if (a > w.s + 0.05 && a < w.e) w.e = a;
  }
}

// a run of words as one string, case and punctuation ignored -> [first index, last index]
function find(phrase, start = 0) {
  const p = norm(phrase);
  for (let i = start; i < words.length; i++) {
    let run = "";
    for (let j = i; j < words.length && p.startsWith((run += norm(words[j].text))); j++) if (run === p) return [i, j];
  }
  throw new Error(`"${phrase}" is not in the transcript:\n${words.slice(start).map((w) => w.text).join(" ")}`);
}

const first = from ? find(from)[0] : 0;
const last = to ? find(to, first)[1] : words.length - 1;
const outside = words.filter((_, i) => i < first || i > last);
words = words.slice(first, last + 1);

const removed = new Map(); // word -> why
for (const phrase of drops) {
  const [i, j] = find(phrase);
  for (let k = i; k <= j; k++) removed.set(words[k], "drop");
}
for (const w of words) if (FILLER.test(norm(w.text))) removed.set(w, "filler");

// A restart: a phrase's first word comes again within 8 words, after a pause or a cut-off word: keep the last try.
// A finished sentence is only a false take when the next one repeats it word for word ("I like tea. I like coffee." stays).
if (retakes) {
  const said = words.filter((w) => !removed.has(w));
  const ends = (w) => /[.?!]$/.test(w.text) && !/\.\.\.$/.test(w.text);
  for (let i = 0; i < said.length; i++) {
    if (i && !ends(said[i - 1]) && said[i].s - said[i - 1].e < RESTART_GAP) continue; // not the start of a phrase
    let again = 0;
    for (let j = i + 1; j <= i + RESTART_WORDS && j < said.length; j++) {
      const broke = said[j].s - said[j - 1].e >= RESTART_GAP || /(\.\.\.|…|-)$/.test(said[j - 1].text);
      if (!broke || norm(said[j].text) !== norm(said[i].text)) continue;
      const repeated = said.slice(i, j).every((w, k) => norm(w.text) === norm(said[j + k]?.text ?? ""));
      if (!ends(said[j - 1]) || repeated) again = j;
    }
    if (again) {
      for (let k = i; k < again; k++) removed.set(said[k], "retake");
      i = again - 1;
    }
  }
}

const kept = words.filter((w) => !removed.has(w));
if (!kept.length) throw new Error("no words left to keep");
const total = duration(take);
const sentenceEnd = (w) => /[.?!…]["')\]]*$/.test(w.text);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// where the piece starts and ends
const head = kept[0], tail = kept[kept.length - 1];
let start, stop;
if (from) start = head.s - LEAD;
else {
  // whisper often starts a word late: walk back while it still sounds
  let i = Math.floor(head.s * 100), gap = 0;
  const low = Math.max(0, i - 100);
  while (i > low && gap <= 5) gap = quiet[--i] ? gap + 1 : 0;
  start = Math.min(head.s, (i + gap) / 100) - HEAD;
}
if (to) stop = tail.e + OUT;
else {
  let i = Math.min(quiet.length, Math.floor((tail.e + 0.3) * 100)) - 1;
  while (i > 0 && quiet[i]) i--;
  stop = Math.max(tail.e, (i + 1) / 100) + TAIL;
}
// never reach into a word that was cut off the front or the back
for (const w of [...removed.keys(), ...outside]) {
  if (w.s < head.s) start = Math.max(start, Math.min(w.e, head.s));
  if (w.s > tail.s) stop = Math.min(stop, Math.max(w.s, tail.e));
}
start = Math.max(0, start);
stop = Math.min(total, stop);

const cuts = [];
// removed words: cut from just after the last kept word to just before the next
for (let k = 0; k + 1 < kept.length; k++) {
  const a = kept[k], b = kept[k + 1];
  const gone = words.filter((w) => removed.has(w) && w.s >= a.s && w.s < b.s);
  if (!gone.length) continue;
  const keep = sentenceEnd(a) ? SENT - HEAD : INSIDE - HEAD;
  cuts.push([clamp(a.e + keep, a.e, gone[0].s), clamp(b.s - HEAD, gone[gone.length - 1].e, b.s)]);
}
// pauses: keep SENT after a sentence end, INSIDE otherwise
for (const [a, b] of pauses) {
  const before = kept.filter((w) => w.s < (a + b) / 2).pop();
  if (!before || b >= stop) continue;
  const x = a + (sentenceEnd(before) ? SENT - HEAD : INSIDE - HEAD);
  if (b - HEAD > x) cuts.push([x, b - HEAD]);
}

// kept parts = the piece minus the cuts, on whole frames
const frame = (s) => Math.round(s * FPS);
const parts = [];
let at = frame(start);
for (const [a, b] of cuts.sort((p, q) => p[0] - q[0])) {
  if (frame(a) - at >= 2 && frame(a) < frame(stop)) parts.push([at, frame(a)]);
  at = Math.max(at, frame(b));
}
if (frame(stop) - at >= 2) parts.push([at, frame(stop)]);

// captions on the cut timeline
let offset = 0;
const captions = [];
for (const [a, b] of parts) {
  for (const w of kept) {
    const mid = clamp((w.s + w.e) / 2, w.s, w.s + 0.15);
    if (mid < a / FPS || mid >= b / FPS) continue;
    const startMs = Math.round((offset + clamp(w.s, a / FPS, b / FPS) - a / FPS) * 1000);
    const endMs = Math.round((offset + clamp(w.e, a / FPS, b / FPS) - a / FPS) * 1000);
    captions.push({text: ` ${w.text}`, startMs, endMs, timestampMs: startMs, confidence: null, pageBreakAfter: sentenceEnd(w)});
  }
  offset += (b - a) / FPS;
}

// the voice: the same parts with short fades at each seam, then two-pass loudnorm to the speech level
const graph = parts.map(([a, b], k) => {
  const len = (b - a) / FPS;
  const fadeIn = k === 0 ? EDGE : SEAM, fadeOut = k === parts.length - 1 ? EDGE : SEAM;
  return `[0:a]atrim=${a / FPS}:${b / FPS},asetpts=N/SR/TB,apad=whole_dur=${len},afade=t=in:d=${fadeIn},afade=t=out:st=${len - fadeOut}:d=${fadeOut}[p${k}];`;
}).join("") + parts.map((_, k) => `[p${k}]`).join("") + `concat=n=${parts.length}:v=0:a=1[out]`;
ffmpeg("-i", take, "-filter_complex", graph, "-map", "[out]", "-ar", "48000", "-ac", "2", "public/raw-voice.wav");
const target = `loudnorm=I=${SPEECH_LUFS}:TP=-1:LRA=20`;
const report = execFileSync("sh", ["-c", `ffmpeg -hide_banner -nostats -i public/raw-voice.wav -af ${target}:print_format=json -f null - 2>&1`], {encoding: "utf8"});
const m = JSON.parse(report.slice(report.lastIndexOf("{"), report.lastIndexOf("}") + 1));
ffmpeg("-i", "public/raw-voice.wav", "-af",
  `${target}:linear=true:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}`,
  "-ar", "48000", "public/voice.wav");
rmSync("public/raw-voice.wav");

// the picture: H.264 at 30 fps, long side 1920, phone rotation applied, so Studio and the render both read it
ffmpeg("-i", take, "-an", "-vf", "scale=1920:1920:force_original_aspect_ratio=decrease:force_divisible_by=2,fps=30",
  "-c:v", "libx264", "-crf", "18", "-g", "30", "-pix_fmt", "yuv420p", "public/take.mp4");
const [width, height] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", "public/take.mp4"], {encoding: "utf8"}).trim().split(",").map(Number);

writeFileSync("src/edit.json", JSON.stringify({
  width, height,
  parts: parts.map(([a, b]) => ({startFrom: +(a / FPS).toFixed(3), endAt: +(b / FPS).toFixed(3)})),
  captions,
}, null, 2) + "\n");

// subtitle file for upload: a new cue after every sentence, or once a cue runs past 3 s
const {pages} = createTikTokStyleCaptions({captions, combineTokensWithinMilliseconds: 3000});
mkdirSync("out", {recursive: true});
writeFileSync("out/video.srt", serializeSrt({lines: pages.map((p) => [{text: p.text, startMs: p.startMs, endMs: p.tokens.at(-1).toMs}])}) + "\n");

for (const why of ["retake", "filler", "drop"]) {
  const gone = words.filter((w) => removed.get(w) === why);
  if (gone.length) console.log(`${why}: ${gone.map((w) => `"${w.text}" at ${w.s.toFixed(1)}s`).join(", ")}`);
}
console.log(`kept: ${kept.map((w) => w.text).join(" ")}`);
console.log(`${total.toFixed(2)} s -> ${offset.toFixed(2)} s, ${parts.length} parts, voice ${loudness("public/voice.wav").lufs} LUFS`);
