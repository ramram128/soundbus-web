import { useEffect, useState } from "react";

// A tiny router on the URL hash, so the site works on any static host and the Back button just works.
export function parse(hash) {
  const [path, qs] = hash.replace(/^#/, "").split("?");
  return { path: path || "/", query: Object.fromEntries(new URLSearchParams(qs || "")) };
}
export const qs = (obj) =>
  new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== "" && v != null)).toString();

export function navigate(to, { replace = false } = {}) {
  if (replace) window.location.replace("#" + to);
  else window.location.hash = to;
}
export function useRoute() {
  const [route, setRoute] = useState(() => parse(window.location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}
