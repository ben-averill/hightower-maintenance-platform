import { describe, expect, it } from "vitest";
import { sculptedFrame } from "./frameGeometry";
import { uncutSurface } from "./rockGuards";

describe("rock guard sampling surface", () => {
  it("drops only the drilled and cut features of the frame skin", () => {
    const body = sculptedFrame()[0]!;
    if (body.kind !== "profile") throw new Error("Expected carbon body");
    const surface = uncutSurface(body);
    expect(surface.bores).toBeUndefined();
    expect(surface.pockets).toBeUndefined();
    expect(surface.cradle?.tunnel).toBeUndefined();
    expect(surface.headSection?.boreRadius).toBeUndefined();
    expect(surface.headSection?.topSeatRadius).toBeUndefined();
    expect(surface.headSection?.bottomSeatRadius).toBeUndefined();
    const { bores: _b, pockets: _p, cradle, headSection, ...rest } = body;
    const { bores: _sb, pockets: _sp, cradle: surfaceCradle, headSection: surfaceHead, ...surfaceRest } = surface;
    expect(surfaceRest).toEqual(rest);
    expect(surfaceCradle).toEqual({ ...cradle, tunnel: undefined });
    expect(surfaceHead).toMatchObject({ top: headSection!.top, bottom: headSection!.bottom,
      topRadius: headSection!.topRadius, bottomRadius: headSection!.bottomRadius });
  });
});
