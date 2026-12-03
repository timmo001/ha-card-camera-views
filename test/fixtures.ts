import type { HomeAssistant } from "../src/types";

export interface Call {
  domain: string;
  service: string;
  data?: Record<string, unknown>;
}

/** A home with a Reolink camera with two lenses, and an ONVIF camera. */
export function mockHass(calls: Call[] = []): HomeAssistant {
  const camera = (entity_id: string, friendly_name: string) => ({
    entity_id,
    state: "idle",
    attributes: { friendly_name },
  });
  const states = {
    "camera.driveway_fluent": camera("camera.driveway_fluent", "Driveway"),
    "camera.driveway_clear": camera("camera.driveway_clear", "Driveway clear"),
    "camera.driveway_telephoto_fluent": camera(
      "camera.driveway_telephoto_fluent",
      "Driveway telephoto"
    ),
    "camera.driveway_snapshots": camera("camera.driveway_snapshots", "Driveway snapshots"),
    "camera.garden": camera("camera.garden", "Garden"),
    "button.driveway_ptz_left": { entity_id: "button.driveway_ptz_left", state: "unknown", attributes: {} },
    "button.driveway_ptz_right": { entity_id: "button.driveway_ptz_right", state: "unknown", attributes: {} },
    "button.driveway_ptz_up": { entity_id: "button.driveway_ptz_up", state: "unknown", attributes: {} },
    "button.driveway_ptz_down": { entity_id: "button.driveway_ptz_down", state: "unknown", attributes: {} },
    "button.driveway_ptz_zoom_in": { entity_id: "button.driveway_ptz_zoom_in", state: "unknown", attributes: {} },
    "button.driveway_ptz_stop": { entity_id: "button.driveway_ptz_stop", state: "unknown", attributes: {} },
    "select.driveway_ptz_preset": {
      entity_id: "select.driveway_ptz_preset",
      state: "Gate",
      attributes: { options: ["Gate", "Street"] },
    },
  };
  const reolink = (entity_id: string, translation_key: string) => ({
    entity_id,
    translation_key,
    device_id: "dev_driveway",
    platform: "reolink",
  });
  const entities = {
    "camera.driveway_fluent": reolink("camera.driveway_fluent", "sub"),
    "camera.driveway_clear": reolink("camera.driveway_clear", "main"),
    "camera.driveway_telephoto_fluent": reolink("camera.driveway_telephoto_fluent", "telephoto_sub"),
    "camera.driveway_snapshots": reolink("camera.driveway_snapshots", "snapshots_sub"),
    "button.driveway_ptz_left": reolink("button.driveway_ptz_left", "ptz_left"),
    "button.driveway_ptz_right": reolink("button.driveway_ptz_right", "ptz_right"),
    "button.driveway_ptz_up": reolink("button.driveway_ptz_up", "ptz_up"),
    "button.driveway_ptz_down": reolink("button.driveway_ptz_down", "ptz_down"),
    "button.driveway_ptz_zoom_in": reolink("button.driveway_ptz_zoom_in", "ptz_zoom_in"),
    "button.driveway_ptz_stop": reolink("button.driveway_ptz_stop", "ptz_stop"),
    "select.driveway_ptz_preset": reolink("select.driveway_ptz_preset", "ptz_preset"),
    "camera.garden": { entity_id: "camera.garden", device_id: "dev_garden", platform: "onvif" },
  };
  return {
    states,
    entities,
    config: { version: "2026.12.0" },
    callService: async (domain, service, data) => {
      calls.push({ domain, service, data });
    },
  } as HomeAssistant;
}
