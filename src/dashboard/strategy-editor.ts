/**
 * `camera-views-strategy-editor`: the settings of the Cameras dashboard,
 * which the frontend opens before the dashboard is created and from its
 * settings: which cameras, in which order, and for each, this card or the
 * built-in one. It's an `ha-form`, so the cameras use Home Assistant's own
 * entity pickers.
 *
 * @module
 */
import { html, LitElement, nothing } from "lit";
import { property, state } from "lit/decorators.js";
import { STRATEGY_EDITOR_TYPE } from "../card/const";
import type { HomeAssistant } from "../ha/types";
import {
  CARD_KINDS,
  resolveCameras,
  type CameraDashboardConfig,
  type DashboardCamera,
} from "./strategy";

const CARD_LABELS = {
  "camera-views": "Camera views card",
  default: "Built-in picture card",
} as const;

const SCHEMA = [
  {
    type: "grid",
    name: "",
    schema: [
      { name: "title", selector: { text: {} } },
      {
        name: "size",
        default: "normal",
        selector: {
          select: {
            mode: "dropdown",
            options: [
              { value: "normal", label: "Normal: up to three side by side" },
              { value: "large", label: "Large: two side by side" },
            ],
          },
        },
      },
    ],
  },
  {
    name: "cameras",
    selector: {
      object: {
        multiple: true,
        reorder: true,
        label_field: "entity",
        description_field: "card",
        fields: {
          entity: {
            label: "Camera",
            required: true,
            selector: { entity: { filter: { domain: "camera" } } },
          },
          card: {
            label: "Card",
            default: "camera-views",
            selector: {
              select: {
                mode: "list",
                options: CARD_KINDS.map((value) => ({
                  value,
                  label: CARD_LABELS[value],
                })),
              },
            },
          },
          views: {
            label: "More views",
            selector: {
              entity: { multiple: true, filter: { domain: "camera" } },
            },
          },
        },
      },
    },
  },
] as const;

const LABELS = new Map([
  ["title", "Title"],
  ["size", "Camera size"],
  ["cameras", "Cameras"],
]);

const HELPERS = new Map([
  [
    "cameras",
    "Every camera is shown until you change the list. More views are the other views of a camera on the camera views card, such as a telephoto lens; left out, its other lenses are found on the same device.",
  ],
]);

interface FormData {
  title?: string;
  size?: CameraDashboardConfig["size"];
  cameras?: DashboardCamera[];
}

export class CameraViewsStrategyEditor extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;

  @state() private _config?: CameraDashboardConfig;

  public setConfig(config: CameraDashboardConfig) {
    this._config = config;
  }

  protected override render() {
    if (!this.hass || !this._config) {
      return nothing;
    }

    // Every camera, written out, until the list is set
    const data: FormData = {
      title: this._config.title,
      size: this._config.size ?? "normal",
      cameras:
        this._config.cameras ??
        resolveCameras({}, this.hass).map((camera) => ({
          entity: camera.entity,
          card: camera.card,
        })),
    };

    return html`<ha-form
      .hass=${this.hass}
      .data=${data}
      .schema=${SCHEMA}
      .computeLabel=${(schema: { name: string }) => LABELS.get(schema.name)}
      .computeHelper=${(schema: { name: string }) => HELPERS.get(schema.name)}
      @value-changed=${this._valueChanged}
    ></ha-form>`;
  }

  private _valueChanged = (ev: CustomEvent<{ value: FormData }>) => {
    ev.stopPropagation();

    if (!this._config) {
      return;
    }

    const { title, size, cameras } = ev.detail.value;
    const config: CameraDashboardConfig = { type: this._config.type };

    // An emptied title goes back to the default
    if (title) {
      config.title = title;
    }

    if (size === "large") {
      config.size = size;
    }

    if (cameras) {
      config.cameras = cameras;
    }

    this._config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config },
        bubbles: true,
        composed: true,
      })
    );
  };
}

export const registerStrategyEditor = () => {
  if (!customElements.get(STRATEGY_EDITOR_TYPE)) {
    customElements.define(STRATEGY_EDITOR_TYPE, CameraViewsStrategyEditor);
  }
};
