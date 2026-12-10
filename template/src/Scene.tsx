import {spring, useCurrentFrame} from "remotion";
import {captions, FPS} from "./words";

// The room above a horizontal take. This is a starting point: replace it with what the speaker is talking about.
// Here every spoken word adds a bar, and a new sentence starts over.
export const Scene = ({height}: {height: number}) => {
  const frame = useCurrentFrame();
  const words = captions.filter((c) => (c.startMs / 1000) * FPS <= frame);
  let start = words.length - 1;
  while (start > 0 && !words[start - 1].pageBreakAfter) start--;
  const sentence = words.slice(Math.max(0, start));
  return (
    <div style={{position: "absolute", left: 90, right: 90, top: 0, height, display: "flex", flexDirection: "column", justifyContent: "center", gap: 22}}>
      {sentence.slice(-10).map((w) => {
        const grow = spring({frame: frame - Math.round((w.startMs / 1000) * FPS), fps: FPS, config: {damping: 14}});
        return <div key={w.startMs} style={{height: 54, borderRadius: 27, background: "#f4b942", width: `${grow * Math.min(100, 12 + w.text.trim().length * 9)}%`}} />;
      })}
    </div>
  );
};
