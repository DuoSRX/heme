// Sample pairs. A comes from the shared samples, B is encoded on the spot by the visitor's own copy of Heme.
export const SAMPLES = {
  compression: { source: "cliffside.jpg", name: "cliffside-q45.jpg", ops: "", format: "jpeg", quality: 45 },
  webp: { source: "citrus.png", name: "citrus-q70.webp", ops: "", format: "webp", quality: 70 },
  color: { source: "conservatory.webp", name: "conservatory-graded.webp", ops: "modulate:1,1.12,0,sharpen:0.8", format: "webp", quality: 92 },
};

/** @param {(file: File, recipe: object) => Promise<{buffer, mime} | null>} encode */
export async function samplePair(id, encode) {
  const { source, name, ...recipe } = SAMPLES[id];
  const response = await fetch(new URL(`../assets/samples/${source}`, import.meta.url));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const blob = await response.blob();
  const a = new File([blob], source, { type: blob.type });
  const made = await encode(a, recipe);
  return made && [a, new File([made.buffer], name, { type: made.mime })];
}
