import {
  mdiArrowDown,
  mdiArrowUp,
  mdiClose,
  mdiDeleteOutline,
} from "@mdi/js";
import { css, html, LitElement, nothing, svg } from "lit";
import { property, state } from "lit/decorators.js";
import { listCameras, viewName } from "./config";
import {
  resolveCameras,
  type CameraDashboardConfig,
  type CardKind,
  type DashboardCamera,
} from "./strategy";
import type { HomeAssistant } from "./types";

const icon = (path: string) =>
  html`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    ${svg`<path d=${path}></path>`}
  </svg>`;

const CARD_LABELS: Record<CardKind, string> = {
  "camera-views": "Camera views card",
  default: "Built-in picture card",
};

let uid = 0;

/**
 * The settings of the camera dashboard: which cameras, in which order, and
 * for each, this card or the built-in one. Built from plain form controls,
 * since the frontend's own pickers are not an API for custom elements.
 */
export class CameraViewsStrategyEditor extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;

  @state() private _config?: CameraDashboardConfig;

  private _id = `cvs-${++uid}`;

  public setConfig(config: CameraDashboardConfig) {
    this._config = config;
  }

  private _name(entity: string) {
    const stateObj = this.hass!.states[entity];
    return stateObj ? viewName(this.hass!, { entity }, stateObj) : entity;
  }

  /** The cameras as they are shown now, written out so they can change. */
  private _cameras(): DashboardCamera[] {
    if (this._config?.cameras) {
      return this._config.cameras;
    }
    return resolveCameras({}, this.hass!).map((camera) => ({
      entity: camera.entity,
      card: camera.card,
    }));
  }

  private _update(changes: Partial<CameraDashboardConfig>) {
    const config = { ...this._config!, ...changes } as CameraDashboardConfig;
    for (const key of Object.keys(changes) as (keyof CameraDashboardConfig)[]) {
      if (config[key] === undefined || config[key] === "") {
        delete config[key];
      }
    }
    this._config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config },
        bubbles: true,
        composed: true,
      })
    );
  }

  private _setCamera(index: number, camera: DashboardCamera | undefined) {
    const cameras = [...this._cameras()];
    if (camera) {
      cameras[index] = camera;
    } else {
      cameras.splice(index, 1);
    }
    this._update({ cameras });
  }

  private _moveCamera(index: number, by: number) {
    const cameras = [...this._cameras()];
    const [camera] = cameras.splice(index, 1);
    cameras.splice(index + by, 0, camera);
    this._update({ cameras });
  }

  protected override render() {
    if (!this.hass || !this._config) {
      return nothing;
    }
    const all = listCameras(this.hass);
    const cameras = this._cameras();
    const resolved = resolveCameras({ cameras }, this.hass);
    const unused = all.filter((entity) => !cameras.some((c) => c.entity === entity));

    return html`
      <div class="fields">
        <label class="field">
          <span class="label">Title</span>
          <input
            type="text"
            .value=${this._config.title ?? ""}
            placeholder="Cameras"
            @change=${(ev: Event) =>
              this._update({ title: (ev.target as HTMLInputElement).value })}
          />
        </label>
        <label class="field">
          <span class="label">Camera size</span>
          <select
            @change=${(ev: Event) =>
              this._update({
                size: (ev.target as HTMLSelectElement).value as "normal" | "large",
              })}
          >
            <option value="normal" ?selected=${this._config.size !== "large"}>
              Normal: up to three side by side
            </option>
            <option value="large" ?selected=${this._config.size === "large"}>
              Large: two sections wide
            </option>
          </select>
        </label>
      </div>

      <h3>Cameras</h3>
      ${this._config.cameras
        ? nothing
        : html`<p class="hint">
            Every camera is shown. Change one, and the list is kept as you set
            it.
          </p>`}
      ${cameras.length === 0
        ? html`<p class="hint">No cameras found in Home Assistant yet.</p>`
        : nothing}
      <ol class="cameras">
        ${cameras.map((camera, index) =>
          this._renderCamera(camera, resolved[index], index, cameras.length, all)
        )}
      </ol>
      ${unused.length
        ? html`<label class="field add">
            <span class="label">Add a camera</span>
            <select
              @change=${(ev: Event) => {
                const select = ev.target as HTMLSelectElement;
                if (select.value) {
                  this._update({
                    cameras: [...cameras, { entity: select.value, card: "camera-views" }],
                  });
                  select.value = "";
                }
              }}
            >
              <option value="" selected>Pick a camera…</option>
              ${unused.map(
                (entity) =>
                  html`<option value=${entity}>${this._name(entity)}</option>`
              )}
            </select>
          </label>`
        : nothing}
    `;
  }

  private _renderCamera(
    camera: DashboardCamera,
    resolved: ReturnType<typeof resolveCameras>[number] | undefined,
    index: number,
    count: number,
    all: string[]
  ) {
    const kind: CardKind = camera.card === "default" ? "default" : "camera-views";
    const name = this._name(camera.entity);
    const groupId = `${this._id}-${index}`;
    const extra = resolved?.views.slice(1) ?? [];
    const addable = all.filter(
      (entity) => entity !== camera.entity && !extra.includes(entity)
    );
    return html`<li class="camera">
      <div class="camera-head">
        <label class="field grow">
          <span class="label">Camera ${index + 1}</span>
          <select
            @change=${(ev: Event) =>
              this._setCamera(index, {
                ...camera,
                entity: (ev.target as HTMLSelectElement).value,
                views: undefined,
              })}
          >
            ${[camera.entity, ...all.filter((e) => e !== camera.entity)].map(
              (entity) =>
                html`<option value=${entity} ?selected=${entity === camera.entity}>
                  ${this._name(entity)}
                </option>`
            )}
          </select>
        </label>
        <div class="actions">
          <button
            type="button"
            class="icon"
            aria-label=${`Move ${name} up`}
            ?disabled=${index === 0}
            @click=${() => this._moveCamera(index, -1)}
          >
            ${icon(mdiArrowUp)}
          </button>
          <button
            type="button"
            class="icon"
            aria-label=${`Move ${name} down`}
            ?disabled=${index === count - 1}
            @click=${() => this._moveCamera(index, 1)}
          >
            ${icon(mdiArrowDown)}
          </button>
          <button
            type="button"
            class="icon"
            aria-label=${`Remove ${name}`}
            @click=${() => this._setCamera(index, undefined)}
          >
            ${icon(mdiDeleteOutline)}
          </button>
        </div>
      </div>

      <fieldset class="kind">
        <legend class="label">Card</legend>
        ${(["camera-views", "default"] as CardKind[]).map(
          (value) => html`<label class="radio">
            <input
              type="radio"
              name=${groupId}
              .value=${value}
              .checked=${kind === value}
              @change=${() => this._setCamera(index, { ...camera, card: value })}
            />
            <span>${CARD_LABELS[value]}</span>
          </label>`
        )}
      </fieldset>

      ${kind === "camera-views"
        ? html`<div class="views">
            <span class="label">More views</span>
            ${extra.length
              ? html`<ul class="chips">
                  ${extra.map(
                    (entity) => html`<li class="chip">
                      <span>${this._name(entity)}</span>
                      <button
                        type="button"
                        aria-label=${`Remove the view ${this._name(entity)}`}
                        @click=${() =>
                          this._setCamera(index, {
                            ...camera,
                            views: extra.filter((e) => e !== entity),
                          })}
                      >
                        ${icon(mdiClose)}
                      </button>
                    </li>`
                  )}
                </ul>`
              : html`<span class="hint">None</span>`}
            ${resolved?.autoViews && extra.length
              ? html`<span class="hint">Found on the same device.</span>`
              : nothing}
            ${addable.length
              ? html`<select
                  aria-label=${`Add a view to ${name}`}
                  @change=${(ev: Event) => {
                    const select = ev.target as HTMLSelectElement;
                    if (select.value) {
                      this._setCamera(index, {
                        ...camera,
                        views: [...extra, select.value],
                      });
                      select.value = "";
                    }
                  }}
                >
                  <option value="" selected>Add a view, such as a telephoto lens…</option>
                  ${addable.map(
                    (entity) =>
                      html`<option value=${entity}>${this._name(entity)}</option>`
                  )}
                </select>`
              : nothing}
          </div>`
        : nothing}
    </li>`;
  }

  static override styles = css`
    :host {
      display: block;
      color: var(--primary-text-color, #212121);
      font-size: var(--ha-font-size-m, 14px);
    }

    h3 {
      margin: 24px 0 8px;
      font-size: var(--ha-font-size-l, 16px);
      font-weight: var(--ha-font-weight-medium, 500);
    }

    .fields {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .label {
      color: var(--secondary-text-color);
      font-size: var(--ha-font-size-s, 12px);
      font-weight: var(--ha-font-weight-medium, 500);
    }

    .hint {
      margin: 0 0 8px;
      color: var(--secondary-text-color);
      font-size: var(--ha-font-size-s, 12px);
    }

    input[type="text"],
    select {
      box-sizing: border-box;
      width: 100%;
      min-height: 40px;
      padding: 0 12px;
      border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.35));
      border-radius: 8px;
      background: var(--card-background-color, #fff);
      color: var(--primary-text-color);
      font: inherit;
    }

    option {
      background: var(--card-background-color, #fff);
      color: var(--primary-text-color);
    }

    input:focus-visible,
    select:focus-visible,
    button:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: 1px;
    }

    .cameras {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .camera {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 12px;
      border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.35));
      border-radius: 12px;
    }

    .camera-head {
      display: flex;
      align-items: flex-end;
      gap: 8px;
    }

    .grow {
      flex: 1;
    }

    .actions {
      display: flex;
    }

    button.icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      border: none;
      border-radius: 8px;
      background: transparent;
      color: var(--primary-text-color);
      cursor: pointer;
    }

    button.icon:hover:not(:disabled) {
      background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
    }

    button:disabled {
      opacity: 0.38;
      cursor: default;
    }

    svg {
      width: 20px;
      height: 20px;
      fill: currentColor;
    }

    .kind {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      border: none;
    }

    .kind legend {
      margin-bottom: 4px;
      padding: 0;
    }

    .radio {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.35));
      border-radius: 8px;
      cursor: pointer;
    }

    .radio:has(input:checked) {
      border-color: var(--primary-color);
      background: color-mix(in srgb, var(--primary-color) 12%, transparent);
    }

    .radio input {
      margin: 0;
      accent-color: var(--primary-color);
    }

    .views {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 32px;
      padding: 0 4px 0 12px;
      border-radius: 16px;
      background: color-mix(in srgb, var(--primary-color) 14%, transparent);
    }

    .chip button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      padding: 0;
      border: none;
      border-radius: 50%;
      background: transparent;
      color: inherit;
      cursor: pointer;
    }

    .chip button svg {
      width: 16px;
      height: 16px;
    }

    .add {
      margin-top: 12px;
    }
  `;
}

export const registerStrategyEditor = () => {
  if (!customElements.get("camera-views-strategy-editor")) {
    customElements.define("camera-views-strategy-editor", CameraViewsStrategyEditor);
  }
};
