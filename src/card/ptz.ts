/**
 * Pan, tilt and zoom: what a view's camera can do, and how, for Reolink,
 * ONVIF, Amcrest, Foscam or actions written out in the card's configuration.
 *
 * @module
 */
import type {
  ActionConfig,
  HomeAssistant,
  ServiceCallResponse,
} from "../ha/types";
import type { CustomPtzConfig, ViewConfig } from "./config";

export type PtzCommand =
  "up" | "down" | "left" | "right" | "zoom_in" | "zoom_out";

const DIRECTIONS = ["up", "down", "left", "right"] as const;

const COMMANDS: readonly PtzCommand[] = [...DIRECTIONS, "zoom_in", "zoom_out"];

/**
 * What a camera can do, and how to do it. `move()` starts a movement that
 * runs until `stop()`, the way a held button works.
 */
export interface PtzController {
  readonly kind: "reolink" | "onvif" | "amcrest" | "foscam" | "custom";
  readonly commands: ReadonlySet<PtzCommand>;
  readonly canGoHome: boolean;
  presets(hass: HomeAssistant): readonly string[];
  currentPreset(hass: HomeAssistant): string | undefined;
  move(hass: HomeAssistant, command: PtzCommand): void;
  stop(hass: HomeAssistant): void;
  home(hass: HomeAssistant): Promise<void>;
  gotoPreset(hass: HomeAssistant, preset: string): Promise<void>;
}

// A failed move mustn't break the card. The frontend shows no toast for calls
// made outside its own helpers, so the console is where it goes.
const logError = (error: Error) => {
  console.error("camera-views-card: PTZ action failed", error);
};

/** Runs an action written as in `tap_action`. */
const runAction = async (
  hass: HomeAssistant,
  action?: ActionConfig
): Promise<void> => {
  if (!action || action.action === "none") {
    return;
  }

  const name = action.perform_action ?? action.service;

  if (!name?.includes(".")) {
    throw new Error(
      "A PTZ action needs `perform_action`, like `script.turn_left`"
    );
  }

  const [domain, service] = name.split(".", 2);

  await hass.callService(
    domain,
    service,
    { ...action.service_data, ...action.data },
    action.target
  );
};

/**
 * Holds a movement for integrations whose action moves for a set time:
 * sends it again as soon as the last one ends, while the button is held.
 */
class TimedHold {
  private _held?: PtzCommand;

  private _run = 0;

  public constructor(
    private readonly _send: (
      hass: HomeAssistant,
      command: PtzCommand
    ) => Promise<ServiceCallResponse>,
    private readonly _sendStop?: (
      hass: HomeAssistant
    ) => Promise<ServiceCallResponse>
  ) {}

  public start(hass: HomeAssistant, command: PtzCommand) {
    this._held = command;
    const run = ++this._run;

    const loop = async () => {
      // A few rounds a second at most, even if an action returns at once
      while (this._held === command && this._run === run) {
        const started = Date.now();

        const sent = await this._send(hass, command).then(
          () => true,
          (error: Error) => {
            logError(error);

            return false;
          }
        );

        if (!sent) {
          this._held = undefined;

          return;
        }

        const elapsed = Date.now() - started;

        if (elapsed < 250) {
          await new Promise((resolve) => setTimeout(resolve, 250 - elapsed));
        }
      }
    };

    void loop();
  }

  public stop(hass: HomeAssistant) {
    if (this._held === undefined) {
      return;
    }

    this._held = undefined;
    this._sendStop?.(hass).catch(logError);
  }
}

const deviceEntities = (hass: HomeAssistant, entityId: string) => {
  const deviceId = hass.entities[entityId]?.device_id;

  if (!deviceId) {
    return [];
  }

  return Object.values(hass.entities).filter(
    (entry) => entry.device_id === deviceId && entry.entity_id in hass.states
  );
};

const REOLINK_MOVE_BUTTONS = new Map<string, PtzCommand>([
  ["ptz_up", "up"],
  ["ptz_down", "down"],
  ["ptz_left", "left"],
  ["ptz_right", "right"],
  ["ptz_zoom_in", "zoom_in"],
  ["ptz_zoom_out", "zoom_out"],
]);

/**
 * Reolink has a button entity for each direction, which starts the
 * movement, and one to stop it. They're on the camera's device.
 */
