import { THEME_STORAGE_KEY } from "@/lib/theme";

// Runs synchronously while the browser parses <head>, before first paint.
// "dark" / "light" become data-theme; anything else (or no storage, e.g.
// private mode) leaves the attribute off so CSS follows the OS preference.
const script = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t)}catch(e){}document.documentElement.classList.add("m-enter","js")})()`;
// "m-enter" turns on the hero's one-time entrance (globals.css) only when
// scripts run, so the hero is never left hidden without JS. "js" shows
// script-only controls such as the footer's cookie settings button.

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
