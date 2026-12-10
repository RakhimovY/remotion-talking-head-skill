// Everything here is timed by the spoken words, copied from the transcript. Never by typed seconds.
export const config = {
  // punch zoom 1 -> 1.08 on this word, held to the end of its sentence
  zoom: [] as string[],
  // a picture or clip from public/ over the top half, from this word
  broll: [] as {on: string; src: string; seconds: number}[],
  // a sound from public/, made with `node scripts/loudness.mjs sfx`
  sfx: [] as {on: string; src: string}[],
  // no captions while the screen already shows these words
  hideCaptions: [] as string[],
};
