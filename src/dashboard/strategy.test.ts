import { describe, expect, it } from "vitest";
import { generateDashboard, resolveCameras } from "./strategy";
import { mockHass } from "../test-fixtures";

describe("camera dashboard", () => {
  const hass = mockHass();

  it("shows every camera once, with its other lenses as views", () => {
    const cameras = resolveCameras({}, hass);
    expect(cameras.map((camera) => camera.views)).toEqual([
      ["camera.driveway_clear"],
      ["camera.driveway_fluent", "camera.driveway_telephoto_fluent"],
      ["camera.garden"],
    ]);
  });

  it("uses the card picked for each camera", () => {
    const dashboard = generateDashboard(
      {
        type: "custom:camera-views",
        title: "Outside",
        size: "large",
        cameras: [
          { entity: "camera.driveway_fluent" },
          { entity: "camera.garden", card: "default" },
          { entity: "camera.driveway_clear", views: ["camera.garden"] },
        ],
      },
      hass
    );

    const view = dashboard.views[0];
    expect(dashboard.title).toBe("Outside");
    expect(view.type).toBe("sections");
    expect(view.sections.map((section) => section.column_span)).toEqual([
      2, 2, 2,
    ]);
    expect(view.sections.map((section) => section.cards[0])).toEqual([
      {
        type: "custom:camera-views-card",
        views: [
          { entity: "camera.driveway_fluent" },
          { entity: "camera.driveway_telephoto_fluent" },
        ],
        grid_options: { columns: "full" },
      },
      {
        type: "picture-entity",
        entity: "camera.garden",
        camera_view: "live",
        show_state: false,
        grid_options: { columns: "full" },
      },
      {
        type: "custom:camera-views-card",
        views: [
          { entity: "camera.driveway_clear" },
          { entity: "camera.garden" },
        ],
        grid_options: { columns: "full" },
      },
    ]);
  });

  it("says so when there are no cameras", () => {
    const dashboard = generateDashboard(
      { type: "custom:camera-views" },
      { ...hass, states: {}, entities: {} }
    );

    expect(dashboard.views[0].sections[0].cards[0]).toMatchObject({
      type: "markdown",
    });
  });
});
