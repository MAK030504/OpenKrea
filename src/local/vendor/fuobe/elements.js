// Adapted from Fuobe src/lib/catalog/elements.ts (MIT, public/LICENSE-Fuobe.txt).
// Restrict to visual references, keep description expansion for one-frame Wan drafts.
export function handleFor(name) {
  return (
    name
      .trim()
      .replace(/\s+/g, "_")
      .replace(/[^\p{L}\p{N}_-]/gu, "")
      .slice(0, 40) || "element"
  );
}

const MENTION = /@([\p{L}\p{N}_-]+)/gu;

/** Elements mentioned in a prompt, in order of first mention, without duplicates. */
export function findMentions(prompt, elements) {
  if (!prompt || !elements.length) return [];
  const byHandle = new Map(elements.map((e) => [e.handle.toLowerCase(), e]));
  const out = [];
  for (const m of prompt.matchAll(MENTION)) {
    const el = byHandle.get(m[1].toLowerCase());
    if (el && !out.includes(el)) out.push(el);
  }
  return out;
}

export function expandMentions(text, mentioned) {
  const seen = new Set();
  const rewrite = (text) => text.replace(MENTION, (whole, h) => {
    const el = mentioned.find((e) => e.handle.toLowerCase() === h.toLowerCase());
    if (!el) return whole;
    const first = !seen.has(el.id);
    seen.add(el.id);
    if (first && el.description) return `${el.name} (${el.description.replace(/[.\s]+$/, "")})`;
    return el.name;
  });
  return rewrite(text);
}
