import { describe, expect, it } from "vitest";
import { portraitAlpha } from "../src/lib/image/portrait-mask";

describe("passport portrait mask", () => {
  it("drops a high-confidence speck across a faint bridge while preserving the soft portrait edge", () => {
    const scores = new Float32Array([
      0, 0.9, 0.9, 0.0, 0.0, 0.0, 0.0,
      0, 0.9, 0.9, 0.4, 0.4, 0.9, 0.0,
      0, 0.9, 0.9, 0.0, 0.0, 0.0, 0.0,
    ]);
    const alpha = portraitAlpha(scores, 7, 3);
    expect(alpha[9]).toBe(255);
    expect(alpha[10]).toBeGreaterThan(0);
    expect(alpha[10]).toBeLessThan(255);
    expect(alpha[11]).toBe(0);
    expect(alpha[12]).toBe(0);
  });

  it("keeps diagonal detail on an off-centre subject without wrapping across rows", () => {
    const scores = new Float32Array([
      0, 0, 0, 0, 1,
      1, 0, 0, 1, 1,
      0, 0, 1, 0, 0,
    ]);
    const alpha = portraitAlpha(scores, 5, 3);
    expect(alpha[5]).toBe(0);
    for (const pixel of [4, 8, 9, 12]) expect(alpha[pixel]).toBe(255);
  });

  it("reports an empty detection instead of producing a blank print", () => {
    expect(() => portraitAlpha(new Float32Array(9), 3, 3)).toThrow();
  });
});
