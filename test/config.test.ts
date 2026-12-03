import { describe, expect, it } from "vitest";
import {
  findRelatedCameras,
  listCameras,
  normalizeConfig,
  viewName,
} from "../src/config";
import { mockHass } from "./fixtures";

describe("normalizeConfig", () => {
  it("fills in the defaults and accepts entity ids as views", () => {
    const config = normalizeConfig({
      type: "custom:camera-views-card",
      views: ["camera.a", { entity: "camera.b", name: "Tele" }],
    } as never);
    expect(config.views).toEqual([
      { entity: "camera.a" },
      { entity: "camera.b", name: "Tele" },
    ]);
    expect(config.inset).toBe(true);
    expect(config.camera_view).toBe("live");
  });

  it("takes a single entity like the built-in cards", () => {
    const config = normalizeConfig({ entity: "camera.a" } as never);
    expect(config.views).toEqual([{ entity: "camera.a" }]);
    expect("entity" in config).toBe(false);
  });

  it("refuses what is not a camera, or no views", () => {
    expect(() => normalizeConfig({ views: [] } as never)).toThrow(/at least one/);
    expect(() => normalizeConfig({ views: ["light.a"] } as never)).toThrow(/not a camera/);
    expect(() =>
      normalizeConfig({ views: [{ entity: "camera.a", ptz: "sideways" }] } as never)
    ).toThrow(/ptz/);
  });

  it("allows an empty entity, for a card just added from the picker", () => {
    expect(normalizeConfig({ views: [{ entity: "" }] } as never).views).toHaveLength(1);
  });
});

describe("cameras", () => {
  const hass = mockHass();

  it("finds the telephoto lens of the same stream", () => {
    expect(findRelatedCameras(hass, "camera.driveway_fluent")).toEqual([
      "camera.driveway_telephoto_fluent",
    ]);
    expect(findRelatedCameras(hass, "camera.driveway_telephoto_fluent")).toEqual([
      "camera.driveway_fluent",
    ]);
    expect(findRelatedCameras(hass, "camera.garden")).toEqual([]);
  });

  it("lists cameras without snapshot entities", () => {
    expect(listCameras(hass)).not.toContain("camera.driveway_snapshots");
    expect(listCameras(hass)).toContain("camera.garden");
  });

  it("names a view by its own name, then the entity", () => {
    expect(viewName(hass, { entity: "camera.garden", name: "Back" })).toBe("Back");
    expect(
      viewName(hass, { entity: "camera.garden" }, hass.states["camera.garden"])
    ).toBe("Garden");
  });
});
