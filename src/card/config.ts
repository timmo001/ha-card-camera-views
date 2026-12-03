/**
 * The card's configuration, checked and given its defaults, and the camera
 * lookups the card and its card picker suggestion use.
 *
 * @module
 */
import type { HassEntity } from "home-assistant-js-websocket";
import {
  any,
  array,
  assign,
  boolean,
  coerce,
  create,
  defaulted,
  enums,
  object,
  optional,
  record,
  refine,
  string,
  type,
  union,
  type Infer,
} from "superstruct";
import type { HomeAssistant, LovelaceCardConfig } from "../ha/types";

export const PTZ_MODES = [
  "auto",
  "none",
  "onvif",
  "amcrest",
  "foscam",
] as const;

export type PtzMode = (typeof PTZ_MODES)[number];

export const INSET_POSITIONS = [
  "top-right",
  "top-left",
  "bottom-right",
  "bottom-left",
] as const;

export type CornerPosition = (typeof INSET_POSITIONS)[number];

// Automatic is the top right, or the top left when the next view is there
export const NAME_POSITIONS = ["auto", ...INSET_POSITIONS] as const;

const computeDomain = (entityId: string) => entityId.split(".", 1)[0];

const baseLovelaceCardConfig = object({
  type: string(),
  view_layout: any(),
  layout_options: any(),
  grid_options: any(),
  visibility: any(),
  disabled: optional(any()),
});

const targetStruct = type({
  entity_id: optional(union([string(), array(string())])),
  device_id: optional(union([string(), array(string())])),
  area_id: optional(union([string(), array(string())])),
  floor_id: optional(union([string(), array(string())])),
  label_id: optional(union([string(), array(string())])),
});

const actionStruct = type({
  action: enums(["perform-action", "call-service", "none"]),
  perform_action: optional(string()),
  service: optional(string()),
  data: optional(record(string(), any())),
  service_data: optional(record(string(), any())),
  target: optional(targetStruct),
});

const customPtzStruct = object({
  up: optional(actionStruct),
  down: optional(actionStruct),
  left: optional(actionStruct),
  right: optional(actionStruct),
  zoom_in: optional(actionStruct),
  zoom_out: optional(actionStruct),
  stop: optional(actionStruct),
  home: optional(actionStruct),
});

/** PTZ written out as actions, for cameras the card doesn't know. */
export type CustomPtzConfig = Infer<typeof customPtzStruct>;

// An empty entity is a card just added from the picker, before a camera is set
const cameraEntityStruct = refine(
  string(),
  "camera entity",
  (entityId) =>
    entityId === "" ||
    computeDomain(entityId) === "camera" ||
    `${entityId} is not a camera entity`
);

// A view can be written as just its entity id
const viewStruct = coerce(
  type({
    entity: cameraEntityStruct,
    name: optional(string()),
    icon: optional(string()),
    ptz: optional(union([enums(PTZ_MODES), customPtzStruct])),
  }),
  string(),
  (entity) => ({ entity })
);

export type ViewConfig = Infer<typeof viewStruct>;

const cardConfigStruct = assign(
  baseLovelaceCardConfig,
  object({
    views: refine(
      array(viewStruct),
      "views",
      (views) => views.length > 0 || "Add at least one camera under `views`"
    ),
    inset: defaulted(boolean(), true),
    inset_position: defaulted(enums(INSET_POSITIONS), "top-right"),
    show_name: defaulted(boolean(), true),
    name_position: defaulted(enums(NAME_POSITIONS), "auto"),
    camera_view: defaulted(enums(["live", "auto"]), "live"),
    fit_mode: defaulted(enums(["contain", "cover"]), "contain"),
    aspect_ratio: defaulted(string(), "16:9"),
  })
);

export type CameraViewsCardConfig = Infer<typeof cardConfigStruct>;

/**
 * Checks a configuration and fills in the defaults. Throws an error the
 * frontend shows in place of the card.
 */
export const parseCardConfig = (
  config: LovelaceCardConfig
): CameraViewsCardConfig => create(config, cardConfigStruct);

// The options the editor shows, as written: each is left out until it's set
const editorOptionsStruct = type({
  inset: optional(boolean()),
  inset_position: optional(enums(INSET_POSITIONS)),
  show_name: optional(boolean()),
  name_position: optional(enums(NAME_POSITIONS)),
  camera_view: optional(enums(["live", "auto"])),
  fit_mode: optional(enums(["contain", "cover"])),
  aspect_ratio: optional(string()),
});

export type EditorOptions = Infer<typeof editorOptionsStruct>;

