/**
 * `ll-strategy-dashboard-camera-views`: the Cameras dashboard strategy the
 * frontend asks to generate the dashboard and for its settings.
 *
 * @module
 */
import { STRATEGY_EDITOR_TYPE, STRATEGY_TYPE } from "../card/const";
import type { HomeAssistant } from "../ha/types";
import { generateDashboard, type CameraDashboardConfig } from "./strategy";

export class CameraViewsDashboardStrategy extends HTMLElement {
  static registryDependencies = ["entities", "devices"];

  static configRequired = true;

  static generate(config: CameraDashboardConfig, hass: HomeAssistant) {
    return Promise.resolve(generateDashboard(config, hass));
  }

  static getConfigElement() {
    return document.createElement(STRATEGY_EDITOR_TYPE);
  }

  static getCreateSuggestions() {
    return { title: "Cameras", icon: "mdi:cctv" };
  }
}

export const registerStrategy = () => {
  const tag = `ll-strategy-dashboard-${STRATEGY_TYPE}`;

  if (!customElements.get(tag)) {
    customElements.define(tag, CameraViewsDashboardStrategy);
  }
};
