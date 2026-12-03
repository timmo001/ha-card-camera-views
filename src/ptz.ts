import type {
  ActionConfig,
  CustomPtzConfig,
  HomeAssistant,
  PtzDirection,
  PtzZoom,
  ViewConfig,
} from "./types";

export type PtzCommand = PtzDirection | PtzZoom;

export const DIRECTIONS: readonly PtzDirection[] = ["up", "down", "left", "right"];

/**
 * What a camera can do, and how to do it. `move()` starts a movement that
 * runs until `stop()`, the way a held button works.
 */
export interface PtzController {
  readonly kind: string;
  readonly commands: ReadonlySet<PtzCommand>;
  readonly canGoHome: boolean;
  readonly presets: readonly string[];
  readonly currentPreset?: string;
  move(command: PtzCommand): void;
  stop(): void;
  home(): Promise<void>;
  gotoPreset(preset: string): Promise<void>;
}

type HassGetter = () => HomeAssistant;

/** Runs an action written as in `tap_action`. */
export async function runAction(
  hass: HomeAssistant,
  action?: ActionConfig
): Promise<void> {
  if (!action || action.action === "none") {
    return;
  }
  const name = action.perform_action ?? action.service;
  if (!name || !name.includes(".")) {
    throw new Error("A PTZ action needs `perform_action`, like `script.turn_left`");
  }
  const [domain, service] = name.split(".", 2);
  await hass.callService(
    domain,
    service,
    { ...(action.service_data ?? {}), ...(action.data ?? {}) },
    action.target
  );
}

const logError = (err: unknown) => {
  // A failed move must not break the card; the frontend shows no toast for
  // calls made outside its own helpers, so the console is where it goes.
  // eslint-disable-next-line no-console
  console.error("camera-views-card: PTZ action failed", err);
};

/**
 * Holds a movement for integrations whose action moves for a set time:
 * sends it again as soon as the last one ends, while the button is held.
 */
class TimedHold {
  private _held?: PtzCommand;

  private _run = 0;

  constructor(
    private readonly _send: (command: PtzCommand) => Promise<unknown>,
    private readonly _sendStop?: () => Promise<unknown>
  ) {}

  public start(command: PtzCommand) {
    this._held = command;
    const run = ++this._run;
    const loop = async () => {
      // A few rounds at most per second, even if an action returns at once
      while (this._held === command && this._run === run) {
        const started = Date.now();
        try {
          await this._send(command);
        } catch (err) {
          logError(err);
          this._held = undefined;
          return;
        }
        const elapsed = Date.now() - started;
        if (elapsed < 250) {
          await new Promise((resolve) => setTimeout(resolve, 250 - elapsed));
        }
      }
    };
    loop();
  }

  public stop() {
    if (this._held === undefined) {
      return;
    }
    this._held = undefined;
    this._sendStop?.().catch(logError);
  }
}

interface RegistryEntity {
  entity_id: string;
  translation_key?: string;
}

function deviceEntities(
  hass: HomeAssistant,
  entityId: string
): RegistryEntity[] {
  const deviceId = hass.entities?.[entityId]?.device_id;
  if (!deviceId || !hass.entities) {
    return [];
  }
  return Object.values(hass.entities).filter(
    (entry) => entry.device_id === deviceId && entry.entity_id in hass.states
  );
}

const REOLINK_BUTTONS: Record<string, PtzCommand | "stop" | "home"> = {
  ptz_up: "up",
  ptz_down: "down",
  ptz_left: "left",
  ptz_right: "right",
  ptz_zoom_in: "zoom_in",
  ptz_zoom_out: "zoom_out",
  ptz_stop: "stop",
  guard_go_to: "home",
};

/**
 * Reolink has a button entity for each direction, which starts the
 * movement, and one to stop it. They are on the camera's device.
 */
