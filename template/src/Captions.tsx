import {createTikTokStyleCaptions} from "@remotion/captions";
import {useCurrentFrame} from "remotion";
import {config} from "./config";
import {captions, FPS, said} from "./words";

// a few words per page, a new page after every sentence and pause
const {pages} = createTikTokStyleCaptions({captions, combineTokensWithinMilliseconds: 900, breakOnSilenceAfterMilliseconds: 500});

export const Captions = ({bottom}: {bottom: number}) => {
  const frame = useCurrentFrame();
  const ms = (frame / FPS) * 1000;
  const page = pages.find((p, i) => ms >= p.startMs && ms < (pages[i + 1]?.startMs ?? Infinity));
  if (!page) return null;
  const end = page.tokens[page.tokens.length - 1].toMs;
  // the whole page goes when it holds words the screen already shows
  const hidden = config.hideCaptions.map(said).some((w) => (page.startMs / 1000) * FPS < w.to && (end / 1000) * FPS > w.from);
  // leave the screen shortly after the last word, not at the next page
  if (hidden || ms > end + 700) return null;
  return (
    <div style={{position: "absolute", left: 60, right: 60, bottom, textAlign: "center"}}>
      <span style={{display: "inline-block", background: "rgba(20,20,20,0.9)", borderRadius: 16, padding: "14px 30px",
        font: "700 58px/1.25 Inter, Helvetica, Arial, sans-serif", color: "white", whiteSpace: "pre-wrap"}}>
        {page.tokens.map((t, i) => (
          <span key={t.fromMs} style={{opacity: ms >= t.fromMs ? 1 : 0.4}}>{i ? t.text : t.text.trimStart()}</span>
        ))}
      </span>
    </div>
  );
};
