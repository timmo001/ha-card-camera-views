// The parts of the frontend's `hass` object this card uses. The frontend has
// no published types for custom cards, so these are kept to what is read.

export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
  last_changed?: string;
  last_updated?: string;
}

export interface EntityRegistryDisplayEntry {
  entity_id: string;
  name?: string;
  device_id?: string;
  area_id?: string;
  hidden?: boolean;
  entity_category?: string;
  translation_key?: string;
  platform?: string;
}

export interface DeviceRegistryEntry {
  id: string;
  name?: string | null;
  name_by_user?: string | null;
  area_id?: string | null;
}

export interface HomeAssistant {
  states: Record<string, HassEntity>;
  entities?: Record<string, EntityRegistryDisplayEntry>;
  devices?: Record<string, DeviceRegistryEntry>;
  config: { version: string; location_name?: string };
  language?: string;
  locale?: { language: string };
  themes?: { darkMode?: boolean };
  callService(
    domain: string,
    service: string,
    serviceData?: Record<string, unknown>,
    target?: Record<string, unknown>
  ): Promise<unknown>;
  formatEntityState?(stateObj: HassEntity, state?: string): string;
  // Added in newer releases; checked before use.
  formatEntityName?(stateObj: HassEntity, name?: unknown): string;
}

/** A Home Assistant action, in the same shape as `tap_action`. */
export interface ActionConfig {
  action: "perform-action" | "call-service" | "none";
  perform_action?: string;
  service?: string;
  data?: Record<string, unknown>;
  service_data?: Record<string, unknown>;
  target?: Record<string, unknown>;
}

export const PTZ_MODES = ["auto", "none", "onvif", "amcrest", "foscam"] as const;
export type PtzMode = (typeof PTZ_MODES)[number];

export type PtzDirection = "up" | "down" | "left" | "right";
export type PtzZoom = "zoom_in" | "zoom_out";

/** PTZ written out as actions, for cameras the card does not know. */
export interface CustomPtzConfig {
  up?: ActionConfig;
  down?: ActionConfig;
  left?: ActionConfig;
  right?: ActionConfig;
  zoom_in?: ActionConfig;
  zoom_out?: ActionConfig;
  stop?: ActionConfig;
  home?: ActionConfig;
}

export interface ViewConfig {
  entity: string;
  name?: string;
  /** The icon of its button, like `mdi:telescope`. */
  icon?: string;
  /**
   * `auto` finds the controls from the entities of the camera's device
   * (Reolink), `none` hides them. `onvif`, `amcrest` and `foscam` use the
   * PTZ action of that integration, for cameras that move.
   */
  ptz?: PtzMode | CustomPtzConfig;
}

export interface CameraViewsCardConfig {
  type: string;
  views: ViewConfig[];
  /** Plays the next view small in a corner, to swap with a tap. */
  inset?: boolean;
  show_name?: boolean;
  camera_view?: "live" | "auto";
  fit_mode?: "contain" | "cover";
  aspect_ratio?: string;
}

export interface LovelaceGridOptions {
  columns?: number | "full";
  rows?: number | "auto";
  min_columns?: number;
  max_columns?: number;
  min_rows?: number;
  max_rows?: number;
}

export interface LovelaceCardLike extends HTMLElement {
  hass?: HomeAssistant;
  setConfig(config: Record<string, unknown>): void;
}

export interface CardHelpers {
  createCardElement(config: Record<string, unknown>): LovelaceCardLike;
}

declare global {
  interface Window {
    loadCardHelpers?: () => Promise<CardHelpers>;
    customCards?: Array<Record<string, unknown>>;
    customStrategies?: Array<Record<string, unknown>>;
  }
}
