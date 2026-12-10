// node scripts/loudness.mjs master out/video.mp4      rewrites it at -14 LUFS, true peak <= -2 dBTP (limiter last)
// node scripts/loudness.mjs sfx in.wav public/x.wav   a sound effect 18 dB under the voice (-35 LUFS)
// node scripts/loudness.mjs measure file              prints LUFS and true peak
import {renameSync, rmSync} from "node:fs";
import {ffmpeg, loudness} from "./lib.mjs";

const MASTER = -14, SFX = -17 - 18;
const [mode, input, output] = process.argv.slice(2);

if (mode === "master" && input) {
  // one gain for the whole mix, so the balance stays, then a 4x oversampled limiter; repeated until it lands
  const temp = `${input}.master.mp4`;
  let gain = MASTER - loudness(input).lufs;
  for (let pass = 0; pass < 3; pass++) {
    ffmpeg("-i", input, "-map", "0:v", "-map", "0:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart",
      "-af", `aresample=192000,volume=${gain}dB,alimiter=limit=0.77:attack=1:release=60:level=disabled,aresample=48000`, temp);
    gain += MASTER - loudness(temp).lufs;
  }
  renameSync(temp, input);
  const {lufs, peak} = loudness(input);
  console.log(`${input}: ${lufs} LUFS, true peak ${peak} dBTP`);
} else if (mode === "sfx" && output) {
  // padded to 0.4 s: shorter sounds have no EBU R128 reading
  const temp = `${output}.pad.wav`;
  ffmpeg("-i", input, "-af", "apad=whole_dur=0.4", temp);
  const gain = SFX - loudness(temp).lufs;
  ffmpeg("-i", temp, "-af", `volume=${gain}dB`, output);
  rmSync(temp);
  console.log(`${output}: ${gain.toFixed(1)} dB -> ${SFX} LUFS`);
} else if (mode === "measure" && input) {
  console.log(loudness(input));
} else {
  console.error("usage: node scripts/loudness.mjs master <video> | sfx <in> <out> | measure <file>");
  process.exit(1);
}
