/**
 * Lightweight local text embedding (hashed bag-of-words) for directory search.
 * Runs entirely in the browser; no AI or network calls.
 */
export const generateEmbeddings = async (input: string): Promise<number[] | null> => {
  if (!input || input.trim().length === 0) return null;
  const dims = 256;
  const v = new Array(dims).fill(0);
  const words = input.toLowerCase().match(/[a-z0-9]+/g) || [];
  for (const w of words) {
    let h = 2166136261;
    for (let i = 0; i < w.length; i++) { h ^= w.charCodeAt(i); h = Math.imul(h, 16777619); }
    v[Math.abs(h) % dims] += 1;
  }
  const n = Math.sqrt(v.reduce((acc, x) => acc + x * x, 0)) || 1;
  return v.map((x) => x / n);
};
