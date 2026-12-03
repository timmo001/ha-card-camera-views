import {
  PTZ_MODES,
  type CameraViewsCardConfig,
  type HassEntity,
  type HomeAssistant,
  type ViewConfig,
} from "./types";

export const CARD_TYPE = "camera-views-card";

export const DEFAULTS = {
  inset: true,
  show_name: true,
  camera_view: "live",
  fit_mode: "contain",
  aspect_ratio: "16:9",
} as const;

const computeDomain = (entityId: string) => entityId.split(".", 1)[0];

/**
 * Checks a configuration and fills in the defaults. Views may be written as
 * plain entity ids. Throws an error the frontend shows in place of the card.
 */
export function normalizeConfig(
  config: Partial<CameraViewsCardConfig> & Record<string, unknown>
): CameraViewsCardConfig {
  if (!config || typeof config !== "object") {
    throw new Error("Invalid configuration");
  }
  let views: unknown = config.views;
  // A single `entity`, like the built-in camera cards take
  if (views === undefined && typeof config.entity === "string") {
    views = [config.entity];
  }
  if (!Array.isArray(views) || views.length === 0) {
    throw new Error("Add at least one camera under `views`");
  }
  const normalized: ViewConfig[] = views.map((view, index) => {
    const item: ViewConfig =
      typeof view === "string" ? { entity: view } : { ...(view as ViewConfig) };
    if (typeof item.entity !== "string") {
      throw new Error(`View ${index + 1} needs an \`entity\``);
    }
    if (item.entity && computeDomain(item.entity) !== "camera") {
      throw new Error(
        `View ${index + 1}: ${item.entity} is not a camera entity`
      );
    }
    if (
      item.ptz !== undefined &&
      !(PTZ_MODES as readonly unknown[]).includes(item.ptz) &&
      (typeof item.ptz !== "object" || item.ptz === null)
    ) {
      throw new Error(
        `View ${index + 1}: \`ptz\` is one of ${PTZ_MODES.join(", ")}, or actions`
      );
    }
    return item;
  });
  const { entity: _entity, ...rest } = config;
  return {
    ...DEFAULTS,
    ...rest,
    type: config.type ?? `custom:${CARD_TYPE}`,
    views: normalized,
  } as CameraViewsCardConfig;
}

/** The name to show for a view. */
export function viewName(
  hass: HomeAssistant,
  view: ViewConfig,
  stateObj?: HassEntity
): string {
  if (view.name) {
    return view.name;
  }
  if (stateObj) {
    // formatEntityName is newer than the oldest release the card supports
    if (typeof hass.formatEntityName === "function") {
      try {
        const name = hass.formatEntityName(stateObj);
        if (name) {
          return name;
        }
      } catch {
        // Fall back to the friendly name
      }
    }
    if (stateObj.attributes.friendly_name) {
      return stateObj.attributes.friendly_name as string;
    }
  }
  return view.entity || "Camera";
}

interface CameraKey {
  telephoto: boolean;
  stream: string;
  lens?: string;
}

// Reolink names its camera entities like `sub`, `telephoto_main` or
// `sub_lens_1`. Snapshot entities are the same picture, so they are skipped.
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
export function findRelatedCameras(
  hass: HomeAssistant,
  entityId: string
): string[] {
  const entities = hass.entities;
  const entry = entities?.[entityId];
  if (!entities || !entry?.device_id) {
    return [];
  }
  const siblings = Object.values(entities).filter(
    (other) =>
      other.entity_id !== entityId &&
      other.device_id === entry.device_id &&
      computeDomain(other.entity_id) === "camera" &&
      !other.hidden &&
      other.entity_id in hass.states
  );
  const own = parseKey(entry.translation_key);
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
  // Other integrations: only an entity that says it is a telephoto lens
  return siblings
    .filter((other) =>
      /tele/.test(`${other.translation_key ?? ""} ${other.entity_id}`)
    )
    .map((other) => other.entity_id);
}

/** Every camera, with the ones that are working first. */
export function listCameras(hass: HomeAssistant): string[] {
  return Object.keys(hass.states)
    .filter((entityId) => computeDomain(entityId) === "camera")
    .filter((entityId) => {
      const entry = hass.entities?.[entityId];
      const key = entry?.translation_key;
      return !entry?.hidden && !(key && key.includes("snapshots"));
    })
    .sort((a, b) => {
      const ua = hass.states[a].state === "unavailable" ? 1 : 0;
      const ub = hass.states[b].state === "unavailable" ? 1 : 0;
      return ua - ub || a.localeCompare(b);
    });
}

/** The views for one camera: the camera itself and its other lenses. */
export function viewsForCamera(
  hass: HomeAssistant,
  entityId: string
): ViewConfig[] {
  return [entityId, ...findRelatedCameras(hass, entityId)].map((entity) => ({
    entity,
  }));
}
