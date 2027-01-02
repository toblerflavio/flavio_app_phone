/** Which page is open. The back gesture leads to the first one, and from there out of the app. */
import { useEffect, useState } from "react";
import { load, save } from "./store.ts";

const shownNow = () => (history.state as { tab?: string } | null)?.tab;

export function useTab(ids: string[]): { tab: string; visit: number; open: (to: string) => void } {
  const home = ids[0];
  const [at, setAt] = useState(() => {
    const last = load<string>("tab");
    return { tab: last && ids.includes(last) ? last : home, visit: 0 };
  });
  /** The same tab again starts it anew: everything closed, at the top. */
  function show(tab: string) {
    save("tab", tab);
    setAt((old) => ({ tab, visit: old.visit + 1 }));
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const back = () => {
      const tab = shownNow();
      show(tab && ids.includes(tab) ? tab : home);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  // opened on another tab: the first one goes behind it. Only at a tap, as Chrome skips steps
  // back that a page made without one
  useEffect(() => {
    if (at.tab === home || shownNow() === at.tab) return;
    const behind = () => {
      history.replaceState(null, "");
      history.pushState({ tab: at.tab }, "");
    };
    window.addEventListener("click", behind, { once: true, capture: true });
    return () => window.removeEventListener("click", behind, { capture: true });
  }, [at.tab]);

  function open(to: string) {
    if (to === home && shownNow()) return history.back(); // shows it (popstate)
    if (to !== home) {
      if (shownNow()) history.replaceState({ tab: to }, "");
      else history.pushState({ tab: to }, "");
    }
    show(to);
  }
  return { ...at, open };
}
