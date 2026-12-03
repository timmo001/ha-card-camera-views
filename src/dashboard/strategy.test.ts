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
    // One section three columns wide, with large cameras two to a row
    expect(view.max_columns).toBe(3);
    expect(view.sections).toHaveLength(1);
    expect(view.sections[0].column_span).toBe(3);
    expect(view.sections[0].cards).toEqual([
      {
        type: "custom:camera-views-card",
        views: [
          { entity: "camera.driveway_fluent" },
          { entity: "camera.driveway_telephoto_fluent" },
        ],
        grid_options: { columns: 18 },
      },
      {
        type: "picture-entity",
        entity: "camera.garden",
        camera_view: "live",
        show_state: false,
        grid_options: { columns: 18 },
      },
      {
        type: "custom:camera-views-card",
        views: [
          { entity: "camera.driveway_clear" },
          { entity: "camera.garden" },
        ],
        grid_options: { columns: 18 },
      },
    ]);
  });

  it("puts normal cameras three to a row", () => {
    const dashboard = generateDashboard(
      { type: "custom:camera-views", cameras: [{ entity: "camera.garden" }] },
      hass
    );

    expect(dashboard.views[0].sections[0].cards[0]).toMatchObject({
      grid_options: { columns: 12 },
    });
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
