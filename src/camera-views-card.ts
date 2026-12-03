import { registerCard } from "./card";
import { CARD_TYPE, viewsForCamera } from "./config";
import { registerStrategy, STRATEGY_TYPE } from "./strategy";
import { registerStrategyEditor } from "./strategy-editor";
import type { HomeAssistant } from "./types";

declare const __VERSION__: string;

const DOCS = "https://github.com/timmo001/ha-card-camera-views";

registerCard();
registerStrategy();
registerStrategyEditor();

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === CARD_TYPE)) {
  window.customCards.push({
    type: CARD_TYPE,
    name: "Camera views",
    description:
      "A camera with several views, such as wide and telephoto, to swap between, and controls to move it.",
    preview: true,
    documentationURL: DOCS,
    getEntitySuggestion: (hass: HomeAssistant, entityId: string) =>
      entityId.startsWith("camera.")
        ? {
            config: {
              type: `custom:${CARD_TYPE}`,
              views: viewsForCamera(hass, entityId),
            },
          }
        : null,
  });
}

window.customStrategies = window.customStrategies || [];
if (!window.customStrategies.some((s) => s.type === STRATEGY_TYPE)) {
  window.customStrategies.push({
    type: STRATEGY_TYPE,
    strategyType: "dashboard",
    name: "Cameras",
    description:
      "Every camera, or the ones you pick, each with the camera views card or the built-in card.",
    documentationURL: DOCS,
  });
}

// eslint-disable-next-line no-console
console.info(
  `%c CAMERA-VIEWS-CARD %c ${typeof __VERSION__ === "string" ? __VERSION__ : "dev"} `,
  "color: white; background: #03a9f4; font-weight: 700;",
  "color: #03a9f4; background: white; font-weight: 700;"
);
