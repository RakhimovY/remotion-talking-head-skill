import {AbsoluteFill, Audio, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame} from "remotion";
import {Captions} from "./Captions";
import {config} from "./config";
import {Scene} from "./Scene";
import {edit, FPS, said, sentenceEnd} from "./words";

export {FPS};
const frames = edit.parts.map((p) => ({from: Math.round(p.startFrom * FPS), to: Math.round(p.endAt * FPS)}));
export const length = frames.reduce((n, p) => n + p.to - p.from, 0);

// a horizontal take keeps its whole frame, full width at the bottom; the scene gets the room above
const wide = edit.width > edit.height;
const videoHeight = wide ? Math.round((1080 * edit.height) / edit.width) : 1920;

const Take = () => {
  const frame = useCurrentFrame();
  const zoom = Math.max(1, ...config.zoom.map((word) => {
    const w = said(word);
    return frame < sentenceEnd(w.index) ? interpolate(frame, [w.from, w.from + 5], [1, 1.08], {extrapolateLeft: "clamp", extrapolateRight: "clamp"}) : 1;
  }));
  let at = 0;
  return (
    <div style={{position: "absolute", left: 0, bottom: 0, width: 1080, height: videoHeight, overflow: "hidden"}}>
      <AbsoluteFill style={{transform: `scale(${zoom})`, transformOrigin: "50% 40%"}}>
        {frames.map((p) => {
          const from = at;
          at += p.to - p.from;
          return (
            <Sequence key={p.from} from={from} durationInFrames={p.to - p.from} premountFor={FPS}>
              <OffthreadVideo src={staticFile("take.mp4")} trimBefore={p.from} muted style={{width: "100%", height: "100%", objectFit: "cover"}} />
            </Sequence>
          );
        })}
      </AbsoluteFill>
    </div>
  );
};

const Broll = ({src}: {src: string}) => {
  const frame = useCurrentFrame();
  const style = {width: "100%", height: "100%", objectFit: "cover" as const, transform: `scale(${1 + frame * 0.001})`};
  return (
    <div style={{position: "absolute", left: 0, top: 0, width: 1080, height: 960, overflow: "hidden"}}>
      {/\.(mp4|mov|webm)$/i.test(src) ? <OffthreadVideo src={staticFile(src)} muted style={style} /> : <Img src={staticFile(src)} style={style} />}
    </div>
  );
};

export const Talk = () => {
  if (!length) return <AbsoluteFill style={{color: "white", background: "black", fontSize: 48, padding: 80}}>Run scripts/cut.mjs first.</AbsoluteFill>;
  return (
    <AbsoluteFill style={{background: "#14161a"}}>
      {wide ? <Scene height={1920 - videoHeight} /> : null}
      <Take />
      {config.broll.map((b) => (
        <Sequence key={b.on + b.src} from={said(b.on).from} durationInFrames={Math.round(b.seconds * FPS)} premountFor={FPS}>
          <Broll src={b.src} />
        </Sequence>
      ))}
      <Captions bottom={wide ? videoHeight + 40 : 480} />
      <Audio src={staticFile("voice.wav")} />
      {config.sfx.map((s) => (
        <Sequence key={s.on + s.src} from={said(s.on).from}>
          <Audio src={staticFile(s.src)} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