/** The options the editor shows, and what each is when it's left out. */
export const EDITOR_DEFAULTS = {
  inset: true,
  inset_position: "top-right",
  show_name: true,
  name_position: "auto",
  camera_view: "live",
  fit_mode: "contain",
  aspect_ratio: "16:9",
} as const satisfies Required<EditorOptions>;

const editorConfigStruct = assign(
  type({ type: string(), views: optional(array(viewStruct)) }),
  editorOptionsStruct
);

/**
 * A configuration as the editor reads it: anything else it holds is kept,
 * views written as entity ids become objects, and no defaults are added.
 */
export type EditorConfig = Infer<typeof editorConfigStruct>;

export const parseEditorConfig = (config: LovelaceCardConfig): EditorConfig =>
  create(config, editorConfigStruct);

/** The editor's options form's values, checked, as the form can send anything. */
export const parseEditorOptions = (value: EditorOptions): EditorOptions =>
  create(value, editorOptionsStruct);

/** One view from its sub-view's form, checked. */
export const parseView = (value: ViewConfig): ViewConfig =>
  create(value, viewStruct);

/** Whether a view's PTZ is a mode the editor can pick, not written actions. */
export const isPtzMode = (ptz: ViewConfig["ptz"]) =>
  ptz === undefined || PTZ_MODES.some((mode) => mode === ptz);

/** The name to show for a view. */
export const viewName = (
  hass: HomeAssistant,
  view: ViewConfig,
  stateObj?: HassEntity
): string =>
  view.name ||
  (stateObj &&
    (hass.formatEntityName?.(stateObj) || stateObj.attributes.friendly_name)) ||
  view.entity ||
  "Camera";

interface CameraKey {
  telephoto: boolean;
  stream: string;
  lens?: string;
}

// Reolink names its camera entities like `sub`, `telephoto_main` or
// `sub_lens_1`. Snapshot entities are the same picture, so they're skipped.
const parseKey = (key?: string): CameraKey | undefined => {
  if (!key || key.includes("snapshots")) {
    return undefined;
  }

  const match = /^(telephoto_)?([a-z]+)(?:_lens_(\d+))?$/.exec(key);

  if (!match) {
    return undefined;
  }

  return { telephoto: Boolean(match[1]), stream: match[2], lens: match[3] };
};

/**
 * Finds the other views of the same camera, such as the telephoto lens of a
 * camera with two lenses, from the entities of its device.
 */
export const findRelatedCameras = (
  hass: HomeAssistant,
  entityId: string
): string[] => {
  const deviceId = hass.entities[entityId]?.device_id;

  if (!deviceId) {
    return [];
  }

  const siblings = Object.values(hass.entities).filter(
    (other) =>
      other.entity_id !== entityId &&
      other.device_id === deviceId &&
      computeDomain(other.entity_id) === "camera" &&
      !other.hidden &&
      other.entity_id in hass.states
  );

  const own = parseKey(hass.entities[entityId].translation_key);

  if (own) {
    // The same stream through the other lens: `sub` with `telephoto_sub`,
    // or `sub_lens_0` with `sub_lens_1`
    return siblings
      .filter((other) => {
        const key = parseKey(other.translation_key);

        return (
          key !== undefined &&
          key.stream === own.stream &&
          (key.telephoto !== own.telephoto || key.lens !== own.lens)
        );
      })
      .map((other) => other.entity_id);
  }

  // Other integrations: only an entity that says it's a telephoto lens
  return siblings
    .filter((other) =>
      /tele/.test(`${other.translation_key ?? ""} ${other.entity_id}`)
    )
    .map((other) => other.entity_id);
};

/** Every camera, with the ones that are working first. */
export const listCameras = (hass: HomeAssistant): string[] =>
  Object.keys(hass.states)
    .filter((entityId) => {
      const entry = hass.entities[entityId];

      return (
        computeDomain(entityId) === "camera" &&
        !entry?.hidden &&
        !entry?.translation_key?.includes("snapshots")
      );
    })
    .sort((a, b) => {
      const unavailableA = hass.states[a].state === "unavailable" ? 1 : 0;
      const unavailableB = hass.states[b].state === "unavailable" ? 1 : 0;

      return unavailableA - unavailableB || a.localeCompare(b);
    });

/** The views for one camera: the camera itself and its other lenses. */
export const viewsForCamera = (
  hass: HomeAssistant,
  entityId: string
): ViewConfig[] =>
  [entityId, ...findRelatedCameras(hass, entityId)].map((entity) => ({
    entity,
  }));
