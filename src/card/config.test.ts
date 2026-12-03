import { describe, expect, it } from "vitest";
import type { JsonValue } from "../ha/types";
import { mockHass } from "../test-fixtures";
import {
  findRelatedCameras,
  listCameras,
  parseCardConfig,
  parseEditorConfig,
  viewName,
} from "./config";

const parse = (config: Record<string, JsonValue>) =>
  parseCardConfig({ type: "custom:camera-views-card", ...config });

describe("parseEditorConfig", () => {
  it("keeps what it doesn't edit and adds no defaults", () => {
    const written = {
      type: "custom:camera-views-card",
      views: ["camera.a"],
      grid_options: { columns: 6 },
    };

    expect(parseEditorConfig(written)).toEqual({
      type: "custom:camera-views-card",
      views: [{ entity: "camera.a" }],
      grid_options: { columns: 6 },
    });
  });
});

describe("parseCardConfig", () => {
  it("fills in the defaults and accepts entity ids as views", () => {
    const config = parse({
      views: ["camera.a", { entity: "camera.b", name: "Tele" }],
    });

    expect(config.views).toEqual([
      { entity: "camera.a" },
      { entity: "camera.b", name: "Tele" },
    ]);
    expect(config.inset).toBe(true);
    expect(config.inset_position).toBe("top-right");
    expect(config.name_position).toBe("auto");
    expect(config.camera_view).toBe("live");
  });

  it("refuses what isn't a camera, or no views", () => {
    expect(() => parse({ views: [] })).toThrow(/at least one/);
    expect(() => parse({ views: ["light.a"] })).toThrow(/not a camera/);
    expect(() =>
      parse({ views: [{ entity: "camera.a", ptz: "sideways" }] })
    ).toThrow(/ptz/);
  });

  it("allows an empty entity, for a card just added from the picker", () => {
    expect(parse({ views: [{ entity: "" }] }).views).toHaveLength(1);
  });
});

describe("cameras", () => {
  const hass = mockHass();

  it("finds the telephoto lens of the same stream", () => {
    expect(findRelatedCameras(hass, "camera.driveway_fluent")).toEqual([
      "camera.driveway_telephoto_fluent",
    ]);
    expect(
      findRelatedCameras(hass, "camera.driveway_telephoto_fluent")
    ).toEqual(["camera.driveway_fluent"]);
    expect(findRelatedCameras(hass, "camera.garden")).toEqual([]);
  });

  it("lists cameras without snapshot entities", () => {
    expect(listCameras(hass)).not.toContain("camera.driveway_snapshots");
    expect(listCameras(hass)).toContain("camera.garden");
  });

  it("names a view by its own name, then the entity", () => {
    expect(viewName(hass, { entity: "camera.garden", name: "Back" })).toBe(
      "Back"
    );
    expect(
      viewName(hass, { entity: "camera.garden" }, hass.states["camera.garden"])
    ).toBe("Garden");
  });
});
