/**
 * `camera-views-card`: a camera with several views to swap between, played
 * through the built-in picture card, with pan, tilt and zoom over the picture.
 *
 * @module
 */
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
import { html, LitElement, nothing, type PropertyValues } from "lit";
import { property, query, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { repeat } from "lit/directives/repeat.js";
import { styleMap } from "lit/directives/style-map.js";
import type {
  CardHelpers,
  HomeAssistant,
  LovelaceCard,
  LovelaceCardConfig,
  LovelaceGridOptions,
  PictureEntityCardConfig,
} from "../ha/types";
import { icon } from "../utils/icon";
import {
  listCameras,
  parseCardConfig,
  viewName,
  viewsForCamera,
  type CameraViewsCardConfig,
  type ViewConfig,
} from "./config";
import { CARD_TYPE } from "./const";
import { cardConfigForm } from "./editor-form";
import { resolvePtz, type PtzCommand, type PtzController } from "./ptz";
import { cardStyles } from "./styles";

// How long the controls stay after the pointer stops, like the frontend's
// own camera player
const CONTROLS_TIMEOUT = 3000;

const parseRatio = (ratio: string): number => {
  const match = /^\s*(\d+(?:\.\d+)?)\s*[:x/]\s*(\d+(?:\.\d+)?)\s*$/.exec(ratio);

  if (match && Number(match[2]) > 0) {
    return Number(match[1]) / Number(match[2]);
  }

  const percent = /^\s*(\d+(?:\.\d+)?)%\s*$/.exec(ratio);

  if (percent && Number(percent[1]) > 0) {
    return 100 / Number(percent[1]);
  }

  return 16 / 9;
};

const COMMAND_LABELS = {
  up: "Tilt up",
  down: "Tilt down",
  left: "Pan left",
  right: "Pan right",
  zoom_in: "Zoom in",
  zoom_out: "Zoom out",
} satisfies Record<PtzCommand, string>;

const ARROW_KEYS = new Map<string, PtzCommand>([
  ["ArrowUp", "up"],
  ["ArrowDown", "down"],
  ["ArrowLeft", "left"],
  ["ArrowRight", "right"],
  ["+", "zoom_in"],
  ["=", "zoom_in"],
  ["-", "zoom_out"],
]);

const viewKey = (view: ViewConfig, index: number) => `${index}:${view.entity}`;

// Single letters match either case
const normalizeKey = (key: string) =>
  key.length === 1 ? key.toLowerCase() : key;

let helpersPromise: Promise<CardHelpers> | undefined;

const loadHelpers = (): Promise<CardHelpers> | undefined => {
  if (!helpersPromise && window.loadCardHelpers) {
    helpersPromise = window.loadCardHelpers();
  }

  return helpersPromise;
};

const logError = (error: Error) => {
  console.error("camera-views-card:", error);
};

export class CameraViewsCard extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;

  @property({ type: Boolean }) public preview = false;

  @state() private _config?: CameraViewsCardConfig;

  @state() private _active = 0;

  @state() private _moving = false;

  @state() private _held?: PtzCommand;

  @state() private _fullscreen = false;

  @state() private _fullscreenRatio?: string;

  @state() private _helpers?: CardHelpers;

  @state() private _controlsShown = true;

  @state() private _presetsOpen = false;

  @query("ha-card") private _card?: HTMLElement;

  @query(".menu button") private _firstPreset?: HTMLButtonElement;

  // One player per view, kept while the card lives, so a swap is instant
  private _players = new Map<string, LovelaceCard>();

  private _ptz = new Map<string, PtzController | undefined>();

  private _ptzEntities?: HomeAssistant["entities"];

  private _hideTimer?: number;

  private _focusInside = false;

  private _pointerInControls = false;

  public static getStubConfig(
    hass: HomeAssistant,
    entities: string[] = [],
    entitiesFallback: string[] = []
  ) {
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

  public setConfig(config: LovelaceCardConfig): void {
    const parsed = parseCardConfig(config);
    const old = this._config;

    if (
      !old ||
      old.views.map((view) => view.entity).join() !==
        parsed.views.map((view) => view.entity).join() ||
      old.camera_view !== parsed.camera_view ||
      old.fit_mode !== parsed.fit_mode ||
      old.aspect_ratio !== parsed.aspect_ratio
    ) {
      this._players.clear();
    }

    this._ptz.clear();
    this._config = parsed;

    if (this._active >= parsed.views.length) {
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
    window.removeEventListener("resize", this._onFullscreenResize);
  }

  protected override willUpdate(changedProperties: PropertyValues): void {
    if (!this._helpers) {
      void loadHelpers()?.then((helpers) => {
        this._helpers = helpers;
      });
    }

    // The PTZ controls come from the registry; they read states live
    if (
      changedProperties.has("hass") &&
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

    const key = viewKey(view, index);

    if (!this._ptz.has(key)) {
      this._ptz.set(key, resolvePtz(this.hass, view));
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

  // In full screen, the screen's own shape, so the picture fills it
  private _aspectRatio(config: CameraViewsCardConfig) {
    return this._fullscreenRatio ?? config.aspect_ratio;
  }

  private _playerConfig(
    config: CameraViewsCardConfig,
    entity: string
  ): PictureEntityCardConfig {
    return {
      type: "picture-entity",
      entity,
      camera_view: config.camera_view,
      fit_mode: this._fullscreenRatio ? "contain" : config.fit_mode,
      aspect_ratio: this._aspectRatio(config),
      show_name: false,
      show_state: false,
      tap_action: { action: "none" },
      hold_action: { action: "none" },
      double_tap_action: { action: "none" },
    };
  }

  // Changing the shape of a player doesn't restart its stream
  private _resizePlayers() {
    if (!this._config) {
      return;
    }

    for (const [key, player] of this._players) {
      // Keys are `<index>:<entity>`
      const entity = key.slice(key.indexOf(":") + 1);

      player.setConfig(this._playerConfig(this._config, entity));
    }
  }

  private _player(index: number, view: ViewConfig) {
    const existing = this._players.get(viewKey(view, index));

    if (existing) {
      return existing;
    }

    if (!this._config) {
      return nothing;
    }

    if (this._helpers) {
      const player = this._helpers.createCardElement(
        this._playerConfig(this._config, view.entity)
      );

      player.hass = this.hass;
      this._players.set(viewKey(view, index), player);

      return player;
    }

    // Waits for the helpers; the stage is already black
    if (window.loadCardHelpers) {
      return nothing;
    }

    // Without the card helpers, outside a dashboard: a still or MJPEG picture
    const stateObj = this.hass?.states[view.entity];
    const token: string | undefined = stateObj?.attributes.access_token;

    const src: string | undefined =
      this._config.camera_view === "live" && token
        ? `/api/camera_proxy_stream/${view.entity}?token=${token}`
        : stateObj?.attributes.entity_picture;

    return src
      ? html`<img
          class="fallback"
          style=${styleMap({ objectFit: this._config.fit_mode })}
          src=${src}
          alt=""
        />`
      : nothing;
  }

  private _viewIcon(view: ViewConfig, name: string) {
    // ha-icon isn't a promised API, so it's only used when it's there
    if (view.icon && customElements.get("ha-icon")) {
      return html`<ha-icon .icon=${view.icon}></ha-icon>`;
    }

    const key = this.hass?.entities[view.entity]?.translation_key ?? "";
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
    const controller = this._controller();

    const activeName = viewName(
      this.hass,
      active,
      this.hass.states[active.entity]
    );

    return html`
      <ha-card class=${classMap({ fullscreen: this._fullscreen })}>
        <div
          class=${classMap({
            stage: true,
            "controls-shown": this._controlsShown || this.preview,
            moving: this._moving,
          })}
          style=${styleMap({
            "--cv-ratio": String(parseRatio(this._aspectRatio(this._config))),
          })}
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
          ${repeat(views, viewKey, (view, index) =>
            this._renderSlot(view, index, insetIndex)
          )}
          ${this._renderProblem(active)}
          ${
            this._config.show_name && active.entity
              ? html`<span
                  class=${classMap({
                    "name-chip": true,
                    // The other top corner from an inset at the top right
                    left:
                      this._config.inset &&
                      views.length > 1 &&
                      this._config.inset_position === "top-right",
                    "beside-inset":
                      insetIndex !== undefined &&
                      this._config.inset_position.startsWith("top"),
                  })}
                  >${activeName}</span
                >`
              : nothing
          }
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

    if (!this.hass || !view.entity || (!isMain && !isInset)) {
      return nothing;
    }

    const stateObj = this.hass.states[view.entity];

    const player =
      stateObj && stateObj.state !== "unavailable"
        ? this._player(index, view)
        : nothing;

    const name = viewName(this.hass, view, stateObj);

    const [vertical, horizontal] = (
      this._config?.inset_position ?? "top-right"
    ).split("-");

    // One template for the main view and the inset, so a swap only changes
    // the slot's class and keeps its player where it is: moving a player
    // restarts its stream
    return html`<div
      class=${classMap({
        slot: true,
        main: isMain,
        inset: isInset,
        [vertical]: isInset,
        [horizontal]: isInset,
      })}
      role=${ifDefined(isInset ? "button" : undefined)}
      tabindex=${ifDefined(isInset ? "0" : undefined)}
      aria-label=${ifDefined(isInset ? `Show ${name}` : undefined)}
      data-tip=${ifDefined(isInset ? `Show ${name} (L)` : undefined)}
      data-tip-pos=${ifDefined(
        isInset ? (horizontal === "left" ? "start" : "end") : undefined
      )}
      @click=${isInset ? this._swap : nothing}
      @keydown=${isInset ? this._insetKeyDown : nothing}
    >
      ${player}
      ${
        isInset
          ? html`<span class="inset-name" aria-hidden="true">${name}</span>`
          : nothing
      }
    </div>`;
  }

  private _renderProblem(view: ViewConfig) {
    const stateObj = this.hass?.states[view.entity];
    let text: string | undefined;

    if (!view.entity) {
      text = "Pick a camera in the card editor";
    } else if (!stateObj) {
      text = `${view.entity} was not found`;
    } else if (stateObj.state === "unavailable") {
      text = this.hass?.formatEntityState(stateObj) ?? "Unavailable";
    }

    return text
      ? html`<div class="problem">
          ${icon(mdiCameraOff)}<span>${text}</span>
        </div>`
      : nothing;
  }

  private _renderControls(controller: PtzController | undefined) {
    if (!this._config || !this.hass) {
      return nothing;
    }

    const hass = this.hass;
    const views = this._config.views;
    const canFullscreen = this._canFullscreen();

    if (views.length < 2 && !controller && !canFullscreen) {
      return nothing;
    }

    return html`<div
      class="controls"
      @pointerenter=${this._onControlsPointerEnter}
      @pointerleave=${this._onControlsPointerLeave}
    >
      ${
        views.length > 1
          ? html`<div class="group" role="group" aria-label="Views">
              ${views.map((view, index) => {
                const name = viewName(hass, view, hass.states[view.entity]);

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
          : nothing
      }
      <span class="spacer"></span>
      ${
        this._moving && controller
          ? this._renderMoveActions(hass, controller)
          : nothing
      }
      ${
        controller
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
          : nothing
      }
      ${
        canFullscreen
          ? html`<button
              type="button"
              class="control"
              aria-label=${this._fullscreen ? "Exit full screen" : "Full screen"}
              aria-keyshortcuts="F"
              data-tip=${
                this._fullscreen ? "Exit full screen (F)" : "Full screen (F)"
              }
              data-tip-pos="end"
              @click=${this._toggleFullscreen}
            >
              ${icon(this._fullscreen ? mdiFullscreenExit : mdiFullscreen)}
            </button>`
          : nothing
      }
    </div>`;
  }

  // Presets and the home position, next to the Move button while moving
  private _renderMoveActions(hass: HomeAssistant, controller: PtzController) {
    const presets = controller.presets(hass);
    const current = controller.currentPreset(hass);

    return html`
      ${
        presets.length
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
              ${
                this._presetsOpen
                  ? html`<div class="menu" role="menu" aria-label="Presets">
                      ${presets.map(
                        // Without a current preset, such as on Reolink,
                        // which doesn't report it, there's nothing to tick
                        (preset) =>
                          html`<button
                            type="button"
                            role=${
                              current === undefined
                                ? "menuitem"
                                : "menuitemradio"
                            }
                            aria-checked=${ifDefined(
                              current === undefined
                                ? undefined
                                : String(preset === current)
                            )}
                            @click=${() => {
                              this._presetsOpen = false;
                              controller
                                .gotoPreset(hass, preset)
                                .catch(logError);
                            }}
                          >
                            ${
                              current === undefined
                                ? nothing
                                : html`<span class="check"
                                    >${
                                      preset === current
                                        ? icon(mdiCheck)
                                        : nothing
                                    }</span
                                  >`
                            }
                            ${preset}
                          </button>`
                      )}
                    </div>`
                  : nothing
              }
            </div>`
          : nothing
      }
      ${
        controller.canGoHome
          ? html`<button
              type="button"
              class="control"
              aria-label="Go to the home position"
              data-tip="Home position"
              @click=${() => controller.home(hass).catch(logError)}
            >
              ${icon(mdiHomeOutline)}
            </button>`
          : nothing
      }
    `;
  }

  private _renderMove(controller: PtzController) {
    const button = (command: PtzCommand, path: string, area?: string) =>
      controller.commands.has(command)
        ? html`<button
            type="button"
            class=${classMap({
              control: true,
              pad: true,
              held: this._held === command,
            })}
            style=${styleMap({ gridArea: area })}
            aria-label=${COMMAND_LABELS[command]}
            data-tip=${COMMAND_LABELS[command]}
            @pointerdown=${(
              ev: PointerEvent & { currentTarget: HTMLElement }
            ) => this._press(ev, command)}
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
      ${
        hasZoom
          ? html`<div class="zoom" role="group" aria-label="Zoom">
              ${button("zoom_in", mdiMagnifyPlusOutline)}
              ${button("zoom_out", mdiMagnifyMinusOutline)}
            </div>`
          : nothing
      }
    `;
  }

  // Shows the controls, and hides them again after a while unless they're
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

  private _onControlsPointerEnter = () => {
    this._pointerInControls = true;
  };

  private _onControlsPointerLeave = () => {
    this._pointerInControls = false;
    this._wake();
  };

  private _onPointerMove = (ev: PointerEvent) => {
    if (ev.pointerType === "mouse") {
      this._wake();
    }
  };

  private _onStagePointerDown = (ev: PointerEvent) => {
    const onPicture = !(
      ev.target instanceof Element &&
      ev.target.closest(".controls, .dpad, .zoom, .inset")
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
  };

  // Keyboard focus keeps the controls up; a click's focus doesn't
  private _onFocusIn = (ev: FocusEvent) => {
    const [target] = ev.composedPath();

    this._focusInside =
      target instanceof Element && target.matches(":focus-visible");

    if (this._focusInside) {
      this._wake();
    }
  };

  private _onFocusOut = (ev: FocusEvent & { currentTarget: HTMLElement }) => {
    if (
      !(ev.relatedTarget instanceof Node) ||
      !ev.currentTarget.contains(ev.relatedTarget)
    ) {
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

  private _insetKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      ev.stopPropagation();
      this._swap();
    }
  };

  private _toggleMove = () => {
    this._stopHeld();
    this._presetsOpen = false;
    this._moving = !this._moving;
    this._wake();
  };

  private _togglePresets = () => {
    this._presetsOpen = !this._presetsOpen;

    if (this._presetsOpen) {
      void this.updateComplete.then(() => {
        this._firstPreset?.focus();
      });
    }
  };

  private _press(
    ev: PointerEvent & { currentTarget: HTMLElement },
    command: PtzCommand
  ) {
    if (ev.button !== 0) {
      return;
    }

    ev.preventDefault();
    ev.currentTarget.setPointerCapture(ev.pointerId);
    this._start(command);
  }

  private _start(command: PtzCommand) {
    const controller = this._controller();

    if (
      !this.hass ||
      !controller?.commands.has(command) ||
      this._held === command
    ) {
      return;
    }

    if (this._held) {
      controller.stop(this.hass);
    }

    this._held = command;
    controller.move(this.hass, command);
  }

  private _stopHeld = () => {
    if (!this._held) {
      return;
    }

    this._held = undefined;

    if (this.hass) {
      this._controller()?.stop(this.hass);
    }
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

  private _stageKeyDown = (ev: KeyboardEvent) => {
    this._wake();

    if (ev.ctrlKey || ev.metaKey || ev.altKey) {
      return;
    }

    const key = normalizeKey(ev.key);

    if (key === "Escape" && this._presetsOpen) {
      this._presetsOpen = false;

      return;
    }

    // Arrow keys move the camera, unless a menu is open
    const command = ARROW_KEYS.get(key);

    if (this._moving && command && !this._presetsOpen) {
      ev.preventDefault();

      if (!ev.repeat) {
        this._start(command);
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
  };

  private _stageKeyUp = (ev: KeyboardEvent) => {
    const command = ARROW_KEYS.get(normalizeKey(ev.key));

    if (command && this._held === command) {
      this._stopHeld();
    }
  };

  private _canFullscreen() {
    return document.fullscreenEnabled && !this.preview;
  }

  private _toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(logError);

      return;
    }

    this._card?.requestFullscreen().catch(logError);
  };

  private _onFullscreenChange = () => {
    this._fullscreen =
      Boolean(this._card) && document.fullscreenElement === this._card;

    if (this._fullscreen) {
      window.addEventListener("resize", this._onFullscreenResize);
    } else {
      window.removeEventListener("resize", this._onFullscreenResize);
    }

    this._onFullscreenResize();
  };

  // The screen's shape, which changes when a phone or tablet turns
  private _onFullscreenResize = () => {
    const ratio = this._fullscreen
      ? `${window.innerWidth}:${window.innerHeight}`
      : undefined;

    if (ratio !== this._fullscreenRatio) {
      this._fullscreenRatio = ratio;
      this._resizePlayers();
    }
  };

  static override styles = cardStyles;
}

export const registerCard = () => {
  if (!customElements.get(CARD_TYPE)) {
    customElements.define(CARD_TYPE, CameraViewsCard);
  }
};
