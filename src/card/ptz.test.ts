import { describe, expect, it } from "vitest";
import { mockHass, type Call } from "../test-fixtures";
import type { ViewConfig } from "./config";
import { resolvePtz } from "./ptz";

const wait = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const setup = (view: ViewConfig) => {
  const calls: Call[] = [];
  const hass = mockHass(calls);
  const ptz = resolvePtz(hass, view);

  if (!ptz) {
    throw new Error(`No PTZ controls for ${view.entity}`);
  }

  return { calls, hass, ptz };
};

describe("resolvePtz", () => {
  it("finds the Reolink buttons on the camera's device", async () => {
    const { calls, hass, ptz } = setup({
      entity: "camera.driveway_telephoto_fluent",
    });

    expect(ptz.kind).toBe("reolink");
    expect([...ptz.commands].sort()).toEqual([
      "down",
      "left",
      "right",
      "up",
      "zoom_in",
    ]);
    expect(ptz.presets(hass)).toEqual(["Gate", "Street"]);
    expect(ptz.currentPreset(hass)).toBe("Gate");

    ptz.move(hass, "left");
    ptz.stop(hass);
    // A second release sends nothing
    ptz.stop(hass);
    await ptz.gotoPreset(hass, "Street");

    expect(calls).toEqual([
      {
        domain: "button",
        service: "press",
        data: { entity_id: "button.driveway_ptz_left" },
      },
      {
        domain: "button",
        service: "press",
        data: { entity_id: "button.driveway_ptz_stop" },
      },
      {
        domain: "select",
        service: "select_option",
        data: { entity_id: "select.driveway_ptz_preset", option: "Street" },
      },
    ]);
  });

  it("shows nothing for cameras it can't tell move, unless asked", () => {
    const hass = mockHass();

    expect(resolvePtz(hass, { entity: "camera.garden" })).toBeUndefined();
    expect(
      resolvePtz(hass, { entity: "camera.driveway_fluent", ptz: "none" })
    ).toBeUndefined();
    expect(
      resolvePtz(hass, { entity: "camera.garden", ptz: "onvif" })?.kind
    ).toBe("onvif");
  });

  it("repeats an ONVIF move while held, then stops", async () => {
    const { calls, hass, ptz } = setup({
      entity: "camera.garden",
      ptz: "onvif",
    });

    ptz.move(hass, "up");
    await wait(600);
    ptz.stop(hass);
    await wait(300);

    const moves = calls.filter(
      (call) => call.data?.move_mode === "ContinuousMove"
    );

    expect(moves.length).toBeGreaterThanOrEqual(2);
    expect(moves[0].data).toMatchObject({
      entity_id: "camera.garden",
      tilt: "UP",
    });
    expect(calls[calls.length - 1]?.data).toMatchObject({ move_mode: "Stop" });
  });

  it("runs custom actions, with stop on release", () => {
    const { calls, hass, ptz } = setup({
      entity: "camera.garden",
      ptz: {
        left: {
          action: "perform-action",
          perform_action: "script.pan",
          data: { dir: "left" },
        },
        stop: { action: "perform-action", perform_action: "script.stop" },
      },
    });

    expect([...ptz.commands]).toEqual(["left"]);

    ptz.move(hass, "left");
    ptz.stop(hass);

    expect(calls.map((call) => `${call.domain}.${call.service}`)).toEqual([
      "script.pan",
      "script.stop",
    ]);
    expect(calls[0].data).toEqual({ dir: "left" });
  });
});
