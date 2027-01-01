// Runs during the site build only (scripts/prebuildFrame.mjs), never in the
// browser: builds the slowest shapes once and stores them for the page.
import type { MeshoptEncoder } from "meshoptimizer/encoder";
import { proceduralModel } from "./model";
import { builtRockGuards } from "./rockGuards";
import { profileGeometry } from "./profileGeometry";
import { createSections, encodeGeometry, joinSections } from "./prebuiltGeometry";
import { packPrebuilt, prebuiltFormatVersion, prebuiltKey, type PrebuiltEntry } from "./prebuiltStore";

export function prebuildFrame(encoder: typeof MeshoptEncoder): { file: Uint8Array; summary: string[] } {
  const entries: PrebuiltEntry[] = [], sections = createSections(), summary: string[] = [];
  // Rock guards are sampled while the model module loads.
  for (const { input, parts } of builtRockGuards) {
    entries.push({ kind: "parts", key: prebuiltKey(input), parts });
    summary.push(`rock guards: ${parts.length} parts`);
  }
  // Frame bodies with a head tube carry the drilled bore and bearing seats,
  // by far the slowest shapes to build in the browser.
  for (const binding of proceduralModel) for (const shape of binding.primitives) {
    if (shape.kind !== "profile" || !shape.headSection) continue;
    const { assembly: _assembly, color: _color, roughness: _roughness, metalness: _metalness, ...inputs } = shape;
    const geometry = profileGeometry(shape);
    const entry = encodeGeometry(encoder, prebuiltKey(inputs), geometry, sections);
    geometry.dispose();
    if (!entry) continue;
    entries.push(entry);
    summary.push(`${binding.slotId} body: ${entry.vertexCount} vertices, ${entry.indexCount / 3} triangles`);
  }
  return { file: packPrebuilt({ version: prebuiltFormatVersion, entries }, joinSections(sections)), summary };
}
