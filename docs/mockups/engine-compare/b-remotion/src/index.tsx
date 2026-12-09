import { registerRoot, Composition } from "remotion";
import { F2, type SB } from "./F2";
import sb from "../../storyboard.json";

const Root = () => (
  <Composition id="F2" component={F2} durationInFrames={210} fps={30} width={960} height={640}
    defaultProps={sb as SB} />
);
registerRoot(Root);
