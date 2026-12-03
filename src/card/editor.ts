/**
 * `camera-views-card-editor`: the card's visual editor, laid out like the
 * tile card's. The views are a list like card features, each opening in a
 * sub-view with a back arrow, and the rest are expandable sections of
 * Home Assistant's own form and selectors. PTZ written as actions keeps to
 * YAML.
 *
 * @module
 */
import {
  mdiCctv,
  mdiDelete,
  mdiDragHorizontalVariant,
  mdiImageOutline,
  mdiPencil,
  mdiPictureInPictureTopRight,
  mdiPlus,
  mdiTextShort,
} from "@mdi/js";
import { css, html, LitElement, nothing } from "lit";
import { property, state } from "lit/decorators.js";
import { func, is, type as looseObject } from "superstruct";
import type { HomeAssistant, LovelaceCardConfig } from "../ha/types";
import {
  EDITOR_DEFAULTS,
  INSET_POSITIONS,
  isPtzMode,
  NAME_POSITIONS,
  parseEditorConfig,
  parseEditorOptions,
  parseView,
  PTZ_MODES,
  viewName,
  type EditorConfig,
  type EditorOptions,
  type PtzMode,
  type ViewConfig,
} from "./config";

export const EDITOR_TYPE = "camera-views-card-editor";

const POSITION_LABELS = {
  auto: "Automatic",
  "top-right": "Top right",
  "top-left": "Top left",
  "bottom-right": "Bottom right",
  "bottom-left": "Bottom left",
} satisfies Record<(typeof NAME_POSITIONS)[number], string>;

const positionSelector = (
  positions: readonly (keyof typeof POSITION_LABELS)[]
) => ({
  select: {
    mode: "dropdown",
    options: positions.map((value) => ({
      value,
      label: POSITION_LABELS[value],
    })),
  },
});

const PTZ_LABELS = {
  auto: "Automatic (Reolink)",
  none: "Off",
  onvif: "ONVIF",
  amcrest: "Amcrest",
  foscam: "Foscam",
} satisfies Record<PtzMode, string>;

const LABELS = new Map([
  ["name_section", "Name"],
  ["inset_section", "Corner view"],
  ["picture_section", "Picture"],
  ["inset", "Show the next view in a corner"],
  ["inset_position", "Corner"],
  ["show_name", "Show the name on the picture"],
  ["name_position", "Corner"],
  ["camera_view", "Camera view"],
  ["fit_mode", "Fit"],
  ["aspect_ratio", "Aspect ratio"],
  ["entity", "Camera"],
  ["name", "Name"],
  ["icon", "Icon"],
  ["ptz", "Pan, tilt and zoom"],
]);

const HELPERS = new Map([
  [
    "inset",
    "Plays the next view small in a corner. Select it, or press L, to swap.",
  ],
  [
    "name_position",
    "Automatic is the top right, or the top left when the next view is there.",
  ],
  ["aspect_ratio", "Like 16:9 or 4:3."],
  [
    "ptz",
    "Found automatically for Reolink. Pick the integration for ONVIF, Amcrest or Foscam cameras that move.",
  ],
]);

/** The card's own options, in sections as the tile card has them. */
const OPTIONS_SCHEMA = [
  {
    name: "name_section",
    type: "expandable",
    flatten: true,
    iconPath: mdiTextShort,
    schema: [
      {
        name: "",
        type: "grid",
        schema: [
          { name: "show_name", selector: { boolean: {} } },
          { name: "name_position", selector: positionSelector(NAME_POSITIONS) },
        ],
      },
    ],
  },
  {
    name: "inset_section",
    type: "expandable",
    flatten: true,
    iconPath: mdiPictureInPictureTopRight,
    schema: [
      {
        name: "",
        type: "grid",
        schema: [
          { name: "inset", selector: { boolean: {} } },
          {
            name: "inset_position",
            selector: positionSelector(INSET_POSITIONS),
          },
        ],
      },
    ],
  },
  {
    name: "picture_section",
    type: "expandable",
    flatten: true,
    iconPath: mdiImageOutline,
    schema: [
      {
        name: "",
        type: "grid",
        schema: [
          {
            name: "camera_view",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "live", label: "Live" },
                  { value: "auto", label: "Snapshots" },
                ],
              },
            },
          },
          {
            name: "fit_mode",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "contain", label: "Whole picture" },
                  { value: "cover", label: "Fill" },
                ],
              },
            },
          },
          { name: "aspect_ratio", selector: { text: {} } },
        ],
      },
    ],
  },
] as const;

const OPTION_KEYS = [
  "inset",
  "inset_position",
  "show_name",
  "name_position",
  "camera_view",
  "fit_mode",
  "aspect_ratio",
] as const satisfies readonly (keyof EditorOptions)[];