const reolinkController = (
  hass: HomeAssistant,
  entityId: string
): PtzController | undefined => {
  const moveButtons = new Map<PtzCommand, string>();
  let stopButton: string | undefined;
  let homeButton: string | undefined;
  let presetSelect: string | undefined;

  for (const entry of deviceEntities(hass, entityId)) {
    const key = entry.translation_key ?? "";
    const command = REOLINK_MOVE_BUTTONS.get(key);

    if (entry.entity_id.startsWith("button.")) {
      if (command) {
        moveButtons.set(command, entry.entity_id);
      } else if (key === "ptz_stop") {
        stopButton = entry.entity_id;
      } else if (key === "guard_go_to") {
        homeButton = entry.entity_id;
      }
    } else if (entry.entity_id.startsWith("select.") && key === "ptz_preset") {
      presetSelect = entry.entity_id;
    }
  }

  // Without a stop button, a started movement couldn't be ended
  if (!stopButton || moveButtons.size === 0) {
    return undefined;
  }

  const stop = stopButton;

  const press = (current: HomeAssistant, button: string) =>
    current.callService("button", "press", { entity_id: button });

  const selectState = (current: HomeAssistant) =>
    presetSelect ? current.states[presetSelect] : undefined;

  let moving = false;

  return {
    kind: "reolink",
    commands: new Set(moveButtons.keys()),
    canGoHome: homeButton !== undefined,
    presets(current) {
      const options: string[] | undefined =
        selectState(current)?.attributes.options;

      return options ?? [];
    },
    currentPreset(current) {
      const stateObj = selectState(current);

      return stateObj && !["unknown", "unavailable"].includes(stateObj.state)
        ? stateObj.state
        : undefined;
    },
    move(current, command) {
      const button = moveButtons.get(command);

      if (button) {
        moving = true;
        press(current, button).catch(logError);
      }
    },
    stop(current) {
      if (!moving) {
        return;
      }

      moving = false;
      press(current, stop).catch(logError);
    },
    async home(current) {
      if (homeButton) {
        await press(current, homeButton);
      }
    },
    async gotoPreset(current, preset) {
      if (presetSelect) {
        await current.callService("select", "select_option", {
          entity_id: presetSelect,
          option: preset,
        });
      }
    },
  };
};

const ONVIF_MOVES = {
  up: { tilt: "UP" },
  down: { tilt: "DOWN" },
  left: { pan: "LEFT" },
  right: { pan: "RIGHT" },
  zoom_in: { zoom: "ZOOM_IN" },
  zoom_out: { zoom: "ZOOM_OUT" },
} satisfies Record<PtzCommand, Record<string, string>>;

const noPresets = {
  canGoHome: false,
  presets: () => [],
  currentPreset: () => undefined,
  home: async () => {},
  gotoPreset: async () => {},
};

const onvifController = (entityId: string): PtzController => {
  const call = (hass: HomeAssistant, data: Record<string, string | number>) =>
    hass.callService("onvif", "ptz", { entity_id: entityId, ...data });

  // Each action moves for a second and then stops by itself, on every
  // release of Home Assistant, so it's sent again while the button is held
  const hold = new TimedHold(
    (hass, command) =>
      call(hass, {
        ...ONVIF_MOVES[command],
        move_mode: "ContinuousMove",
        speed: 0.5,
        continuous_duration: 1,
      }),
    (hass) => call(hass, { move_mode: "Stop" })
  );

  return {
    ...noPresets,
    kind: "onvif",
    commands: new Set(COMMANDS),
    move: (hass, command) => hold.start(hass, command),
    stop: (hass) => hold.stop(hass),
  };
};

const travelTimeController = (
  kind: "amcrest" | "foscam",
  entityId: string
): PtzController => {
  // Foscam's action has no zoom
  const commands = kind === "amcrest" ? COMMANDS : DIRECTIONS;
  const service = kind === "amcrest" ? "ptz_control" : "ptz";

  const hold = new TimedHold((hass, command) =>
    hass.callService(kind, service, {
      entity_id: entityId,
      movement: command,
      travel_time: 0.5,
    })
  );

  return {
    ...noPresets,
    kind,
    commands: new Set(commands),
    move: (hass, command) => hold.start(hass, command),
    stop: (hass) => hold.stop(hass),
  };
};

const customController = (
  config: CustomPtzConfig
): PtzController | undefined => {
  const commands = new Set(COMMANDS.filter((command) => config[command]));

  if (commands.size === 0) {
    return undefined;
  }

  let moving = false;

  return {
    ...noPresets,
    kind: "custom",
    commands,
    canGoHome: config.home !== undefined,
    move(hass, command) {
      moving = true;
      runAction(hass, config[command]).catch(logError);
    },
    stop(hass) {
      if (!moving) {
        return;
      }

      moving = false;
      runAction(hass, config.stop).catch(logError);
    },
    home: (hass) => runAction(hass, config.home),
  };
};

/**
 * The PTZ controls of a view, or `undefined` when its camera doesn't move
 * or its controls are turned off.
 */
export const resolvePtz = (
  hass: HomeAssistant,
  view: ViewConfig
): PtzController | undefined => {
  if (!view.entity) {
    return undefined;
  }

  switch (view.ptz) {
    case "none":
      return undefined;
    case "onvif":
      return onvifController(view.entity);
    case "amcrest":
    case "foscam":
      return travelTimeController(view.ptz, view.entity);
    case undefined:
    case "auto":
      return hass.entities[view.entity]?.platform === "reolink"
        ? reolinkController(hass, view.entity)
        : undefined;
    default:
      return customController(view.ptz);
  }
};
