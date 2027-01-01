import { BufferGeometry, Float32BufferAttribute, Uint32BufferAttribute } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { MeshoptEncoder as Encoder } from "meshoptimizer/encoder";
import { prebuiltData, type PrebuiltGeometryEntry, type PrebuiltSection } from "./prebuiltStore";

// Compact, near-exact storage for one indexed mesh, using meshopt compression
// (the decoder ships with three). Positions keep 16 bits per axis across the
// mesh's bounding box, about 0.01 mm over the whole frame; normals keep
// 12-bit octahedral precision; vertex colors stay exact. Triangles and
// vertices are reordered for smaller files, which does not change the shape.

type Sections = { chunks: Uint8Array[]; length: number };
function section(sections: Sections, bytes: Uint8Array): PrebuiltSection {
  // Keep every section 4-byte aligned for the decoder.
  const padded = new Uint8Array(Math.ceil(bytes.length / 4) * 4);
  padded.set(bytes);
  const at: PrebuiltSection = [sections.length, bytes.length];
  sections.chunks.push(padded);
  sections.length += padded.length;
  return at;
}
export function createSections(): Sections { return { chunks: [], length: 0 }; }
export function joinSections(sections: Sections): Uint8Array {
  const out = new Uint8Array(sections.length);
  let offset = 0;
  for (const chunk of sections.chunks) { out.set(chunk, offset); offset += chunk.length; }
  return out;
}

export function encodeGeometry(encoder: typeof Encoder, key: string, geometry: BufferGeometry,
  sections: Sections): PrebuiltGeometryEntry | null {
  const source = geometry.getIndex(), positions = geometry.getAttribute("position"), normals = geometry.getAttribute("normal");
  if (!source || !positions || !normals || positions.itemSize !== 3 || normals.itemSize !== 3) return null;
  const colors = geometry.getAttribute("color");
  const index = new Uint32Array(source.array);
  const [remap, count] = encoder.reorderMesh(index, true, true);
  const moved = (attribute: { getX(i: number): number; getY(i: number): number; getZ(i: number): number; count: number }) => {
    const out = new Float64Array(count * 3);
    for (let i = 0; i < attribute.count; i++) {
      const at = remap[i]!;
      if (at === 0xffffffff) continue;
      out[at * 3] = attribute.getX(i); out[at * 3 + 1] = attribute.getY(i); out[at * 3 + 2] = attribute.getZ(i);
    }
    return out;
  };
  const position = moved(positions), normal = moved(normals);
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) for (let j = 0; j < 3; j++) {
    min[j] = Math.min(min[j]!, position[i * 3 + j]!); max[j] = Math.max(max[j]!, position[i * 3 + j]!);
  }
  const steps = new Uint16Array(count * 4);
  for (let i = 0; i < count; i++) for (let j = 0; j < 3; j++) {
    const range = max[j]! - min[j]!;
    steps[i * 4 + j] = range > 0 ? Math.round((position[i * 3 + j]! - min[j]!) / range * 65535) : 0;
  }
  const directions = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) directions.set(normal.subarray(i * 3, i * 3 + 3), i * 4);
  let palette: [number, number, number][] | null = null, color: PrebuiltSection | null = null;
  if (colors) {
    const values = moved(colors), lookup = new Map<string, number>(), slots = new Uint8Array(count * 4);
    palette = [];
    for (let i = 0; i < count; i++) {
      const rgb: [number, number, number] = [values[i * 3]!, values[i * 3 + 1]!, values[i * 3 + 2]!];
      const name = rgb.join(",");
      let slot = lookup.get(name);
      if (slot === undefined) {
        if (palette.length === 256) return null;
        slot = palette.length; palette.push(rgb); lookup.set(name, slot);
      }
      slots[i * 4] = slot;
    }
    color = section(sections, encoder.encodeGltfBuffer(slots, count, 4, "ATTRIBUTES"));
  }
  return {
    kind: "geometry", key, vertexCount: count, indexCount: index.length, min, max, palette, color,
    position: section(sections, encoder.encodeGltfBuffer(new Uint8Array(steps.buffer), count, 8, "ATTRIBUTES")),
    normal: section(sections, encoder.encodeGltfBuffer(encoder.encodeFilterOct(directions, count, 8, 12), count, 8, "ATTRIBUTES")),
    index: section(sections, encoder.encodeGltfBuffer(new Uint8Array(index.buffer), index.length, 4, "TRIANGLES")),
  };
}

type Decoder = typeof MeshoptDecoder;
export function decodeGeometry(decoder: Decoder, entry: PrebuiltGeometryEntry, sections: Uint8Array): BufferGeometry {
  const { vertexCount: count, min, max } = entry;
  const read = (at: PrebuiltSection) => sections.subarray(at[0], at[0] + at[1]);
  const steps = new Uint16Array(count * 4);
  decoder.decodeGltfBuffer(new Uint8Array(steps.buffer), count, 8, read(entry.position), "ATTRIBUTES");
  const position = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) for (let j = 0; j < 3; j++)
    position[i * 3 + j] = min[j]! + steps[i * 4 + j]! / 65535 * (max[j]! - min[j]!);
  const directions = new Int16Array(count * 4);
  decoder.decodeGltfBuffer(new Uint8Array(directions.buffer), count, 8, read(entry.normal), "ATTRIBUTES", "OCTAHEDRAL");
  const normal = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = directions[i * 4]! / 32767, y = directions[i * 4 + 1]! / 32767, z = directions[i * 4 + 2]! / 32767;
    const length = Math.hypot(x, y, z) || 1;
    normal[i * 3] = x / length; normal[i * 3 + 1] = y / length; normal[i * 3 + 2] = z / length;
  }
  const index = new Uint32Array(entry.indexCount);
  decoder.decodeGltfBuffer(new Uint8Array(index.buffer), entry.indexCount, 4, read(entry.index), "TRIANGLES");
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  if (entry.color && entry.palette) {
    const slots = new Uint8Array(count * 4), color = new Float32Array(count * 3);
    decoder.decodeGltfBuffer(slots, count, 4, read(entry.color), "ATTRIBUTES");
    for (let i = 0; i < count; i++) color.set(entry.palette[slots[i * 4]!]!, i * 3);
    geometry.setAttribute("color", new Float32BufferAttribute(color, 3));
  }
  geometry.setIndex(new Uint32BufferAttribute(index, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

const decoded = new Map<string, BufferGeometry>();

// Decode every prebuilt mesh once the decoder is ready, before the scene
// renders, because the scene builds its meshes synchronously.
export async function preparePrebuiltGeometry(): Promise<void> {
  const data = prebuiltData();
  if (!data) return;
  try {
    await MeshoptDecoder.ready;
    for (const entry of data.header.entries)
      if (entry.kind === "geometry" && !decoded.has(entry.key)) decoded.set(entry.key, decodeGeometry(MeshoptDecoder, entry, data.sections));
  } catch {
    decoded.clear();
  }
}

// Each caller gets its own copy, which it may dispose.
export function prebuiltGeometry(key: string): BufferGeometry | undefined {
  return decoded.get(key)?.clone();
}
