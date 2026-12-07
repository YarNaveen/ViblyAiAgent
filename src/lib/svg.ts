import { demoArtSvg } from "./demo-art";
/** Abstract poster background as a data URL (no image provider needed). */
export const svgUrl = (prompt: string, aspect: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(demoArtSvg(prompt, aspect))}`;
