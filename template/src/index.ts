// Entry point for `remotion studio` and `remotion render`: it hands Remotion the one composition in Root.tsx.
import {registerRoot} from "remotion";
import {Root} from "./Root";

registerRoot(Root);
