/**
 * The parts of the frontend's `hass` object and dashboard APIs this card
 * uses. The frontend publishes no types for custom cards, so these keep to
 * what is read.
 *
 * @module
 */
import type {
  HassEntities,
  HassEntity,
  HassServiceTarget,
} from "home-assistant-js-websocket";

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface EntityRegistryDisplayEntry {
  entity_id: string;
  name?: string;
  device_id?: string;
  area_id?: string;
  hidden?: boolean;
  entity_category?: "config" | "diagnostic";
  translation_key?: string;
  platform?: string;
}

export interface ServiceCallResponse {
  context: {
    id: string;
    parent_id?: string;
    user_id?: string | null;
  };
}

export interface HomeAssistant {
  states: HassEntities;
  entities: { [id: string]: EntityRegistryDisplayEntry };
  callService(
    domain: string,
    service: string,
    serviceData?: Record<string, JsonValue>,
    target?: HassServiceTarget
  ): Promise<ServiceCallResponse>;
  formatEntityState(stateObj: HassEntity, state?: string): string;
  /** Newer than the oldest release the card supports, so it may be missing. */
  formatEntityName?(stateObj: HassEntity): string;
}

export interface LovelaceCardConfig {
  type: string;
}

export interface LovelaceGridOptions {
  columns?: number | "full";
  rows?: number | "auto";
  min_columns?: number;
  max_columns?: number;
  min_rows?: number;
  max_rows?: number;
}

export interface ActionConfig {
  action: "perform-action" | "call-service" | "none";
  perform_action?: string;
  service?: string;
  data?: Record<string, JsonValue>;
  service_data?: Record<string, JsonValue>;
  target?: HassServiceTarget;
}

/** The built-in picture card, which plays each view. */
export interface PictureEntityCardConfig extends LovelaceCardConfig {
  type: "picture-entity";
  entity: string;
  camera_view?: "live" | "auto";
  fit_mode?: "contain" | "cover";
  aspect_ratio?: string;
  show_name?: boolean;
  show_state?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
  grid_options?: LovelaceGridOptions;
}

export interface LovelaceCard extends HTMLElement {
  hass?: HomeAssistant;
  setConfig(config: LovelaceCardConfig): void;
}

export interface CardHelpers {
  createCardElement(config: LovelaceCardConfig): LovelaceCard;
}

export interface CustomCardEntry {
  type: string;
  name: string;
  description: string;
  preview?: boolean;
  documentationURL?: string;
  getEntitySuggestion?(
    hass: HomeAssistant,
    entityId: string
  ): { config: LovelaceCardConfig } | null;
}

export interface CustomStrategyEntry {
  type: string;
  strategyType: "dashboard" | "view" | "section";
  name: string;
  description: string;
  documentationURL?: string;
}

declare global {
  // Set by the build
  var __VERSION__: string;

  interface Window {
    loadCardHelpers?: () => Promise<CardHelpers>;
    customCards?: CustomCardEntry[];
    customStrategies?: CustomStrategyEntry[];
  }
}
