// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GIVE_UP_AFTER,
  watchPicture,
  type PictureWatch,
} from "./picture-state";

// A player as the dashboard's are: what it shows is in a shadow root, where
// an image's load event stays
const makePlayer = () => {
  const host = document.createElement("div");
  const player = document.createElement("div");
  const root = player.attachShadow({ mode: "open" });

  host.append(player);
  document.body.append(host);

  return { host, root };
};

const loadPicture = (root: ShadowRoot) => {
  const image = document.createElement("img");

  Object.defineProperty(image, "naturalWidth", { value: 640 });
  root.append(image);
  image.dispatchEvent(new Event("load"));
};

let watch: PictureWatch | undefined;

const start = (host: Element) => {
  const states: boolean[] = [];

  watch = watchPicture(host, (ready) => states.push(ready));

  return states;
};

describe("watchPicture", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    watch?.stop();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("is ready once a picture inside the player loads", () => {
    const { host, root } = makePlayer();
    const states = start(host);

    expect(states).toEqual([]);
    loadPicture(root);
    expect(states).toEqual([true]);
  });

  it("never covers the player's own error", async () => {
    const { host, root } = makePlayer();
    const states = start(host);

    root.append(document.createElement("ha-alert"));
    await vi.advanceTimersByTimeAsync(0);
    expect(states).toEqual([true]);
  });

  it("covers the spinner of a stream that reconnects", async () => {
    const { host, root } = makePlayer();
    const states = start(host);
    const spinner = document.createElement("ha-spinner");

    loadPicture(root);
    root.append(spinner);
    await vi.advanceTimersByTimeAsync(0);
    expect(states).toEqual([true, false]);

    spinner.remove();
    await vi.advanceTimersByTimeAsync(0);
    expect(states).toEqual([true, false, true]);
  });

  it("gives up on a player that never shows anything", () => {
    const { host } = makePlayer();
    const states = start(host);

    vi.advanceTimersByTime(GIVE_UP_AFTER);
    expect(states).toEqual([true]);
  });
});
