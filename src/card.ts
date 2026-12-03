import {
  mdiArrowAll,
  mdiBookmarkOutline,
  mdiCameraOff,
  mdiCctv,
  mdiCheck,
  mdiChevronDown,
  mdiChevronLeft,
  mdiChevronRight,
  mdiChevronUp,
  mdiFullscreen,
  mdiFullscreenExit,
  mdiHomeOutline,
  mdiMagnifyMinusOutline,
  mdiMagnifyPlusOutline,
  mdiTelescope,
} from "@mdi/js";
import {
  css,
  html,
  LitElement,
  nothing,
  svg,
  type PropertyValues,
  type TemplateResult,
} from "lit";
import { property, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { repeat } from "lit/directives/repeat.js";
import { styleMap } from "lit/directives/style-map.js";
import {
  CARD_TYPE,
  listCameras,
  normalizeConfig,
  viewName,
  viewsForCamera,
} from "./config";
import { cardConfigForm } from "./editor-form";
import { resolvePtz, type PtzCommand, type PtzController } from "./ptz";
import type {
  CameraViewsCardConfig,
  CardHelpers,
  HomeAssistant,
  LovelaceCardLike,
  LovelaceGridOptions,
  ViewConfig,
} from "./types";

// How long the controls stay after the pointer stops, like the frontend's
// own camera player
const CONTROLS_TIMEOUT = 3000;

const icon = (path: string) =>
  html`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    ${svg`<path d=${path}></path>`}
  </svg>`;

const parseRatio = (ratio?: string): number => {
  const match = /^\s*(\d+(?:\.\d+)?)\s*[:x/]\s*(\d+(?:\.\d+)?)\s*$/.exec(
    ratio ?? ""
  );
  if (match && Number(match[2]) > 0) {
    return Number(match[1]) / Number(match[2]);
  }
  const percent = /^\s*(\d+(?:\.\d+)?)%\s*$/.exec(ratio ?? "");
  if (percent && Number(percent[1]) > 0) {
    return 100 / Number(percent[1]);
  }
  return 16 / 9;
};

const COMMAND_LABELS: Record<PtzCommand, string> = {
  up: "Tilt up",
  down: "Tilt down",
  left: "Pan left",
  right: "Pan right",
  zoom_in: "Zoom in",
  zoom_out: "Zoom out",
};

const ARROW_KEYS: Record<string, PtzCommand> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  "+": "zoom_in",
  "=": "zoom_in",
  "-": "zoom_out",
};

let helpersPromise: Promise<CardHelpers> | undefined;

const loadHelpers = (): Promise<CardHelpers> | undefined => {
  if (!helpersPromise && typeof window.loadCardHelpers === "function") {
    helpersPromise = window.loadCardHelpers();
  }
  return helpersPromise;
};

