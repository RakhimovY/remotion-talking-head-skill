import {execFileSync, spawnSync} from "node:child_process";

export const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], {maxBuffer: 1 << 30});

export const duration = (file) =>
  Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], {encoding: "utf8"}));

// Integrated loudness (EBU R128) and true peak of a file.
export function loudness(file) {
  const {stderr} = spawnSync("ffmpeg", ["-nostats", "-i", file, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"], {encoding: "utf8"});
  const summary = stderr.slice(stderr.lastIndexOf("Summary:"));
  return {lufs: Number(/I:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1]), peak: Number(/Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(summary)?.[1])};
}

export const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
