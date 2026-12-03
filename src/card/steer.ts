/**
 * Steering a camera by dragging its picture, as Kestrel does. The cameras
 * the card drives move one way at a time, so a drag turns the camera
 * whichever way it's gone furthest, once it's past a small still zone.
 *
 * @module
 */
import type { PtzCommand } from "./ptz";

/** How far a drag goes before it moves the camera, as a share of the stage. */
const STILL_ZONE = 0.06;

/**
 * The way a drag steers, from how far it's gone across and down as a share
 * of the stage, or none while it's near where it started or the camera can't
 * go that way.
 */
export const steerCommand = (
  across: number,
  down: number,
  commands: ReadonlySet<PtzCommand>
): PtzCommand | undefined => {
  if (Math.max(Math.abs(across), Math.abs(down)) < STILL_ZONE) {
    return undefined;
  }

  const command: PtzCommand =
    Math.abs(across) >= Math.abs(down)
      ? across < 0
        ? "left"
        : "right"
      : down < 0
        ? "up"
        : "down";

  return commands.has(command) ? command : undefined;
};
