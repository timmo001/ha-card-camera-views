/**
 * A mocked `hass` for the unit tests: a Reolink camera with two lenses, PTZ
 * buttons and presets, and an ONVIF camera.
 *
 * @module
 */
import type { HassEntity } from "home-assistant-js-websocket";
import type {
  EntityRegistryDisplayEntry,
  HomeAssistant,
  JsonValue,
} from "./ha/types";

export interface Call {
  domain: string;
  service: string;
  data?: Record<string, JsonValue>;
}

const entity = (
  entity_id: string,
  state: string,
  attributes: HassEntity["attributes"] = {}
): HassEntity => ({
  entity_id,
  state,
  attributes,
  last_changed: "",
  last_updated: "",
  context: { id: "", parent_id: null, user_id: null },
});

const reolink = (
  entity_id: string,
  translation_key: string
): EntityRegistryDisplayEntry => ({
  entity_id,
  translation_key,
  device_id: "dev_driveway",
  platform: "reolink",
});

const PTZ_BUTTONS = [
  "ptz_left",
  "ptz_right",
  "ptz_up",
  "ptz_down",
  "ptz_zoom_in",
  "ptz_stop",
];

export const mockHass = (calls: Call[] = []): HomeAssistant => {
  const states = [
    entity("camera.driveway_fluent", "idle", { friendly_name: "Driveway" }),
    entity("camera.driveway_clear", "idle", {
      friendly_name: "Driveway clear",
    }),
    entity("camera.driveway_telephoto_fluent", "idle", {
      friendly_name: "Driveway telephoto",
    }),
    entity("camera.driveway_snapshots", "idle", {
      friendly_name: "Driveway snapshots",
    }),
    entity("camera.garden", "idle", { friendly_name: "Garden" }),
    ...PTZ_BUTTONS.map((key) => entity(`button.driveway_${key}`, "unknown")),
    entity("select.driveway_ptz_preset", "Gate", {
      options: ["Gate", "Street"],
    }),
  ];

  const entities = [
    reolink("camera.driveway_fluent", "sub"),
    reolink("camera.driveway_clear", "main"),
    reolink("camera.driveway_telephoto_fluent", "telephoto_sub"),
    reolink("camera.driveway_snapshots", "snapshots_sub"),
    ...PTZ_BUTTONS.map((key) => reolink(`button.driveway_${key}`, key)),
    reolink("select.driveway_ptz_preset", "ptz_preset"),
    { entity_id: "camera.garden", device_id: "dev_garden", platform: "onvif" },
  ];

  return {
    states: Object.fromEntries(states.map((item) => [item.entity_id, item])),
    entities: Object.fromEntries(
      entities.map((item) => [item.entity_id, item])
    ),
    callService: (domain, service, data) => {
      calls.push({ domain, service, data });

      return Promise.resolve({ context: { id: "" } });
    },
    formatEntityState: (stateObj) => stateObj.state,
  };
};
