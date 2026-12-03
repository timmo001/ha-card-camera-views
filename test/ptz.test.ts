import { afterEach, describe, expect, it, vi } from "vitest";
import { resolvePtz } from "../src/ptz";
import { mockHass, type Call } from "./fixtures";

afterEach(() => {
  vi.useRealTimers();
});

describe("resolvePtz", () => {
  it("finds the Reolink buttons on the camera's device", async () => {
    const calls: Call[] = [];
    const hass = mockHass(calls);
    const ptz = resolvePtz(() => hass, { entity: "camera.driveway_telephoto_fluent" })!;
    expect(ptz.kind).toBe("reolink");
    expect([...ptz.commands].sort()).toEqual(["down", "left", "right", "up", "zoom_in"]);
    expect(ptz.presets).toEqual(["Gate", "Street"]);
    expect(ptz.currentPreset).toBe("Gate");

    ptz.move("left");
    ptz.stop();
    ptz.stop(); // a second release sends nothing
    await ptz.gotoPreset("Street");
    expect(calls).toEqual([
      { domain: "button", service: "press", data: { entity_id: "button.driveway_ptz_left" } },
      { domain: "button", service: "press", data: { entity_id: "button.driveway_ptz_stop" } },
      {
        domain: "select",
        service: "select_option",
        data: { entity_id: "select.driveway_ptz_preset", option: "Street" },
      },
    ]);
  });

  it("shows nothing for cameras it can't tell move, unless asked", () => {
    const hass = mockHass();
    expect(resolvePtz(() => hass, { entity: "camera.garden" })).toBeUndefined();
    expect(resolvePtz(() => hass, { entity: "camera.driveway_fluent", ptz: "none" })).toBeUndefined();
    expect(resolvePtz(() => hass, { entity: "camera.garden", ptz: "onvif" })?.kind).toBe("onvif");
  });

  it("repeats an ONVIF move while held, then stops", async () => {
    const calls: Call[] = [];
    const hass = mockHass(calls);
    const ptz = resolvePtz(() => hass, { entity: "camera.garden", ptz: "onvif" })!;
    ptz.move("up");
    await new Promise((resolve) => setTimeout(resolve, 600));
    ptz.stop();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const moves = calls.filter((c) => c.data?.move_mode === "ContinuousMove");
    expect(moves.length).toBeGreaterThanOrEqual(2);
    expect(moves[0].data).toMatchObject({ entity_id: "camera.garden", tilt: "UP" });
    expect(calls[calls.length - 1]?.data).toMatchObject({ move_mode: "Stop" });
  });

  it("runs custom actions, with stop on release", () => {
    const calls: Call[] = [];
    const hass = mockHass(calls);
    const ptz = resolvePtz(() => hass, {
      entity: "camera.garden",
      ptz: {
        left: { action: "perform-action", perform_action: "script.pan", data: { dir: "left" } },
        stop: { action: "perform-action", perform_action: "script.stop" },
      },
    })!;
    expect([...ptz.commands]).toEqual(["left"]);
    ptz.move("left");
    ptz.stop();
    expect(calls.map((c) => `${c.domain}.${c.service}`)).toEqual(["script.pan", "script.stop"]);
    expect(calls[0].data).toEqual({ dir: "left" });
  });
});
