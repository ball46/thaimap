/** The slice of FontFaceSet this needs, so it can be driven without a browser. */
export interface FontEvents {
  ready: Promise<unknown>;
  addEventListener(type: "loadingdone", cb: () => void): void;
}

/** Canvas text drawn before a web font arrives uses a fallback face; redraw once fonts load. */
export function redrawWhenFontsLoad(fonts: FontEvents, redraw: () => void): void {
  fonts.ready.then(() => redraw());
  fonts.addEventListener("loadingdone", () => redraw());
}
