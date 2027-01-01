import { describe, expect, it } from "vitest";
import { Float32BufferAttribute, TorusKnotGeometry } from "three";
import { MeshoptEncoder } from "meshoptimizer/encoder";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { createSections, decodeGeometry, encodeGeometry, joinSections } from "./prebuiltGeometry";
import { packPrebuilt, prebuiltFormatVersion, prebuiltKey, unpackPrebuilt } from "./prebuiltStore";

describe("prebuilt shapes", () => {
  it("keys ignore last-digit float noise but not real changes", () => {
    expect(prebuiltKey({ a: [0.1 + 0.2, 1] })).toBe(prebuiltKey({ a: [0.3, 1] }));
    expect(prebuiltKey({ a: [0.3, 1] })).not.toBe(prebuiltKey({ a: [0.3001, 1] }));
  });
  it("round-trips a mesh within 16-bit position and 12-bit normal precision", async () => {
    await MeshoptEncoder.ready; await MeshoptDecoder.ready;
    const source = new TorusKnotGeometry(1, .3, 64, 12);
    const count = source.getAttribute("position").count, colors = new Float32Array(count * 3);
    const positions = source.getAttribute("position");
    for (let i = 0; i < count; i++) colors.set(positions.getX(i) > 0 ? [1, 1, 1] : [.18, .22, .2], i * 3);
    source.setAttribute("color", new Float32BufferAttribute(colors, 3));
    const sections = createSections(), entry = encodeGeometry(MeshoptEncoder, "knot", source, sections)!;
    const data = unpackPrebuilt(packPrebuilt({ version: prebuiltFormatVersion, entries: [entry] }, joinSections(sections)))!;
    const decoded = decodeGeometry(MeshoptDecoder, data.header.entries[0] as typeof entry, data.sections);
    expect(decoded.index!.count).toBe(source.index!.count);
    // Vertices are reordered, so match each one by position.
    const a = source.getAttribute("position"), b = decoded.getAttribute("position");
    const an = source.getAttribute("normal"), bn = decoded.getAttribute("normal");
    const ac = source.getAttribute("color"), bc = decoded.getAttribute("color");
    let worstDistance = 0, worstNormal = 1;
    for (let i = 0; i < a.count; i++) {
      const matches: number[] = [];
      for (let k = 0; k < b.count; k++)
        if (Math.hypot(a.getX(i) - b.getX(k), a.getY(i) - b.getY(k), a.getZ(i) - b.getZ(k)) < 1e-3) matches.push(k);
      expect(matches.length).toBeGreaterThan(0);
      const j = matches.reduce((best, k) => an.getX(i) * bn.getX(k) + an.getY(i) * bn.getY(k) + an.getZ(i) * bn.getZ(k)
        > an.getX(i) * bn.getX(best) + an.getY(i) * bn.getY(best) + an.getZ(i) * bn.getZ(best) ? k : best, matches[0]!);
      worstDistance = Math.max(worstDistance, Math.hypot(a.getX(i) - b.getX(j), a.getY(i) - b.getY(j), a.getZ(i) - b.getZ(j)));
      worstNormal = Math.min(worstNormal, an.getX(i) * bn.getX(j) + an.getY(i) * bn.getY(j) + an.getZ(i) * bn.getZ(j));
      expect([bc.getX(j), bc.getY(j), bc.getZ(j)]).toEqual([ac.getX(i), ac.getY(i), ac.getZ(i)]);
    }
    expect(worstDistance).toBeLessThan(3 / 65535 * 2);
    expect(worstNormal).toBeGreaterThan(Math.cos(.2 * Math.PI / 180));
  });
});
