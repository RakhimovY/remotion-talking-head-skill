// Word timings and loudness of one recording.
//   node scripts/transcribe.mjs raw/take.mp4 --lang en
// Writes raw/take.mp4.words.json (Remotion Caption[], one entry per word) and raw/take.mp4.voice.json ({"lufs": -19.4}).
// The language is always passed: auto-detect can mishear it and silently translate the take.
// First run installs whisper.cpp and the large-v3-turbo model (about 1.6 GB) into ~/.cache/talking-head-whisper
// (or $WHISPER_DIR). Needs git, cmake and ffmpeg.
import {mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {homedir, tmpdir} from "node:os";
import path from "node:path";
import {downloadWhisperModel, installWhisperCpp, toCaptions, transcribe} from "@remotion/install-whisper-cpp";
import {duration, ffmpeg, loudness} from "./lib.mjs";

const WHISPER = process.env.WHISPER_DIR ?? path.join(homedir(), ".cache", "talking-head-whisper");
const VERSION = "1.7.6";
const MODEL = "large-v3-turbo";
// A short punctuated example keeps punctuation (cut.mjs needs sentence ends) and fillers in the transcript.
const PROMPT = {en: "Um, so, uh, hello. It's me.", ru: "Э-э, привет. Эм, это я."};

const [input, flag, lang] = process.argv.slice(2);
if (!input || flag !== "--lang" || !lang || lang === "auto") {
  console.error("usage: node scripts/transcribe.mjs <recording> --lang <en|ru|de|...>");
  process.exit(1);
}

await installWhisperCpp({to: WHISPER, version: VERSION, printOutput: false});
await downloadWhisperModel({model: MODEL, folder: WHISPER, printOutput: false});

// whisper.cpp reads 16 kHz mono wav. It can abort on a very short last window, so silence is padded at the end,
// and a second pad length is tried if it still does.
const tmp = mkdtempSync(path.join(tmpdir(), "transcribe-"));
const wav = path.join(tmp, "16k.wav");
let output;
for (const pad of [1, 1.5]) {
  ffmpeg("-i", input, "-vn", "-ar", "16000", "-ac", "1", "-af", `apad=pad_dur=${pad}`, "-c:a", "pcm_s16le", wav);
  try {
    output = await transcribe({
      inputPath: wav, whisperPath: WHISPER, whisperCppVersion: VERSION, model: MODEL, tokenLevelTimestamps: true,
      language: lang, printOutput: false, additionalArgs: PROMPT[lang] ? [["--prompt", PROMPT[lang]]] : [],
    });
    break;
  } catch (e) {
    if (pad === 1.5 || !/SIGABRT/.test(e.message)) throw e;
  }
}
rmSync(tmp, {recursive: true});

// One caption per token -> one per word: a token without a leading space continues the word before it.
const words = [];
for (const c of toCaptions({whisperCppOutput: output}).captions) {
  if (/^\s*\[_.*_\]\s*$/.test(c.text)) continue; // whisper's special tokens
  const prev = words[words.length - 1];
  if (prev && !/^\s/.test(c.text)) {
    prev.text += c.text;
    prev.endMs = c.endMs;
  } else words.push({...c, text: ` ${c.text.trim()}`});
}

// whisper's startMs closes every pause. The DTW time (timestampMs) is where the word really is, about 200 ms late.
let last = 0;
for (const w of words) {
  if (w.timestampMs !== null) w.startMs = Math.max(last, w.timestampMs - 200);
  last = w.startMs;
}
const end = duration(input) * 1000;
while (words.length && words[words.length - 1].startMs >= end) words.pop(); // made up in the padded silence
words.forEach((w, i) => {
  const next = words[i + 1]?.startMs ?? end;
  if (w.endMs <= w.startMs || w.endMs > next) w.endMs = words[i + 1] ? next : Math.min(w.startMs + 300, end);
});

const {lufs} = loudness(input);
writeFileSync(`${input}.words.json`, JSON.stringify(words, null, 2) + "\n");
writeFileSync(`${input}.voice.json`, JSON.stringify({lufs}) + "\n");
console.log(`${words.length} words, ${lufs} LUFS -> ${input}.words.json, ${input}.voice.json`);
console.log(words.map((w) => w.text).join("").trim());
