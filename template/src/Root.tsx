import {Composition} from "remotion";
import {FPS, length, Talk} from "./Talk";

export const Root = () => (
  <Composition id="Talk" component={Talk} width={1080} height={1920} fps={FPS} durationInFrames={Math.max(1, length)} />
);
