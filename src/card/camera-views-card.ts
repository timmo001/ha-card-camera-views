/**
 * `camera-views-card`: a camera with several views to swap between, played
 * through the built-in picture card, with pan, tilt and zoom over the
 * picture. Its controls are Groundwork's, on the dashboard's own theme
 * through Groundwork's Home Assistant host tokens.
 *
 * @module
 */
import {
  mdiArrowAll,
  mdiCameraOff,
  mdiCctv,
  mdiChevronDown,
  mdiChevronLeft,
  mdiChevronRight,
  mdiChevronUp,
  mdiFullscreen,
  mdiFullscreenExit,
  mdiHomeOutline,
  mdiKeyboardOutline,
  mdiMagnifyMinusOutline,
  mdiMagnifyPlusOutline,
  mdiTelescope,
} from "@mdi/js";
import { homeAssistantHost } from "@timmo001/groundwork-tokens/home-assistant";
import "@timmo001/groundwork-ui/define/gw-button.ts";
import "@timmo001/groundwork-ui/define/gw-control-bar.ts";
import "@timmo001/groundwork-ui/define/gw-key-list.ts";
import "@timmo001/groundwork-ui/define/gw-popover.ts";
import { shortcutKey } from "@timmo001/groundwork-ui/keys.ts";
import { overlayControls } from "@timmo001/groundwork-ui/overlay-controls.ts";
import {
  wholePicture,
  zoomPicture,
  type PictureView,
  type PictureZoom,
} from "@timmo001/groundwork-ui/picture-zoom.ts";
import {
  steerDirection,
  steerDrag,
  type SteerLine,
  type Steering,
} from "@timmo001/groundwork-ui/steer.ts";
import { html, LitElement, nothing, unsafeCSS, type PropertyValues } from "lit";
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
import { EDITOR_TYPE, registerEditor } from "./editor";
import { watchPicture, type PictureWatch } from "./picture-state";
import { resolvePtz, type PtzCommand, type PtzController } from "./ptz";
import { registerSkeleton } from "./skeleton";
import { cardStyles } from "./styles";

type GwButton = HTMLElementTagNameMap["gw-button"];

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

// + and − zoom the lens in Move, when the camera has zoom buttons, and the
// picture otherwise
const ZOOM_KEYS = new Map<string, -1 | 1>([
  ["+", 1],
  ["=", 1],
  ["-", -1],
]);

const LENS_ZOOM = { 1: "zoom_in", [-1]: "zoom_out" } as const;

/** The keys the help lists, where there's likely a keyboard. */
const KEYS = [
  ["L", "Swap to the next view"],
  ["M", "Start or end Move"],
  ["← ↑ → ↓", "Turn the camera while held, in Move"],
  ["+ −", "Zoom the picture, or the lens in Move"],
  ["0", "The whole picture"],
  ["F", "Full screen"],
  ["?", "These keys and gestures"],
  ["Esc", "End Move"],
] as const;

/** The gestures the help lists, with a mouse or a finger. */
const GESTURES = [
  ["Drag", "Turn the camera in Move, or move a zoomed picture"],
  ["Pinch", "Zoom where you pinch"],
  ["Ctrl + wheel", "Zoom where you point"],
  ["Double-click", "Zoom in there, or back out (double tap on a phone)"],
  ["Tap", "Show or hide the controls"],
] as const;

/** What a press on never steers or moves the picture: the controls. */
const CONTROLS = "gw-button, gw-control-bar, gw-popover, .slot.inset, .pad";

// How near a scale is to whole to count as it
const WHOLE_SLACK = 1.005;

