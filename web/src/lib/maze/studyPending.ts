/**
 * F-32 · DESIGN C-37 (12-04, user: "들어갈 때 예전 화면 잔상"): the server cannot know whether this browser walks the 3D
 * study, so it sends the plain S-01. Before the first paint, a small script in <head> marks <html data-study> where the
 * maze will likely run (the same tests as support.ts `mazeOn`, without opening a WebGL context): the plain home is then
 * hidden over the room's dark wood until the study's first frame (Flow clears the mark — also when the 3D cannot run).
 * If the page's code never comes, the mark goes by itself after STUDY_GIVE_UP_MS and the plain home shows.
 */
export const STUDY_PENDING_ATTR = "data-study";
export const STUDY_GIVE_UP_MS = 8000;

export const STUDY_PENDING_SCRIPT = `(function(){try{
var d=document.documentElement;if(location.pathname!=="/")return;
var p=null;try{p=localStorage.getItem("galpi.maze")}catch(e){}
if(p==="off")return;
if(!("WebGLRenderingContext" in window)||!(window.CSS&&CSS.supports&&CSS.supports("selector(:has(*))")))return;
if(p!=="on"){
if(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches)return;
var c=navigator.hardwareConcurrency;if(c&&c<=2)return;
var m=navigator.deviceMemory;if(m&&m<=2)return;}
d.setAttribute("${STUDY_PENDING_ATTR}","");
setTimeout(function(){d.removeAttribute("${STUDY_PENDING_ATTR}")},${STUDY_GIVE_UP_MS});
}catch(e){}})();`;

/** Flow: the plain home waits hidden (true) or shows (false). */
export function setStudyPending(on: boolean): void {
  if (typeof document === "undefined") return;
  document.documentElement.toggleAttribute(STUDY_PENDING_ATTR, on);
}