export class CameraViewsCard extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;

  @property({ type: Boolean }) public preview = false;

  @state() private _config?: CameraViewsCardConfig;

  @state() private _active = 0;

  @state() private _moving = false;

  @state() private _held?: PtzCommand;

  @state() private _fullscreen = false;

  @state() private _helpers?: CardHelpers;

  @state() private _controlsShown = true;

  @state() private _presetsOpen = false;

  // One player per view, kept while the card lives, so a swap is instant
  private _players = new Map<string, LovelaceCardLike>();

  private _ptz = new Map<string, PtzController | undefined>();

  private _ptzEntities?: unknown;

  private _hideTimer?: number;

  private _focusInside = false;

  private _pointerInControls = false;

  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[] = [],
    entitiesFallback: string[] = []
  ): Omit<CameraViewsCardConfig, "type"> {
    const cameras = listCameras(hass);
    const pick =
      entities.find((id) => cameras.includes(id)) ??
      entitiesFallback.find((id) => cameras.includes(id)) ??
      cameras[0];
    return { views: pick ? viewsForCamera(hass, pick) : [{ entity: "" }] };
  }

  public static getConfigForm() {
    return cardConfigForm;
  }

  public setConfig(config: CameraViewsCardConfig): void {
    const normalized = normalizeConfig(config as never);
    const old = this._config;
    if (
      !old ||
      JSON.stringify(old.views.map((v) => v.entity)) !==
        JSON.stringify(normalized.views.map((v) => v.entity)) ||
      old.camera_view !== normalized.camera_view ||
      old.fit_mode !== normalized.fit_mode ||
      old.aspect_ratio !== normalized.aspect_ratio
    ) {
      this._players.clear();
    }
    this._ptz.clear();
    this._config = normalized;
    if (this._active >= normalized.views.length) {
      this._active = 0;
    }
    if (this._moving && !this._controller()) {
      this._moving = false;
    }
  }

  public getCardSize(): number {
    return 5;
  }

  public getGridOptions(): LovelaceGridOptions {
    return { columns: "full", min_columns: 6, rows: "auto" };
  }

  public override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener("fullscreenchange", this._onFullscreenChange);
    document.addEventListener("visibilitychange", this._stopHeld);
    window.addEventListener("blur", this._stopHeld);
    this._wake();
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stopHeld();
    clearTimeout(this._hideTimer);
    document.removeEventListener("fullscreenchange", this._onFullscreenChange);
    document.removeEventListener("visibilitychange", this._stopHeld);
    window.removeEventListener("blur", this._stopHeld);
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (!this._helpers) {
      loadHelpers()?.then((helpers) => {
        this._helpers = helpers;
      });
    }
    // The PTZ controls come from the registry; they read states live
    if (
      changed.has("hass") &&
      this.hass &&
      this.hass.entities !== this._ptzEntities
    ) {
      this._ptzEntities = this.hass.entities;
      if (!this._held) {
        this._ptz.clear();
      }
    }
  }

  protected override updated(): void {
    if (this.hass) {
      for (const player of this._players.values()) {
        player.hass = this.hass;
      }
    }
  }

  private _controller(index = this._active): PtzController | undefined {
    const view = this._config?.views[index];
    if (!view || !this.hass) {
      return undefined;
    }
    const key = `${index}:${view.entity}`;
    if (!this._ptz.has(key)) {
      this._ptz.set(
        key,
        resolvePtz(() => this.hass!, view)
      );
    }
    return this._ptz.get(key);
  }

  private _insetIndex(): number | undefined {
    const count = this._config?.views.length ?? 0;
    if (!this._config?.inset || count < 2 || this._moving) {
      return undefined;
    }
    return (this._active + 1) % count;
  }

  private _player(index: number, view: ViewConfig): TemplateResult | LovelaceCardLike {
    const key = `${index}:${view.entity}`;
    const existing = this._players.get(key);
    if (existing) {
      return existing;
    }
    if (this._helpers) {
      const player = this._helpers.createCardElement({
        type: "picture-entity",
        entity: view.entity,
        camera_view: this._config!.camera_view,
        fit_mode: this._config!.fit_mode,
        aspect_ratio: this._config!.aspect_ratio,
        show_name: false,
        show_state: false,
        tap_action: { action: "none" },
        hold_action: { action: "none" },
        double_tap_action: { action: "none" },
      });
      player.hass = this.hass;
      this._players.set(key, player);
      return player;
    }
    if (typeof window.loadCardHelpers === "function") {
      // Waits for the helpers; the stage is already black
      return html``;
    }
    return this._fallbackPlayer(view);
  }

  // Without the card helpers, outside a dashboard: a still or MJPEG picture
  private _fallbackPlayer(view: ViewConfig): TemplateResult {
    const stateObj = this.hass?.states[view.entity];
    const token = stateObj?.attributes.access_token as string | undefined;
    const src =
      this._config!.camera_view === "live" && token
        ? `/api/camera_proxy_stream/${view.entity}?token=${token}`
        : (stateObj?.attributes.entity_picture as string | undefined);
    return src
      ? html`<img
          class="fallback"
          style=${styleMap({ objectFit: this._config!.fit_mode ?? "contain" })}
          src=${src}
          alt=""
        />`
      : html``;
  }

  private _viewIcon(view: ViewConfig, name: string) {
    // ha-icon is not a promised API: used only when it is there
    if (view.icon && customElements.get("ha-icon")) {
      return html`<ha-icon .icon=${view.icon}></ha-icon>`;
    }
    const key = this.hass?.entities?.[view.entity]?.translation_key ?? "";
    const tele = /tele/i.test(`${key} ${view.entity} ${name}`);
    return icon(tele ? mdiTelescope : mdiCctv);
  }

  protected override render() {
    if (!this._config || !this.hass) {
      return nothing;
    }
    const views = this._config.views;
    const active = views[this._active];
    const insetIndex = this._insetIndex();
    const ratio = parseRatio(this._config.aspect_ratio);
    const controller = this._controller();
    const activeState = active.entity
      ? this.hass.states[active.entity]
      : undefined;
    const activeName = viewName(this.hass, active, activeState);
    const shown = this._controlsShown || this.preview;

    return html`
      <ha-card class=${classMap({ fullscreen: this._fullscreen })}>
        <div
          class=${classMap({
            stage: true,
            "controls-shown": shown,
            moving: this._moving,
          })}
          style=${styleMap({ "--cv-ratio": String(ratio) })}
          tabindex="0"
          role="group"
          aria-roledescription="camera"
          aria-label=${activeName}
          aria-keyshortcuts=${this._shortcuts(controller)}
          @keydown=${this._stageKeyDown}
          @keyup=${this._stageKeyUp}
          @pointermove=${this._onPointerMove}
          @pointerdown=${this._onStagePointerDown}
          @focusin=${this._onFocusIn}
          @focusout=${this._onFocusOut}
        >
          ${repeat(
            views,
            (view, index) => `${index}:${view.entity}`,
            (view, index) => this._renderSlot(view, index, insetIndex)
          )}
          ${this._renderProblem(active)}
          ${this._config.show_name && active.entity
            ? html`<span class="name-chip">${activeName}</span>`
            : nothing}
          ${this._moving && controller ? this._renderMove(controller) : nothing}
          ${this._renderControls(controller)}
        </div>
      </ha-card>
    `;
  }

  private _shortcuts(controller: PtzController | undefined) {
    const keys: string[] = [];
    if ((this._config?.views.length ?? 0) > 1) {
      keys.push("L");
    }
    if (controller) {
      keys.push("M");
    }
    if (this._canFullscreen()) {
      keys.push("F");
    }
    return keys.join(" ");
  }

  private _renderSlot(view: ViewConfig, index: number, insetIndex?: number) {
    const isMain = index === this._active;
    const isInset = index === insetIndex;
    if (!view.entity || (!isMain && !isInset)) {
      return nothing;
    }
    const stateObj = this.hass!.states[view.entity];
    const name = viewName(this.hass!, view, stateObj);
    const player =
      stateObj && stateObj.state !== "unavailable"
        ? this._player(index, view)
        : nothing;
    if (isMain) {
      return html`<div class="slot main">${player}</div>`;
    }
    return html`<div
      class="slot inset"
      role="button"
      tabindex="0"
      aria-label=${`Show ${name}`}
      data-tip=${`Show ${name} (L)`}
      data-tip-pos="end"
      @click=${this._swap}
      @keydown=${this._insetKeyDown}
    >
      ${player}
      <span class="inset-name" aria-hidden="true">${name}</span>
    </div>`;
  }

  private _renderProblem(view: ViewConfig) {
    let text: string | undefined;
    if (!view.entity) {
      text = "Pick a camera in the card editor";
    } else {
      const stateObj = this.hass!.states[view.entity];
      if (!stateObj) {
        text = `${view.entity} was not found`;
      } else if (stateObj.state === "unavailable") {
        text = this.hass!.formatEntityState?.(stateObj) ?? "Unavailable";
      }
    }
    return text
      ? html`<div class="problem">${icon(mdiCameraOff)}<span>${text}</span></div>`
      : nothing;
  }

  private _renderControls(controller: PtzController | undefined) {
    const views = this._config!.views;
    const canFullscreen = this._canFullscreen();
    const presets = this._moving ? (controller?.presets ?? []) : [];
    if (views.length < 2 && !controller && !canFullscreen) {
      return nothing;
    }
    return html`<div
      class="controls"
      @pointerenter=${() => (this._pointerInControls = true)}
      @pointerleave=${() => {
        this._pointerInControls = false;
        this._wake();
      }}
    >
      ${views.length > 1
        ? html`<div class="group" role="group" aria-label="Views">
            ${views.map((view, index) => {
              const name = viewName(this.hass!, view, this.hass!.states[view.entity]);
              return html`<button
                type="button"
                class="control"
                aria-label=${name}
                aria-pressed=${index === this._active ? "true" : "false"}
                data-tip=${name}
                data-tip-pos=${index === 0 ? "start" : "center"}
                @click=${() => this._select(index)}
              >
                ${this._viewIcon(view, name)}
              </button>`;
            })}
          </div>`
        : nothing}
      <span class="spacer"></span>
      ${presets.length
        ? html`<div class="menu-anchor">
            <button
              type="button"
              class="control"
              aria-label="Presets"
              aria-haspopup="menu"
              aria-expanded=${this._presetsOpen ? "true" : "false"}
              data-tip="Presets"
              @click=${this._togglePresets}
            >
              ${icon(mdiBookmarkOutline)}
            </button>
            ${this._presetsOpen
              ? html`<div class="menu" role="menu" aria-label="Presets">
                  ${presets.map(
                    (preset) => html`<button
                      type="button"
                      role="menuitemradio"
                      aria-checked=${preset === controller!.currentPreset
                        ? "true"
                        : "false"}
                      @click=${() => {
                        this._presetsOpen = false;
                        this._run(() => controller!.gotoPreset(preset));
                      }}
                    >
                      <span class="check">${preset === controller!.currentPreset
                        ? icon(mdiCheck)
                        : nothing}</span>
                      ${preset}
                    </button>`
                  )}
                </div>`
              : nothing}
          </div>`
        : nothing}
      ${controller?.canGoHome && this._moving
        ? html`<button
            type="button"
            class="control"
            aria-label="Go to the home position"
            data-tip="Home position"
            @click=${() => this._run(() => controller.home())}
          >
            ${icon(mdiHomeOutline)}
          </button>`
        : nothing}
      ${controller
        ? html`<button
            type="button"
            class="control"
            aria-label="Move the camera"
            aria-pressed=${this._moving ? "true" : "false"}
            aria-keyshortcuts="M"
            data-tip=${this._moving ? "Done moving (M)" : "Move the camera (M)"}
            data-tip-pos=${canFullscreen ? "center" : "end"}
            @click=${this._toggleMove}
          >
            ${icon(mdiArrowAll)}
          </button>`
        : nothing}
      ${canFullscreen
        ? html`<button
            type="button"
            class="control"
            aria-label=${this._fullscreen ? "Exit full screen" : "Full screen"}
            aria-keyshortcuts="F"
            data-tip=${this._fullscreen ? "Exit full screen (F)" : "Full screen (F)"}
            data-tip-pos="end"
            @click=${this._toggleFullscreen}
          >
            ${icon(this._fullscreen ? mdiFullscreenExit : mdiFullscreen)}
          </button>`
        : nothing}
    </div>`;
  }

  private _renderMove(controller: PtzController) {
    const button = (command: PtzCommand, path: string, area?: string) =>
      controller.commands.has(command)
        ? html`<button
            type="button"
            class=${classMap({ control: true, pad: true, held: this._held === command })}
            style=${styleMap({ gridArea: area })}
            aria-label=${COMMAND_LABELS[command]}
            data-tip=${COMMAND_LABELS[command]}
            @pointerdown=${(ev: PointerEvent) => this._press(ev, command)}
            @pointerup=${this._stopHeld}
            @pointercancel=${this._stopHeld}
            @lostpointercapture=${this._stopHeld}
            @contextmenu=${(ev: Event) => ev.preventDefault()}
            @keydown=${(ev: KeyboardEvent) => this._padKeyDown(ev, command)}
            @keyup=${this._padKeyUp}
          >
            ${icon(path)}
          </button>`
        : nothing;
    const hasZoom =
      controller.commands.has("zoom_in") || controller.commands.has("zoom_out");
    return html`
      <div class="dpad" role="group" aria-label="Pan and tilt">
        ${button("up", mdiChevronUp, "up")}
        ${button("left", mdiChevronLeft, "left")}
        ${button("right", mdiChevronRight, "right")}
        ${button("down", mdiChevronDown, "down")}
      </div>
      ${hasZoom
        ? html`<div class="zoom" role="group" aria-label="Zoom">
            ${button("zoom_in", mdiMagnifyPlusOutline)}
            ${button("zoom_out", mdiMagnifyMinusOutline)}
          </div>`
        : nothing}
    `;
  }

  private _run(fn: () => Promise<void>) {
    fn().catch((err) => {
      // eslint-disable-next-line no-console
      console.error("camera-views-card:", err);
    });
  }

  // Shows the controls, and hides them again after a while unless they are
  // in use
  private _wake = () => {
    this._controlsShown = true;
    clearTimeout(this._hideTimer);
    this._hideTimer = window.setTimeout(() => {
      if (
        this._moving ||
        this._presetsOpen ||
        this._focusInside ||
        this._pointerInControls ||
        this._held
      ) {
        this._wake();
        return;
      }
      this._controlsShown = false;
    }, CONTROLS_TIMEOUT);
  };

  private _onPointerMove(ev: PointerEvent) {
    if (ev.pointerType === "mouse") {
      this._wake();
    }
  }

  private _onStagePointerDown(ev: PointerEvent) {
    const onPicture = !(ev.target as HTMLElement).closest?.(
      ".controls, .dpad, .zoom, .inset"
    );
    if (onPicture && this._presetsOpen) {
      this._presetsOpen = false;
    }
    // A tap on the picture shows or hides the controls on a touch screen
    if (
      onPicture &&
      ev.pointerType !== "mouse" &&
      this._controlsShown &&
      !this._moving
    ) {
      clearTimeout(this._hideTimer);
      this._controlsShown = false;
      return;
    }
    this._wake();
  }

  // Keyboard focus keeps the controls up; a click's focus doesn't
  private _onFocusIn = (ev: FocusEvent) => {
    const target = ev.composedPath()[0] as Element | undefined;
    this._focusInside = Boolean(target?.matches?.(":focus-visible"));
    if (this._focusInside) {
      this._wake();
    }
  };

  private _onFocusOut = (ev: FocusEvent) => {
    const stage = ev.currentTarget as HTMLElement;
    if (!stage.contains(ev.relatedTarget as Node)) {
      this._focusInside = false;
    }
  };

  private _select(index: number) {
    if (index === this._active) {
      return;
    }
    this._stopHeld();
    this._presetsOpen = false;
    this._active = index;
    if (this._moving && !this._controller(index)) {
      this._moving = false;
    }
  }

  private _swap = () => {
    const count = this._config?.views.length ?? 0;
    if (count > 1) {
      this._select(this._insetIndex() ?? (this._active + 1) % count);
    }
  };

  private _insetKeyDown(ev: KeyboardEvent) {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      ev.stopPropagation();
      this._swap();
    }
  }

  private _toggleMove = () => {
    this._stopHeld();
    this._presetsOpen = false;
    this._moving = !this._moving;
    this._wake();
  };

  private _togglePresets = () => {
    this._presetsOpen = !this._presetsOpen;
    if (this._presetsOpen) {
      this.updateComplete.then(() => {
        (this.renderRoot.querySelector(".menu button") as HTMLElement)?.focus();
      });
    }
  };

  private _press(ev: PointerEvent, command: PtzCommand) {
    if (ev.button !== 0) {
      return;
    }
    ev.preventDefault();
    (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
    this._start(command);
  }

  private _start(command: PtzCommand) {
    const controller = this._controller();
    if (!controller?.commands.has(command) || this._held === command) {
      return;
    }
    if (this._held) {
      controller.stop();
    }
    this._held = command;
    controller.move(command);
  }

  private _stopHeld = () => {
    if (!this._held) {
      return;
    }
    this._held = undefined;
    this._controller()?.stop();
  };

  private _padKeyDown(ev: KeyboardEvent, command: PtzCommand) {
    if ((ev.key === "Enter" || ev.key === " ") && !ev.repeat) {
      ev.preventDefault();
      ev.stopPropagation();
      this._start(command);
    }
  }

  private _padKeyUp = (ev: KeyboardEvent) => {
    if (ev.key === "Enter" || ev.key === " ") {
      this._stopHeld();
    }
  };

  private _stageKeyDown(ev: KeyboardEvent) {
    this._wake();
    if (ev.ctrlKey || ev.metaKey || ev.altKey) {
      return;
    }
    const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (key === "Escape" && this._presetsOpen) {
      this._presetsOpen = false;
      return;
    }
    // Arrow keys move the camera, unless a menu is open
    if (this._moving && key in ARROW_KEYS && !this._presetsOpen) {
      ev.preventDefault();
      if (!ev.repeat) {
        this._start(ARROW_KEYS[key]);
      }
      return;
    }
    if (ev.repeat) {
      return;
    }
    if (key === "l" && (this._config?.views.length ?? 0) > 1) {
      ev.preventDefault();
      this._swap();
    } else if (key === "m" && this._controller()) {
      ev.preventDefault();
      this._toggleMove();
    } else if (key === "f" && this._canFullscreen()) {
      ev.preventDefault();
      this._toggleFullscreen();
    } else if (key === "Escape" && this._moving) {
      this._toggleMove();
    }
  }

  private _stageKeyUp(ev: KeyboardEvent) {
    const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (key in ARROW_KEYS && this._held === ARROW_KEYS[key]) {
      this._stopHeld();
    }
  }

  private _canFullscreen() {
    return Boolean(document.fullscreenEnabled) && !this.preview;
  }

  private _toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
      return;
    }
    const card = this.renderRoot.querySelector("ha-card");
    card?.requestFullscreen().catch(() => undefined);
  };

  private _onFullscreenChange = () => {
    const card = this.renderRoot.querySelector("ha-card");
    this._fullscreen = Boolean(card) && document.fullscreenElement === card;
  };

  static override styles = css`
    :host {
      display: block;
      /* Everything over the picture: translucent black, white icons */
      --cv-glass: rgb(0 0 0 / 45%);
      --cv-glass-strong: rgb(0 0 0 / 65%);
      --cv-glass-hover: rgb(255 255 255 / 16%);
      --cv-glass-pressed: rgb(255 255 255 / 28%);
      --cv-glass-border: rgb(255 255 255 / 14%);
      --cv-on-glass: #fff;
      --cv-control: clamp(32px, 9cqw, 40px);
      --cv-pad: clamp(30px, 10cqw, 48px);
      --cv-gap: 8px;
      --cv-motion: 200ms ease-out;
    }

    ha-card {
      overflow: hidden;
      height: 100%;
      background: #000;
    }

    .stage {
      position: relative;
      aspect-ratio: var(--cv-ratio);
      background: #000;
      overflow: hidden;
      outline: none;
      container-type: inline-size;
      -webkit-tap-highlight-color: transparent;
    }

    .stage:focus-visible {
      box-shadow: inset 0 0 0 2px var(--primary-color);
    }

    .slot {
      --ha-card-border-radius: 0;
      --ha-card-border-width: 0;
      --ha-card-box-shadow: none;
      --ha-card-background: #000;
      background: #000;
    }

    .slot > :not(.inset-name) {
      display: block;
      width: 100%;
      height: 100%;
    }

    .slot.main {
      position: absolute;
      inset: 0;
    }

    .slot.inset {
      position: absolute;
      right: var(--cv-gap);
      bottom: var(--cv-gap);
      z-index: 2;
      width: clamp(96px, 28%, 256px);
      aspect-ratio: var(--cv-ratio);
      border: 1px solid rgb(255 255 255 / 45%);
      border-radius: 6px;
      box-shadow: 0 2px 8px rgb(0 0 0 / 50%);
      cursor: pointer;
      outline: none;
      transition:
        bottom var(--cv-motion),
        border-color var(--cv-motion);
    }

    .slot.inset > :not(.inset-name) {
      border-radius: 5px;
      overflow: hidden;
    }

    .controls-shown .slot.inset {
      bottom: calc(var(--cv-control) + 3 * var(--cv-gap));
    }

    .slot.inset:hover,
    .slot.inset:focus-visible {
      border-color: var(--primary-color);
    }

    .slot.inset:focus-visible {
      box-shadow:
        0 0 0 2px var(--primary-color),
        0 2px 8px rgb(0 0 0 / 50%);
    }

    .inset-name {
      position: absolute;
      left: 0;
      bottom: 0;
      max-width: calc(100% - 8px);
      padding: 0 6px;
      border-radius: 0 4px 0 5px;
      background: var(--cv-glass);
      color: var(--cv-on-glass);
      font-size: var(--ha-font-size-xs, 12px);
      line-height: 20px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      pointer-events: none;
    }

    .fallback {
      width: 100%;
      height: 100%;
    }

    .name-chip {
      position: absolute;
      top: var(--cv-gap);
      right: var(--cv-gap);
      z-index: 1;
      max-width: calc(100% - 16px);
      padding: 4px 8px;
      border-radius: 6px;
      background: var(--cv-glass);
      color: var(--cv-on-glass);
      font-size: var(--ha-font-size-m, 14px);
      line-height: 20px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      pointer-events: none;
    }

    .problem {
      position: absolute;
      inset: 0;
      z-index: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 16px;
      background: var(--cv-glass);
      color: rgb(255 255 255 / 85%);
      text-align: center;
      font-size: var(--ha-font-size-m, 14px);
    }

    .problem svg {
      width: 32px;
      height: 32px;
    }

    /* The controls over the bottom of the picture */
    .controls {
      position: absolute;
      left: var(--cv-gap);
      right: var(--cv-gap);
      bottom: var(--cv-gap);
      z-index: 3;
      display: flex;
      align-items: center;
      gap: 4px;
      opacity: 0;
      transform: translateY(4px);
      pointer-events: none;
      transition:
        opacity var(--cv-motion),
        transform var(--cv-motion);
    }

    .controls-shown .controls,
    .controls:has(:focus-visible) {
      opacity: 1;
      transform: none;
      pointer-events: auto;
    }

    .spacer {
      flex: 1;
    }

    .group {
      display: flex;
      gap: 2px;
      padding: 2px;
      border-radius: calc(var(--cv-control) / 2 + 2px);
      background: var(--cv-glass);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .group .control {
      background: transparent;
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }

    button {
      font: inherit;
      -webkit-tap-highlight-color: transparent;
    }

    .control {
      position: relative;
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: var(--cv-control);
      height: var(--cv-control);
      padding: 0;
      border: none;
      border-radius: 50%;
      background: var(--cv-glass);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      color: var(--cv-on-glass);
      cursor: pointer;
      transition: background-color 150ms ease-out;
    }

    .control:hover,
    .group .control:hover {
      background: var(--cv-glass-hover);
    }

    .control:active,
    .control.held,
    .group .control:active {
      background: var(--cv-glass-pressed);
    }

    .control[aria-pressed="true"],
    .group .control[aria-pressed="true"] {
      background: rgb(255 255 255 / 92%);
      color: #000;
    }

    .control:focus-visible,
    .menu button:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: 1px;
    }

    svg {
      width: 22px;
      height: 22px;
      fill: currentColor;
      flex: none;
    }

    ha-icon {
      --mdc-icon-size: 22px;
      display: flex;
    }

    /* Tooltips: on hover with a mouse, and on keyboard focus */
    [data-tip]::after {
      content: attr(data-tip);
      position: absolute;
      bottom: calc(100% + 8px);
      left: 50%;
      z-index: 5;
      padding: 4px 8px;
      border-radius: 6px;
      background: var(--cv-glass-strong);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      color: var(--cv-on-glass);
      font-size: var(--ha-font-size-s, 12px);
      font-weight: var(--ha-font-weight-medium, 500);
      line-height: 16px;
      white-space: nowrap;
      opacity: 0;
      transform: translate(-50%, 2px);
      transition:
        opacity 120ms ease-out,
        transform 120ms ease-out;
      pointer-events: none;
    }

    [data-tip-pos="start"]::after {
      left: 0;
      transform: translate(0, 2px);
    }

    [data-tip-pos="end"]::after {
      left: auto;
      right: 0;
      transform: translate(0, 2px);
    }

    @media (hover: hover) {
      [data-tip]:hover::after {
        opacity: 1;
        transform: translate(-50%, 0);
        transition-delay: 400ms;
      }
      [data-tip-pos="start"]:hover::after,
      [data-tip-pos="end"]:hover::after {
        transform: none;
      }
    }

    [data-tip]:focus-visible::after {
      opacity: 1;
      transform: translate(-50%, 0);
    }

    [data-tip-pos="start"]:focus-visible::after,
    [data-tip-pos="end"]:focus-visible::after {
      transform: none;
    }

    [aria-expanded="true"]::after {
      display: none;
    }

    /* Move: a direction pad and zoom over the picture */
    .dpad {
      position: absolute;
      left: var(--cv-gap);
      bottom: calc(var(--cv-control) + 3 * var(--cv-gap));
      z-index: 3;
      display: grid;
      grid-template-columns: repeat(3, var(--cv-pad));
      grid-template-rows: repeat(3, var(--cv-pad));
      grid-template-areas:
        ". up ."
        "left . right"
        ". down .";
      padding: 4px;
      border-radius: 50%;
      background: var(--cv-glass);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .zoom {
      position: absolute;
      right: var(--cv-gap);
      bottom: calc(var(--cv-control) + 3 * var(--cv-gap));
      z-index: 3;
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 4px;
      border-radius: calc(var(--cv-pad) / 2 + 4px);
      background: var(--cv-glass);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }

    .control.pad {
      width: var(--cv-pad);
      height: var(--cv-pad);
      background: transparent;
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
    }

    .control.pad:hover {
      background: var(--cv-glass-hover);
    }

    .control.pad:active,
    .control.pad.held {
      background: var(--cv-glass-pressed);
    }

    .dpad .control.pad svg {
      width: 28px;
      height: 28px;
    }

    .zoom [data-tip]::after {
      bottom: 50%;
      left: auto;
      right: calc(100% + 12px);
      transform: translate(2px, 50%);
    }

    @media (hover: hover) {
      .zoom [data-tip]:hover::after {
        transform: translate(0, 50%);
      }
    }

    .zoom [data-tip]:focus-visible::after {
      transform: translate(0, 50%);
    }

    /* Presets */
    .menu-anchor {
      position: relative;
    }

    .menu {
      position: absolute;
      right: 0;
      bottom: calc(100% + 8px);
      z-index: 6;
      display: flex;
      flex-direction: column;
      min-width: 160px;
      max-height: 60cqw;
      overflow-y: auto;
      padding: 4px;
      border: 1px solid var(--cv-glass-border);
      border-radius: 12px;
      background: var(--cv-glass-strong);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
    }

    .menu button {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 36px;
      padding: 0 12px 0 8px;
      border: none;
      border-radius: 8px;
      background: transparent;
      color: var(--cv-on-glass);
      font-size: var(--ha-font-size-m, 14px);
      text-align: start;
      white-space: nowrap;
      cursor: pointer;
    }

    .menu button:hover {
      background: var(--cv-glass-hover);
    }

    .check {
      display: inline-flex;
      width: 20px;
    }

    .check svg {
      width: 18px;
      height: 18px;
    }

    ha-card.fullscreen {
      border-radius: 0;
    }

    ha-card.fullscreen .stage {
      height: 100%;
      aspect-ratio: auto;
    }

    ha-card.fullscreen .slot.main {
      display: flex;
      align-items: center;
      justify-content: center;
    }

    ha-card.fullscreen .slot.main > * {
      width: min(100%, calc(100dvh * var(--cv-ratio)));
      height: auto;
    }

    @media (prefers-reduced-motion: reduce) {
      * {
        transition: none !important;
      }
    }
  `;
}

export const registerCard = () => {
  if (!customElements.get(CARD_TYPE)) {
    customElements.define(CARD_TYPE, CameraViewsCard);
  }
};