const viewKey = (view: ViewConfig, index: number) => `${index}:${view.entity}`;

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

  // The picture zoom's scale, for the readout in the bar
  @state() private _zoomScale = 1;

  // A drag that's steering the camera, for its line
  @state() private _steerLine?: SteerLine;

  @query("ha-card") private _card?: HTMLElement;

  @query(".stage") private _stage?: HTMLElement;

  @query("gw-control-bar") private _bar?: HTMLElement;

  @query("gw-popover") private _help?: HTMLElementTagNameMap["gw-popover"];

  @query(".help-button") private _helpButton?: HTMLElement;

  // One player per view, kept while the card lives, so a swap is instant
  private _players = new Map<string, LovelaceCard>();

  // The views with a picture or a player's error to show, and whether it has
  // faded in over its skeleton yet. The others on show are loading
  @state() private _ready: ReadonlyMap<string, { arrived: boolean }> =
    new Map();

  // What tells when each view on show is ready, by its key
  private _watches = new Map<string, PictureWatch & { picture: Element }>();

  private _ptz = new Map<string, PtzController | undefined>();

  private _ptzEntities?: HomeAssistant["entities"];

  // Each view's picture zoom, by its index, kept across swaps
  private _pictureViews = new Map<number, PictureView>();

  private _zoom?: PictureZoom;

  private _steering?: Steering;

  private _stopHelpers?: () => void;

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

  public static getConfigElement() {
    return document.createElement(EDITOR_TYPE);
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
      this._stopWatches();
      this._pictureViews.clear();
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
    // Back on the page, the players start again and are watched again
    this.requestUpdate();
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._stopHeld();
    this._stopHelpers?.();
    this._stopHelpers = undefined;
    this._stopWatches();
    this._zoom = undefined;
    this._steering = undefined;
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

  protected override updated(changedProperties: PropertyValues): void {
    if (this.hass) {
      for (const player of this._players.values()) {
        player.hass = this.hass;
      }
    }

    this._startHelpers();
    this._watchPictures();

    // Each view keeps its own zoom; the one swapped away shows whole
    if (changedProperties.has("_active") && this._zoom) {
      for (const picture of this._pictures(".slot:not(.main) .picture")) {
        picture.style.transform = "";
      }

      this._zoom.set(this._pictureViews.get(this._active) ?? wholePicture);
    }
  }

  /** The stage's controls over the picture, its zoom and its steering. */
  private _startHelpers() {
    const stage = this._stage;
    const bar = this._bar;

    if (this._stopHelpers || !stage || !bar) {
      return;
    }

    const stopOverlay = overlayControls(bar, {
      stage,
      always: true,
      stays: () => this._moving || this._held !== undefined,
      pressable: ".slot.inset, .pad",
      ignore: `[data-movable], ${CONTROLS}`,
    });

    const zoom = zoomPicture(stage, {
      parts: () => this._pictures(".slot.main .picture"),
      view: this._pictureViews.get(this._active),
      onChange: (view, place) => {
        this._pictureViews.set(this._active, view);
        this._zoomScale = place.scale;
      },
      // A drag in Move steers the camera instead
      stepsAside: (gesture) => gesture === "drag" && this._moving,
    });

    const steering = steerDrag(stage, {
      active: () => this._moving && this._controller() !== undefined,
      ignore: CONTROLS,
      onSteer: this._steer,
      onStop: this._stopHeld,
      onLine: (line) => {
        this._steerLine = line;
      },
    });

    this._zoom = zoom;
    this._steering = steering;

    this._stopHelpers = () => {
      stopOverlay();
      zoom.stop();
      steering.stop();
    };
  }

  // Watch the views on show. One that's taken away loads again when it's back
  private _watchPictures() {
    if (!this.isConnected) {
      return;
    }

    const pictures = new Map(
      this._pictures(".picture[data-view]").map((picture) => [
        picture.dataset.view ?? "",
        picture,
      ])
    );

    for (const [key, watch] of this._watches) {
      if (pictures.get(key) !== watch.picture) {
        watch.stop();
        this._watches.delete(key);
        this._setReady(key, false);
      }
    }

    for (const [key, picture] of pictures) {
      if (!this._watches.has(key)) {
        const watch = watchPicture(picture, (ready) => {
          this._setReady(key, ready);

          if (ready) {
            void this._finishArrival(key, picture);
          }
        });

        this._watches.set(key, { ...watch, picture });
      }
    }
  }

  private _stopWatches() {
    for (const watch of this._watches.values()) {
      watch.stop();
    }

    this._watches.clear();
    this._ready = new Map();
  }

  private _setReady(key: string, ready: boolean) {
    if (this._ready.has(key) === ready) {
      return;
    }

    const next = new Map(this._ready);

    if (ready) {
      next.set(key, { arrived: false });
    } else {
      next.delete(key);
    }

    this._ready = next;
  }

  // Take the skeleton away once the picture has faded in over it. This also
  // settles when the fade is cut short or never runs, unlike `transitionend`
  private async _finishArrival(key: string, picture: Element) {
    const arrival = this._ready.get(key);

    await this.updateComplete;
    await Promise.allSettled(
      picture.getAnimations().map((animation) => animation.finished)
    );

    // A reconnect may have started another arrival in the meantime
    if (arrival && this._ready.get(key) === arrival) {
      this._ready = new Map(this._ready).set(key, { arrived: true });
    }
  }

  private _pictures(selector: string): HTMLElement[] {
    return [...this.renderRoot.querySelectorAll(selector)].filter(
      (element) => element instanceof HTMLElement
    );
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

    // Waits for the helpers, behind the skeleton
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
      return html`<ha-icon slot="icon" .icon=${view.icon}></ha-icon>`;
    }

    const key = this.hass?.entities[view.entity]?.translation_key ?? "";
    const tele = /tele/i.test(`${key} ${view.entity} ${name}`);

    return html`<span slot="icon" class="icon"
      >${icon(tele ? mdiTelescope : mdiCctv)}</span
    >`;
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
          class=${classMap({ stage: true, moving: this._moving })}
          style=${styleMap({
            "--cv-ratio": String(parseRatio(this._aspectRatio(this._config))),
          })}
          tabindex="0"
          role="group"
          aria-roledescription="camera"
          aria-label=${activeName}
          aria-keyshortcuts=${this._shortcuts(controller)}
          @keydown=${this._onKeyDown}
          @keyup=${this._onKeyUp}
          @dblclick=${this._onDoubleClick}
        >
          ${repeat(views, viewKey, (view, index) =>
            this._renderSlot(view, index, insetIndex)
          )}
          ${this._renderProblem(active)}
          ${
            this._moving && controller
              ? // The top right is the corner the pad and the zoom buttons
                // leave free, and the next view is hidden in Move
                html`<span class="name-chip hint top right"
                  >Drag the picture, or hold an arrow</span
                >`
              : this._config.show_name && active.entity
                ? this._renderChip(this._config, activeName, insetIndex)
                : nothing
          }
          ${this._renderSteerLine()}
          ${this._moving && controller ? this._renderPad(controller) : nothing}
          ${this._renderBar(controller)}
        </div>
        ${this._renderHelp()}
      </ha-card>
    `;
  }

  // The name, in the corner `name_position` gives it
  private _renderChip(
    config: CameraViewsCardConfig,
    text: string,
    insetIndex?: number
  ) {
    const position =
      config.name_position !== "auto"
        ? config.name_position
        : // The other top corner from the next view at the top right
          config.inset &&
            config.views.length > 1 &&
            config.inset_position === "top-right"
          ? "top-left"
          : "top-right";

    const [vertical, side] = position.split("-");

    const [insetVertical, insetSide] =
      insetIndex === undefined ? [] : config.inset_position.split("-");

    return html`<span
      class=${classMap({
        "name-chip": true,
        [vertical]: true,
        [side]: true,
        // Along the same edge as the next view, it stops short of it, or
        // sits beside it in the same corner
        narrow: insetVertical === vertical,
        "beside-inset": insetVertical === vertical && insetSide === side,
      })}
      >${text}</span
    >`;
  }

  private _renderSteerLine() {
    const line = this._steerLine;

    if (!line) {
      return nothing;
    }

    return html`<svg class="steer-line" aria-hidden="true">
      <line
        x1=${line.from.x}
        y1=${line.from.y}
        x2=${line.to.x}
        y2=${line.to.y}
      ></line>
      <circle cx=${line.from.x} cy=${line.from.y} r="6"></circle>
    </svg>`;
  }

  private _renderHelp() {
    const list = (items: readonly (readonly [string, string])[]) =>
      html`<dl>
        ${items.map(
          ([keys, what]) =>
            html`<dt><kbd>${keys}</kbd></dt>
              <dd>${what}</dd>`
        )}
      </dl>`;

    return html`<gw-popover heading="Keys and gestures" live>
      <gw-key-list input="keys">
        <h3>Keys</h3>
        ${list(KEYS)}
      </gw-key-list>
      <gw-key-list>
        <h3>Gestures</h3>
        ${list(GESTURES)}
      </gw-key-list>
    </gw-popover>`;
  }

  private _shortcuts(controller: PtzController | undefined) {
    const keys: string[] = ["+", "-", "0", "?"];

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

    const key = viewKey(view, index);
    const available = stateObj && stateObj.state !== "unavailable";
    const player = available ? this._player(index, view) : nothing;
    const loading = available && !this._ready.has(key);
    const loadingLabel = this.hass.localize?.("ui.common.loading") || "Loading";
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
      aria-label=${ifDefined(
        isInset
          ? // What's inside a button isn't read out, so its label says it
            `Show ${name}${loading ? ` (${loadingLabel})` : ""}`
          : undefined
      )}
      title=${ifDefined(isInset ? `Show ${name} (L)` : undefined)}
      @click=${isInset ? this._swap : nothing}
      @keydown=${isInset ? this._insetKeyDown : nothing}
    >
      ${
        available && !this._ready.get(key)?.arrived
          ? html`<div
              class="skeleton"
              role=${ifDefined(isMain && loading ? "progressbar" : undefined)}
              aria-label=${ifDefined(
                isMain && loading ? loadingLabel : undefined
              )}
            >
              ${
                // The frontend's own when it's there, so the wave also runs
                // on through the other skeletons on the dashboard
                customElements.get("ha-skeleton")
                  ? html`<ha-skeleton></ha-skeleton>`
                  : html`<camera-views-skeleton
                      ?dark=${this.hass.themes?.darkMode}
                    ></camera-views-skeleton>`
              }
            </div>`
          : nothing
      }
      <div
        class=${classMap({ picture: true, loading })}
        data-view=${ifDefined(available ? key : undefined)}
        aria-hidden=${ifDefined(loading ? "true" : undefined)}
      >
        ${player}
      </div>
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

  private _renderBar(controller: PtzController | undefined) {
    if (!this._config || !this.hass) {
      return nothing;
    }

    const hass = this.hass;
    const views = this._config.views;
    const percent = Math.round(this._zoomScale * 100);

    return html`<gw-control-bar class="controls" label="Camera controls">
      ${
        views.length > 1
          ? html`<div
              slot="start"
              class="views"
              role="group"
              aria-label="Views"
            >
              ${views.map((view, index) => {
                const name = viewName(hass, view, hass.states[view.entity]);

                return html`<gw-button
                  variant="neutral"
                  appearance="plain"
                  labels="hide"
                  toggle
                  .pressed=${index === this._active}
                  @click=${() => this._select(index)}
                >
                  ${this._viewIcon(view, name)}${name}
                </gw-button>`;
              })}
            </div>`
          : nothing
      }
      ${
        this._zoomScale > WHOLE_SLACK
          ? html`<gw-button
              slot="end"
              variant="neutral"
              appearance="plain"
              label=${`Zoomed to ${percent}%, show the whole picture`}
              aria-keyshortcuts="0"
              @click=${this._wholePicture}
            >
              ${percent}%
            </gw-button>`
          : nothing
      }
      ${
        this._moving && controller
          ? this._renderMoveActions(hass, controller)
          : nothing
      }
      ${
        controller
          ? html`<gw-button
              slot="end"
              variant="neutral"
              appearance="plain"
              toggle
              .pressed=${this._moving}
              icon=${mdiArrowAll}
              aria-keyshortcuts="M"
              @click=${this._toggleMove}
            >
              ${this._moving ? "Done" : "Move"}
            </gw-button>`
          : nothing
      }
      <gw-button
        slot="end"
        class="help-button"
        variant="neutral"
        appearance="plain"
        labels="hide"
        icon=${mdiKeyboardOutline}
        aria-keyshortcuts="?"
        data-overflow
        @click=${this._toggleHelp}
      >
        Keys and gestures
      </gw-button>
      ${
        this._canFullscreen()
          ? html`<gw-button
              slot="end"
              variant="neutral"
              appearance="plain"
              labels="hide"
              icon=${this._fullscreen ? mdiFullscreenExit : mdiFullscreen}
              aria-keyshortcuts="F"
              @click=${this._toggleFullscreen}
            >
              ${this._fullscreen ? "Exit full screen" : "Full screen"}
            </gw-button>`
          : nothing
      }
    </gw-control-bar>`;
  }

  // Home and the presets, in the bar while moving, each waiting on its call
  private _renderMoveActions(hass: HomeAssistant, controller: PtzController) {
    const presets = controller.presets(hass);
    // Without a current preset, such as on Reolink, which doesn't report it,
    // none shows as picked
    const current = controller.currentPreset(hass);

    return html`
      ${
        controller.canGoHome
          ? html`<gw-button
              slot="end"
              variant="neutral"
              appearance="plain"
              labels="hide"
              icon=${mdiHomeOutline}
              data-overflow
              @click=${(ev: Event & { currentTarget: GwButton }) => {
                ev.currentTarget.waitFor(controller.home(hass)).catch(logError);
              }}
            >
              Home position
            </gw-button>`
          : nothing
      }
      ${presets.map(
        (preset) =>
          html`<gw-button
            slot="end"
            variant="neutral"
            appearance="plain"
            ?toggle=${current !== undefined}
            .pressed=${preset === current}
            data-overflow
            @click=${(ev: Event & { currentTarget: GwButton }) => {
              ev.currentTarget
                .waitFor(controller.gotoPreset(hass, preset))
                .catch(logError);
            }}
          >
            ${preset}
          </gw-button>`
      )}
    `;
  }

  private _renderPad(controller: PtzController) {
    const button = (command: PtzCommand, path: string, area?: string) =>
      controller.commands.has(command)
        ? html`<gw-button
            class=${classMap({ pad: true, held: this._held === command })}
            style=${styleMap({ gridArea: area })}
            variant="neutral"
            appearance="plain"
            labels="hide"
            icon=${path}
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
            ${COMMAND_LABELS[command]}
          </gw-button>`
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
          ? html`<div class="lens" role="group" aria-label="Zoom">
              ${button("zoom_in", mdiMagnifyPlusOutline)}
              ${button("zoom_out", mdiMagnifyMinusOutline)}
            </div>`
          : nothing
      }
    `;
  }

  private _select(index: number) {
    if (index === this._active) {
      return;
    }

    this._steering?.halt();
    this._stopHeld();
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
    this._steering?.halt();
    this._stopHeld();
    this._moving = !this._moving;
  };

  private _toggleHelp = () => {
    this._help?.toggle(this._helpButton);
  };

  private _wholePicture = () => {
    this._zoom?.whole();
  };

  /**
   * Turns the camera the way a drag or the held arrows steer, one way at a
   * time, as the cameras the card drives move; ways it can't go are left out.
   */
  private _steer = (pan: number, tilt: number) => {
    const commands = this._controller()?.commands;

    if (!commands) {
      return;
    }

    const way = steerDirection(
      commands.has("left") || commands.has("right") ? pan : 0,
      commands.has("up") || commands.has("down") ? tilt : 0
    );

    if (way && commands.has(way)) {
      this._start(way);
    } else {
      this._stopHeld();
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

  // A double-click or double tap zooms in there, or back to the whole picture
  private _onDoubleClick = (ev: MouseEvent) => {
    const stage = this._stage;
    const zoom = this._zoom;

    if (
      this._moving ||
      !stage ||
      !zoom ||
      ev
        .composedPath()
        .some((target) => target instanceof Element && target.matches(CONTROLS))
    ) {
      return;
    }

    if (zoom.place().scale > WHOLE_SLACK) {
      zoom.whole();

      return;
    }

    const box = stage.getBoundingClientRect();

    zoom.to(2, {
      x: (ev.clientX - box.left) / box.width - 0.5,
      y: (ev.clientY - box.top) / box.height - 0.5,
    });
  };

  private _onKeyDown = (ev: KeyboardEvent) => {
    const key = shortcutKey(ev, { within: this._stage });

    if (key === undefined) {
      return;
    }

    // In Move, the arrows turn the camera while they're held
    if (this._moving && key.startsWith("Arrow")) {
      if (ev.repeat || this._steering?.key(key, true)) {
        ev.preventDefault();
      }

      return;
    }

    // + and − zoom the lens while held in Move, if it can, and the picture
    // otherwise, a step a press
    const zoomBy = ZOOM_KEYS.get(key);

    if (zoomBy !== undefined) {
      const lens = LENS_ZOOM[zoomBy];

      ev.preventDefault();

      if (this._moving && this._controller()?.commands.has(lens)) {
        if (!ev.repeat) {
          this._start(lens);
        }
      } else {
        this._zoom?.step(zoomBy);
      }

      return;
    }

    if (ev.repeat) {
      return;
    }

    if (key === "0") {
      this._wholePicture();
    } else if (key === "?") {
      this._toggleHelp();
    } else if (key === "l" && (this._config?.views.length ?? 0) > 1) {
      this._swap();
    } else if (key === "m" && this._controller()) {
      this._toggleMove();
    } else if (key === "f" && this._canFullscreen()) {
      this._toggleFullscreen();
    } else if (key === "Escape" && this._moving) {
      this._toggleMove();
    } else {
      return;
    }

    ev.preventDefault();
  };

  private _onKeyUp = (ev: KeyboardEvent) => {
    if (ev.key.startsWith("Arrow")) {
      this._steering?.key(ev.key, false);

      return;
    }

    const zoomBy = ZOOM_KEYS.get(ev.key);

    if (zoomBy !== undefined && this._held === LENS_ZOOM[zoomBy]) {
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
      Boolean(this._card) &&
      this.renderRoot instanceof ShadowRoot &&
      this.renderRoot.fullscreenElement === this._card;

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

  static override styles = [unsafeCSS(homeAssistantHost), cardStyles];
}

export const registerCard = () => {
  registerEditor();
  registerSkeleton();

  if (!customElements.get(CARD_TYPE)) {
    customElements.define(CARD_TYPE, CameraViewsCard);
  }
};
