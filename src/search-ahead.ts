import { useEffect, useRef } from "react";
import { searchApi } from "../shared/routes";
import { cancelPrefetch, prefetch } from "./lib";

const TYPING_PAUSE = 300;

/** Fetches results for a term being typed, so they are often ready by the time it is submitted. */
export function useSearchAhead(draft: string, shown = "") {
  const term = draft.trim();
  const asked = useRef<string>(undefined);
  useEffect(() => {
    // Submitting clears the header's field, so an empty one must not cancel the search being opened
    if (term.length < 2 || term === shown) return;
    const path = searchApi(term);
    if (asked.current && asked.current !== path) cancelPrefetch(asked.current);
    const timer = setTimeout(() => {
      asked.current = path;
      prefetch(path);
    }, TYPING_PAUSE);
    return () => clearTimeout(timer);
  }, [term, shown]);
}