/** One view's fields, with PTZ left out when it's written as actions. */
const viewSchema = (ptzMode: boolean) => [
  {
    name: "entity",
    required: true,
    selector: { entity: { filter: { domain: "camera" } } },
  },
  {
    name: "",
    type: "grid",
    schema: [
      { name: "name", selector: { text: {} } },
      {
        name: "icon",
        selector: { icon: {} },
        context: { icon_entity: "entity" },
      },
    ],
  },
  ...(ptzMode
    ? [
        {
          name: "ptz",
          selector: {
            select: {
              mode: "dropdown",
              options: PTZ_MODES.map((value) => ({
                value,
                label: PTZ_LABELS[value],
              })),
            },
          },
        },
      ]
    : []),
];

/** A view as it's written: only what's set, PTZ left out when automatic. */
const tidyView = (view: ViewConfig): ViewConfig => {
  const tidy: ViewConfig = { entity: view.entity };

  if (view.name) {
    tidy.name = view.name;
  }

  if (view.icon) {
    tidy.icon = view.icon;
  }

  if (view.ptz !== undefined && view.ptz !== "auto") {
    tidy.ptz = view.ptz;
  }

  return tidy;
};

const computeLabel = (schema: { name: string }) => LABELS.get(schema.name);

const computeHelper = (schema: { name: string }) => HELPERS.get(schema.name);

// What each form sends, shaped by its schema
type OptionsChanged = CustomEvent<{ value: EditorOptions }>;

type ViewChanged = CustomEvent<{ value: ViewConfig }>;

