/**
 * The bundle's entry point: registers the card, the Cameras dashboard and its
 * settings, and lists them in the card and dashboard pickers.
 *
 * @packageDocumentation
 */
import { registerCard } from "./card/camera-views-card";
import { viewsForCamera, type CameraViewsCardConfig } from "./card/config";
import {
  CARD_DESCRIPTION,
  CARD_NAME,
  CARD_TYPE,
  DOCUMENTATION_URL,
  STRATEGY_DESCRIPTION,
  STRATEGY_NAME,
  STRATEGY_TYPE,
} from "./card/const";
import { registerStrategy } from "./dashboard/camera-views-strategy";
import { registerStrategyEditor } from "./dashboard/strategy-editor";

registerCard();

registerStrategy();

registerStrategyEditor();

window.customCards ??= [];

if (!window.customCards.some((card) => card.type === CARD_TYPE)) {
  window.customCards.push({
    type: CARD_TYPE,
    name: CARD_NAME,
    description: CARD_DESCRIPTION,
    preview: true,
    documentationURL: DOCUMENTATION_URL,
    getEntitySuggestion: (hass, entityId) => {
      if (!entityId.startsWith("camera.")) {
        return null;
      }

      const config: Pick<CameraViewsCardConfig, "type" | "views"> = {
        type: `custom:${CARD_TYPE}`,
        views: viewsForCamera(hass, entityId),
      };

      return { config };
    },
  });
}

window.customStrategies ??= [];

if (!window.customStrategies.some((entry) => entry.type === STRATEGY_TYPE)) {
  window.customStrategies.push({
    type: STRATEGY_TYPE,
    strategyType: "dashboard",
    name: STRATEGY_NAME,
    description: STRATEGY_DESCRIPTION,
    documentationURL: DOCUMENTATION_URL,
  });
}

console.info(
  `%c CAMERA-VIEWS-CARD %c ${__VERSION__} `,
  "color: white; background: #03a9f4; font-weight: 700;",
  "color: #03a9f4; background: white; font-weight: 700;"
);
