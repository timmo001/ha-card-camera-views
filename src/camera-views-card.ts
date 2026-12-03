/**
 * The bundle's entry point: registers the card and lists it in the card
 * picker, suggested for camera entities.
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
} from "./card/const";

registerCard();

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

console.info(
  `%c CAMERA-VIEWS-CARD %c ${__VERSION__} `,
  "color: white; background: #03a9f4; font-weight: 700;",
  "color: #03a9f4; background: white; font-weight: 700;"
);