function reolinkController(
  getHass: HassGetter,
  entityId: string
): PtzController | undefined {
  const hass = getHass();
  const buttons = new Map<string, string>();
  let presetSelect: string | undefined;
  for (const entry of deviceEntities(hass, entityId)) {
    const key = entry.translation_key;
    if (!key) {
      continue;
    }
    if (entry.entity_id.startsWith("button.") && key in REOLINK_BUTTONS) {
      buttons.set(REOLINK_BUTTONS[key], entry.entity_id);
    } else if (entry.entity_id.startsWith("select.") && key === "ptz_preset") {
      presetSelect = entry.entity_id;
    }
  }
  const commands = new Set<PtzCommand>(
    ([...DIRECTIONS, "zoom_in", "zoom_out"] as PtzCommand[]).filter((c) =>
      buttons.has(c)
    )
  );
  // Without a stop button, a started movement could not be ended
  if (!buttons.has("stop") || commands.size === 0) {
    return undefined;
  }
  const press = (button: string) =>
    getHass().callService("button", "press", { entity_id: button });
  const selectState = () =>
    presetSelect ? getHass().states[presetSelect] : undefined;
  let moving = false;
  return {
    kind: "reolink",
    commands,
    canGoHome: buttons.has("home"),
    get presets() {
      return (selectState()?.attributes.options as string[] | undefined) ?? [];
    },
    get currentPreset() {
      const stateObj = selectState();
      return stateObj && !["unknown", "unavailable"].includes(stateObj.state)
        ? stateObj.state
        : undefined;
    },
    move(command) {
      moving = true;
      press(buttons.get(command)!).catch(logError);
    },
    stop() {
      if (!moving) {
        return;
      }
      moving = false;
      press(buttons.get("stop")!).catch(logError);
    },
    async home() {
      await press(buttons.get("home")!);
    },
    async gotoPreset(preset) {
      if (!presetSelect) {
        return;
      }
      await getHass().callService("select", "select_option", {
        entity_id: presetSelect,
        option: preset,
      });
    },
  };
}

const ONVIF_MOVES: Record<PtzCommand, Record<string, string>> = {
  up: { tilt: "UP" },
  down: { tilt: "DOWN" },
  left: { pan: "LEFT" },
  right: { pan: "RIGHT" },
  zoom_in: { zoom: "ZOOM_IN" },
  zoom_out: { zoom: "ZOOM_OUT" },
};

function onvifController(
  getHass: HassGetter,
  entityId: string
): PtzController {
  const call = (data: Record<string, unknown>) =>
    getHass().callService("onvif", "ptz", { entity_id: entityId, ...data });
  // Each action moves for a second and then stops by itself, on every
  // release of Home Assistant; it is sent again while the button is held.
  const hold = new TimedHold(
    (command) =>
      call({
        ...ONVIF_MOVES[command],
        move_mode: "ContinuousMove",
        speed: 0.5,
        continuous_duration: 1,
      }),
    () => call({ move_mode: "Stop" })
  );
  return {
    kind: "onvif",
    commands: new Set(Object.keys(ONVIF_MOVES) as PtzCommand[]),
    canGoHome: false,
    presets: [],
    move: (command) => hold.start(command),
    stop: () => hold.stop(),
    async home() {},
    async gotoPreset() {},
  };
}

function travelTimeController(
  kind: "amcrest" | "foscam",
  getHass: HassGetter,
  entityId: string
): PtzController {
  // Foscam names diagonals differently, and has no zoom in its action
  const commands: PtzCommand[] =
    kind === "amcrest"
      ? [...DIRECTIONS, "zoom_in", "zoom_out"]
      : [...DIRECTIONS];
  const service = kind === "amcrest" ? "ptz_control" : "ptz";
  const hold = new TimedHold((command) =>
    getHass().callService(kind, service, {
      entity_id: entityId,
      movement: command,
      travel_time: 0.5,
    })
  );
  return {
    kind,
    commands: new Set(commands),
    canGoHome: false,
    presets: [],
    move: (command) => hold.start(command),
    stop: () => hold.stop(),
    async home() {},
    async gotoPreset() {},
  };
}

function customController(
  getHass: HassGetter,
  config: CustomPtzConfig
): PtzController | undefined {
  const commands = new Set<PtzCommand>(
    ([...DIRECTIONS, "zoom_in", "zoom_out"] as PtzCommand[]).filter(
      (command) => config[command]
    )
  );
  if (commands.size === 0) {
    return undefined;
  }
  let moving = false;
  return {
    kind: "custom",
    commands,
    canGoHome: Boolean(config.home),
    presets: [],
    move(command) {
      moving = true;
      runAction(getHass(), config[command]).catch(logError);
    },
    stop() {
      if (!moving) {
        return;
      }
      moving = false;
      if (config.stop) {
        runAction(getHass(), config.stop).catch(logError);
      }
    },
    async home() {
      await runAction(getHass(), config.home);
    },
    async gotoPreset() {},
  };
}

/**
 * The PTZ controls of a view, or `undefined` when its camera doesn't move
 * or its controls are turned off.
 */
export function resolvePtz(
  getHass: HassGetter,
  view: ViewConfig
): PtzController | undefined {
  const mode = view.ptz ?? "auto";
  if (!view.entity || mode === "none") {
    return undefined;
  }
  if (typeof mode === "object") {
    return customController(getHass, mode);
  }
  switch (mode) {
    case "onvif":
      return onvifController(getHass, view.entity);
    case "amcrest":
    case "foscam":
      return travelTimeController(mode, getHass, view.entity);
    default: {
      const platform = getHass().entities?.[view.entity]?.platform;
      if (platform === "reolink") {
        return reolinkController(getHass, view.entity);
      }
      return undefined;
    }
  }
}
