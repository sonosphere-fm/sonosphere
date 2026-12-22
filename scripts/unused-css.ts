const RULE = /([^{};]+)\{([^{}]*)\}/g;
const EMPTY_GROUP = /@(?:media|supports|container|starting-style)[^{};]*\{\}/g;
const GENERATED_CLASS = /\.(x[0-9a-z]+)(?![\w-])/g;

const classesIn = (css: string) => Array.from(css.matchAll(GENERATED_CLASS), (match) => match[1]!);

function splitSelectors(list: string) {
  const selectors: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const char = list[i];
    if (char === "\\") i++;
    else if (char === "(" || char === "[") depth++;
    else if (char === ")" || char === "]") depth--;
    else if (char === "," && !depth) {
      selectors.push(list.slice(start, i));
      start = i + 1;
    }
  }
  selectors.push(list.slice(start));
  return selectors;
}

// A class inside :not(), :is() or :where() may be optional, so only the ones outside decide whether a rule can match.
function outsideParentheses(selector: string) {
  let text = selector;
  for (let previous = ""; previous !== text; ) {
    previous = text;
    text = text.replace(/\([^()]*\)/g, "");
  }
  return text;
}

/** Drops the component library's rules for generated class names that no shipped script or page contains. */
export function dropUnusedClasses(css: string, library: string, shipped: Iterable<string>) {
  const unused = new Set(classesIn(library));
  for (const text of shipped) for (const [word] of text.matchAll(/[\w-]+/g)) unused.delete(word);

  let kept = css.replace(RULE, (rule, list: string, body: string) => {
    const selectors = splitSelectors(list);
    const live = selectors.filter((selector) => !classesIn(outsideParentheses(selector)).some((n) => unused.has(n)));
    if (live.length === selectors.length) return rule;
    return live.length ? `${live.join(",")}{${body}}` : "";
  });
  for (let previous = ""; previous !== kept; ) {
    previous = kept;
    kept = kept.replace(EMPTY_GROUP, "");
  }
  return kept;
}