export class CameraViewsCardEditor extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;

  @state() private _config?: EditorConfig;

  // The view open in a sub-view, if one is
  @state() private _editing?: number;

  public setConfig(config: LovelaceCardConfig): void {
    this._config = parseEditorConfig(config);
  }

  public override connectedCallback(): void {
    super.connectedCallback();
    void loadEditorElements();
  }

  protected override render() {
    if (!this.hass || !this._config) {
      return nothing;
    }

    if (this._editing !== undefined) {
      return this._renderViewEditor(this._editing);
    }

    return html`
      <ha-expansion-panel outlined expanded>
        <ha-svg-icon slot="leading-icon" .path=${mdiCctv}></ha-svg-icon>
        <h3 slot="header">Views</h3>
        <div class="content">
          <p class="secondary">
            Each view is a camera entity, such as the wide and the telephoto
            lens of one camera.
          </p>
          ${this._renderViews(this.hass, this._config.views ?? [])}
          <ha-button appearance="filled" size="s" @click=${this._addView}>
            <ha-svg-icon slot="start" .path=${mdiPlus}></ha-svg-icon>
            Add view
          </ha-button>
        </div>
      </ha-expansion-panel>
      <ha-form
        .hass=${this.hass}
        .data=${{ ...EDITOR_DEFAULTS, ...this._config }}
        .schema=${OPTIONS_SCHEMA}
        .computeLabel=${computeLabel}
        .computeHelper=${computeHelper}
        @value-changed=${this._optionsChanged}
      ></ha-form>
    `;
  }

  // ha-sortable puts the rows back itself after a drag and says where one
  // went, so the list can follow the views' order
  private _renderViews(hass: HomeAssistant, views: readonly ViewConfig[]) {
    return html`<ha-sortable
      handle-selector=".handle"
      @item-moved=${this._viewMoved}
    >
      <div class="views">
        ${views.map(
          (view, index) =>
            html`<div class="view">
              <div class="handle">
                <ha-svg-icon .path=${mdiDragHorizontalVariant}></ha-svg-icon>
              </div>
              <div class="view-content">
                <span>
                  ${
                    view.entity
                      ? viewName(hass, view, hass.states[view.entity])
                      : "New view"
                  }
                </span>
                <span class="secondary">${view.entity || "No camera yet"}</span>
              </div>
              <ha-icon-button
                class="action"
                .label=${"Edit"}
                .path=${mdiPencil}
                @click=${() => this._editView(index)}
              ></ha-icon-button>
              <ha-icon-button
                class="action"
                .label=${"Remove"}
                .path=${mdiDelete}
                .disabled=${views.length < 2}
                @click=${() => this._removeView(index)}
              ></ha-icon-button>
            </div>`
        )}
      </div>
    </ha-sortable>`;
  }

  private _renderViewEditor(index: number) {
    const view = this._config?.views?.[index];

    if (view === undefined) {
      return nothing;
    }

    const ptzMode = isPtzMode(view.ptz);

    return html`
      <div class="header">
        <ha-icon-button-prev
          .label=${"Back"}
          @click=${this._closeView}
        ></ha-icon-button-prev>
        <span class="title">View ${index + 1}</span>
      </div>
      <ha-form
        .hass=${this.hass}
        .data=${{ ptz: "auto", ...view }}
        .schema=${viewSchema(ptzMode)}
        .computeLabel=${computeLabel}
        .computeHelper=${computeHelper}
        @value-changed=${(ev: ViewChanged) => this._viewChanged(index, ev)}
      ></ha-form>
      ${
        ptzMode
          ? nothing
          : html`<p class="secondary">
              Its pan, tilt and zoom are written as actions, which are edited in
              YAML.
            </p>`
      }
    `;
  }

  private _fire(config: EditorConfig) {
    this._config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config },
        bubbles: true,
        composed: true,
      })
    );
  }

  private _setViews(views: ViewConfig[]) {
    if (this._config) {
      this._fire({ ...this._config, views });
    }
  }

  private _optionsChanged = (ev: OptionsChanged) => {
    ev.stopPropagation();

    if (!this._config) {
      return;
    }

    const options = parseEditorOptions(ev.detail.value);
    const config: EditorConfig = { ...this._config, ...options };

    // Only what differs from the defaults is written, as the card fills
    // them in
    for (const key of OPTION_KEYS) {
      if (
        options[key] === undefined ||
        options[key] === "" ||
        options[key] === EDITOR_DEFAULTS[key]
      ) {
        delete config[key];
      }
    }

    this._fire(config);
  };

  private _viewChanged(index: number, ev: ViewChanged) {
    ev.stopPropagation();

    const views = [...(this._config?.views ?? [])];

    if (views[index] === undefined) {
      return;
    }

    views[index] = tidyView(parseView(ev.detail.value));
    this._setViews(views);
  }

  private _viewMoved = (
    ev: CustomEvent<{ oldIndex: number; newIndex: number }>
  ) => {
    ev.stopPropagation();

    const views = [...(this._config?.views ?? [])];
    const [moved] = views.splice(ev.detail.oldIndex, 1);

    if (moved !== undefined) {
      views.splice(ev.detail.newIndex, 0, moved);
      this._setViews(views);
    }
  };

  private _addView = () => {
    const views = [...(this._config?.views ?? []), { entity: "" }];

    this._setViews(views);
    this._editing = views.length - 1;
  };

  private _editView(index: number) {
    this._editing = index;
  }

  private _closeView = () => {
    this._editing = undefined;
  };

  private _removeView(index: number) {
    const views = [...(this._config?.views ?? [])];

    views.splice(index, 1);
    this._setViews(views);
  }

  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--ha-space-6, 24px);
    }

    .content {
      display: flex;
      flex-direction: column;
      padding: var(--ha-space-2, 8px) 0;
    }

    ha-button {
      align-self: flex-start;
      margin-top: var(--ha-space-2, 8px);
    }

    .view {
      display: flex;
      align-items: center;
    }

    .handle {
      cursor: move;
      cursor: grab;
      padding-inline-end: var(--ha-space-2, 8px);
    }

    .handle > * {
      pointer-events: none;
    }

    .view-content {
      display: flex;
      flex-direction: column;
      justify-content: center;
      flex-grow: 1;
      min-width: 0;
      height: var(--ha-space-15, 60px);
      font-size: var(--ha-font-size-l, 16px);
    }

    .view-content span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .action {
      --ha-icon-button-size: var(--ha-space-9, 36px);
      color: var(--secondary-text-color);
    }

    .secondary {
      margin: 0;
      font-size: var(--ha-font-size-s, 12px);
      color: var(--secondary-text-color);
    }

    .header {
      display: flex;
      align-items: center;
      gap: var(--ha-space-1, 4px);
    }

    .title {
      font-size: var(--ha-font-size-l, 16px);
      font-weight: var(--ha-font-weight-medium, 500);
    }
  `;
}

// A card class with an editor of its own to load
const withEditor = looseObject({ getConfigElement: func() });

let loading: Promise<void> | undefined;

/**
 * The frontend loads its editor elements when an editor needs them. A custom
 * card's editor asks the tile and entities cards for theirs, which brings in
 * the form, the expansion panels, the sortable list and the icon buttons.
 */
const loadEditorElements = () => {
  loading ??= (async () => {
    for (const tag of ["hui-tile-card", "hui-entities-card"]) {
      const card = customElements.get(tag);

      if (card && is(card, withEditor)) {
        try {
          await card.getConfigElement();
        } catch {
          // An editor that won't load leaves its elements to load later
        }
      }
    }
  })();

  return loading;
};

export const registerEditor = () => {
  if (!customElements.get(EDITOR_TYPE)) {
    customElements.define(EDITOR_TYPE, CameraViewsCardEditor);
  }
};
