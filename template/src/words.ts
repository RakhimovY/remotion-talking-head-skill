import type {Caption} from "@remotion/captions";
import json from "./edit.json";

// written by scripts/cut.mjs
export const edit = json as {width: number; height: number; parts: {startFrom: number; endAt: number}[]; captions: Caption[]};
export const FPS = 30;
export const captions = edit.captions;

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// the frames where a word or phrase is said: its first occurrence
export function said(phrase: string) {
  const p = norm(phrase);
  for (let i = 0; i < captions.length; i++) {
    let run = "";
    for (let j = i; j < captions.length && p.startsWith((run += norm(captions[j].text))); j++) {
      if (run !== p) continue;
      return {from: Math.round((captions[i].startMs / 1000) * FPS), to: Math.round((captions[j].endMs / 1000) * FPS), index: j};
    }
  }
  throw new Error(`"${phrase}" is not in the captions`);
}

// the frame where the sentence of this word ends
export function sentenceEnd(index: number) {
  const last = captions.slice(index).find((c) => c.pageBreakAfter) ?? captions[captions.length - 1];
  return Math.round((last.endMs / 1000) * FPS);
}
