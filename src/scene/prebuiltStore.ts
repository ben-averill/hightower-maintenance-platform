// Shapes prepared during the site build (scripts/prebuildFrame.mjs), so the
// browser can skip the slowest parts of building the bike. This module has no
// imports on purpose: it loads with the page, ahead of the 3D code.
//
// Everything here is an optimization. A missing, stale or unreadable file, or
// a shape whose inputs have changed, falls back to building it live.

export const prebuiltFormatVersion = 1;

export type PrebuiltSection = [offset: number, length: number];
export type PrebuiltGeometryEntry = {
  kind: "geometry";
  key: string;
  vertexCount: number;
  indexCount: number;
  // Positions are stored as 16-bit steps between min and max on each axis.
  min: [number, number, number];
  max: [number, number, number];
  // Exact vertex colors, referenced by index, when the geometry has colors.
  palette: [number, number, number][] | null;
  position: PrebuiltSection;
  normal: PrebuiltSection;
  color: PrebuiltSection | null;
  index: PrebuiltSection;
};
export type PrebuiltPartsEntry = { kind: "parts"; key: string; parts: unknown };
export type PrebuiltEntry = PrebuiltGeometryEntry | PrebuiltPartsEntry;
export interface PrebuiltHeader { version: number; entries: PrebuiltEntry[] }

const magic = [0x48, 0x54, 0x50, 0x42]; // "HTPB"

// A short, stable key for a shape's inputs. Numbers are rounded to 10
// significant digits so that last-digit differences between JavaScript
// engines still find the prebuilt shape.
export function prebuiltKey(value: unknown): string {
  const text = JSON.stringify(value, (_key, item) =>
    typeof item === "number" && Number.isFinite(item) ? Number(item.toPrecision(10)) : item);
  // cyrb53: two independent 32-bit hashes combined into 53 bits.
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + ":" + text.length.toString(36);
}

// File layout, before gzip: "HTPB", header length (u32, little endian), the
// header as JSON, zero padding to a multiple of 4, then the binary sections.
export function packPrebuilt(header: PrebuiltHeader, sections: Uint8Array): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify(header));
  const start = Math.ceil((8 + json.length) / 4) * 4;
  const out = new Uint8Array(start + sections.length);
  out.set(magic, 0);
  new DataView(out.buffer).setUint32(4, json.length, true);
  out.set(json, 8);
  out.set(sections, start);
  return out;
}

export interface PrebuiltData { header: PrebuiltHeader; sections: Uint8Array }

export function unpackPrebuilt(bytes: Uint8Array): PrebuiltData | null {
  if (bytes.length < 8 || magic.some((value, i) => bytes[i] !== value)) return null;
  const length = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true);
  if (8 + length > bytes.length) return null;
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + length))) as PrebuiltHeader;
  if (header.version !== prebuiltFormatVersion || !Array.isArray(header.entries)) return null;
  const start = Math.ceil((8 + length) / 4) * 4;
  return { header, sections: bytes.subarray(start) };
}

let current: PrebuiltData | null = null;

export function registerPrebuilt(data: PrebuiltData | null) { current = data; }
export function prebuiltData() { return current; }

export function prebuiltParts<T>(key: string): T | undefined {
  const entry = current?.header.entries.find(item => item.kind === "parts" && item.key === key);
  return entry?.kind === "parts" ? entry.parts as T : undefined;
}

// Fetch and unpack the file. Resolves null, never rejects, so the page can
// always carry on and build the shapes itself.
export async function loadPrebuilt(url: string): Promise<PrebuiltData | null> {
  try {
    if (typeof DecompressionStream === "undefined") return null;
    const response = await fetch(url);
    if (!response.ok || !response.body) return null;
    const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
    const data = unpackPrebuilt(new Uint8Array(await new Response(stream).arrayBuffer()));
    registerPrebuilt(data);
    return data;
  } catch {
    return null;
  }
}
