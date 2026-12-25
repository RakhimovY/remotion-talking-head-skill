# Talking-head edit: a Claude Code skill for Remotion

Give Claude Code a raw take of you talking. Get back a vertical video with the pauses, "um"s and retakes cut out, word-timed captions and sound at the right level.

<img src="docs/demo.gif" alt="Side by side: the raw take with long pauses, 11.1 s, and the edited video with captions and a punch zoom, 5.8 s" width="450">

The raw take has long pauses, an "um" and a restarted sentence. The edit has none of them, plus word-timed captions and a punch zoom. Stock video from Pexels with a synthetic voice ([credits](docs/CREDITS.md)).

## What it does

- Transcribes on your machine with whisper.cpp, with word timings. No API key.
- Cuts pauses by the waveform, removes filler words, and keeps the last take when you restart a sentence.
- Cuts by words, so you can say "drop the part where I talk about pricing".
- Sets speech to -17 LUFS and the final file to -14 LUFS.
- Renders 1080x1920 at 30 fps with captions, punch zooms, b-roll and sound effects, each placed on a word.
- Shows you the edit in Remotion Studio before it renders.
- Writes `out/video.srt`, subtitles timed to the cut video, ready to upload with it.

## Install

You need Node 18+, ffmpeg, git and cmake (`brew install node ffmpeg git cmake`).

```bash
git clone https://github.com/RakhimovY/remotion-talking-head-skill ~/.claude/skills/talking-head-edit
```

## Quickstart

- **Record** a take on your phone or camera.
- **Ask** Claude Code: `Edit my talking-head video ~/Movies/take.mp4. I speak English.`
- **Wait** while it sets up the project, transcribes and cuts. The first run downloads a 1.6 GB speech model.
- **Watch** the edit in Remotion Studio and say what to change.
- **Approve.** It renders `out/video.mp4`.

### Without Claude Code

```bash
cp -R ~/.claude/skills/talking-head-edit/template my-video && cd my-video
npm install
mkdir raw && cp ~/Movies/take.mp4 raw/
node scripts/transcribe.mjs raw/take.mp4 --lang en
node scripts/cut.mjs raw/take.mp4
npm run studio
npm run render
```

## Learn more

- Guide: [How to edit a talking-head video with Claude Code](https://buildwithyerke.com/guides/talking-head-edit/)
- More from the author: [buildwithyerke.com](https://buildwithyerke.com)

## License

[MIT](LICENSE), Yerke Rakhimov.

Remotion has its [own license](https://remotion.dev/license): free for individuals and small teams, paid for larger companies.
