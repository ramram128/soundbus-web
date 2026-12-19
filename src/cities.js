import { useEffect, useState } from "react";
import { qs } from "./router.js";

// Lists of places are remembered for the whole visit, so going back or changing the date is instant.
const cache = new Map();
function remember(key, load) {
  if (!cache.has(key)) {
    cache.set(
      key,
      load().catch((e) => {
        cache.delete(key);
        throw e;
      })
    );
  }
  return cache.get(key);
}
function useLoaded(key, load, enabled = true) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!enabled || !key) {
      setList([]);
      return undefined;
    }
    let alive = true;
    setLoading(true);
    remember(key, load)
      .then((rows) => alive && setList(rows))
      .catch(() => alive && setList([]))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [key, enabled]);
  return { list, loading };
}
const rows = async (exec, path) => {
  const r = await exec("GET", path);
  if (!r.ok) throw new Error("load");
  return r.body;
};

export const useOrigins = (exec, date) =>
  useLoaded(`o:${date}`, () => rows(exec, `/origins?${qs({ date })}`), !!date);
export const useDestinations = (exec, from, date) =>
  useLoaded(`d:${from}:${date}`, () => rows(exec, `/destinations?${qs({ from, date })}`), !!from && !!date);
export const useAllStations = (exec, enabled) =>
  useLoaded("all", () => rows(exec, "/stations"), enabled);
