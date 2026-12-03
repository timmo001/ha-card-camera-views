import { describe, expect, it } from "vitest";
import {
  isZoomed,
  panBy,
  transformOf,
  WHOLE,
  zoomStep,
  zoomTo,
} from "./picture-zoom";
import { steerCommand } from "./steer";

describe("picture zoom", () => {
  it("steps 25% at a time, from the whole picture back to it", () => {
    const in1 = zoomStep(WHOLE, 1);

    expect(in1.scale).toBe(1.25);
    expect(zoomStep(in1, -1)).toEqual(WHOLE);
    expect(zoomStep(WHOLE, -1)).toEqual(WHOLE);
  });

  it("keeps the point it zooms around where it is", () => {
    const at = { x: 0.25, y: -0.25 };
    const view = zoomTo(WHOLE, 2, at);

    // The content under `at` before is still under it after
    expect((at.x - view.x) / view.scale).toBeCloseTo(at.x);
    expect((at.y - view.y) / view.scale).toBeCloseTo(at.y);
  });

  it("can't be moved past the picture's edges", () => {
    const view = panBy(zoomTo(WHOLE, 2), 5, -5);

    expect(view).toEqual({ scale: 2, x: 0.5, y: -0.5 });
    expect(panBy(WHOLE, 1, 1)).toEqual(WHOLE);
  });

  it("stops at 800%", () => {
    expect(zoomTo(WHOLE, 20).scale).toBe(8);
    expect(zoomStep(zoomTo(WHOLE, 8), 1).scale).toBe(8);
  });

  it("only transforms a zoomed picture", () => {
    expect(isZoomed(WHOLE)).toBe(false);
    expect(transformOf(WHOLE)).toBe("");
    expect(transformOf({ scale: 2, x: 0.25, y: 0 })).toBe(
      "translate(25%, 0%) scale(2)"
    );
  });
});

describe("steerCommand", () => {
  const all = new Set(["up", "down", "left", "right"] as const);

  it("turns whichever way the drag has gone furthest", () => {
    expect(steerCommand(0.3, 0.1, all)).toBe("right");
    expect(steerCommand(-0.3, 0.1, all)).toBe("left");
    expect(steerCommand(0.1, -0.3, all)).toBe("up");
    expect(steerCommand(0.1, 0.3, all)).toBe("down");
  });

  it("stays still near where it started", () => {
    expect(steerCommand(0.02, -0.03, all)).toBeUndefined();
  });

  it("only turns ways the camera can go", () => {
    expect(steerCommand(0, 0.3, new Set(["left", "right"] as const))).toBe(
      undefined
    );
  });
});
