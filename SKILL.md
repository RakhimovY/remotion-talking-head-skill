---
name: talking-head-edit
description: Use when editing a talking-head video, a camera take or a selfie recording into a vertical short or reel - cutting pauses, filler words (um, uh) and retakes, adding word-timed captions, fixing loudness, or doing any of this in Remotion.
---

# Talking-head edit on Remotion

Raw take in, 1080x1920 30 fps video out. Cuts come from the waveform and the words, never from seconds you type. The scripts hold the numbers, so run them and do not write your own ffmpeg cut.

Needs Node 18+, ffmpeg, git and cmake.

## Steps

**Set up.** Copy `template/` from this skill's folder to a new project folder, run `npm install` there, copy the take to `raw/take.mp4`. All commands below run in the project folder.

**Transcribe.** Always pass the language the speaker uses. If you don't know it, ask.

```bash
node scripts/transcribe.mjs raw/take.mp4 --lang en
```

The first run downloads whisper.cpp and a 1.6 GB model.

**Cut.**

```bash
node scripts/cut.mjs raw/take.mp4
```

It also writes `out/video.srt`, subtitles timed to the cut video, for the user to upload with it.

Read what it prints: every retake and filler it removed, then the kept text. The kept text must read as one clean script.

| You see | Rerun with |
|---|---|
| a bad take still in the kept text | `--drop "its exact words"` (repeatable, first match) |
| an intentional repetition listed as a retake | `--no-retakes`, plus `--drop` for the real ones |
| only part of the recording is wanted | `--from "first words" --to "last words"` |

A misheard word is fixed in `raw/take.mp4.words.json` (the `text` field), then cut again.

**Direct.** Edit `src/config.ts`. Everything is placed by a word or phrase from the kept text; the first match counts, so use a longer phrase to reach a later one. No b-roll or sounds from the user: use zooms only.

- `zoom`: punch zoom on the word that carries the point.
- `broll`: picture or clip over the top half while the speaker talks about it.
- `sfx`: first run `node scripts/loudness.mjs sfx raw/pop.wav public/pop.wav`.
- `hideCaptions`: phrases the screen already shows.

A vertical take fills the frame. A horizontal take sits full width at the bottom, and `src/Scene.tsx` fills the room above. The shipped scene is a placeholder: rewrite it to show what the speaker is saying.

**Review.** Run `npx remotion studio --no-open` in the background, give the user the URL it prints, and wait for their approval. Change what they ask and let them look again. Stop the Studio when you are done.

**Render** once, after approval:

```bash
npm run render    # out/video.mp4, mastered
```

Report the length before and after, and the loudness line it prints.

## Taste

- Something on screen moves on the speaker's words: a zoom, b-roll, the scene. Never decoration on a timer.
- Each phrase finishes before the next scene starts.
- Captions are the only text plates. No stickers, no labels, no title cards.
- No ordinal numbers on screen (1., 01, Step 2). Order is shown by order.
- The face stays uncovered.

## What the scripts already do

| | |
|---|---|
| Pause | quieter than the room floor + 8 dB (at least 35 dB under speech counts) for over 0.25 s |
| Pause left in | 0.4 s after a sentence, 0.15 s inside one |
| Pads | 0.05 s before the first word, 0.15 s after the last; 0.1 / 0.2 s with `--from` / `--to` |
| Seams | 20 ms audio fades, 66 ms at the start and end |
| Fillers | uh, um, hmm, э-э, эм |
| Retake | a phrase's first word again within 8 words after a 0.3 s gap: the last try stays |
| Loudness | speech -17 LUFS, sound effects 18 dB under it, master -14 LUFS with true peak -2 dBTP or lower, limiter last |
| Captions | word-timed, a few words per page |
