// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import type {
  HomeAssistant,
  LovelaceCardConfig,
  PictureEntityCardConfig,
} from "../ha/types";
import { mockHass } from "../test-fixtures";
import { CameraViewsCard, registerCard } from "./camera-views-card";

// What browsers have and happy-dom doesn't, for Groundwork's control bar:
// the states it keeps in its ElementInternals, and the fonts it waits for
if (!("attachInternals" in HTMLElement.prototype)) {
  Object.defineProperty(HTMLElement.prototype, "attachInternals", {
    value: () => ({ states: new Set<string>() }),
  });
}

if (!("fonts" in document) || document.fonts === undefined) {
  Object.defineProperty(document, "fonts", {
    value: { ready: Promise.resolve() },
  });
}

// Stands in for the picture card, counting how often it leaves the page,
// which is when a real one stops its stream
class FakePlayer extends HTMLElement {
  public hass?: HomeAssistant;

  public disconnects = 0;

  public config?: PictureEntityCardConfig;

  public setConfig(config: PictureEntityCardConfig) {
    this.config = config;
  }

  public disconnectedCallback() {
    this.disconnects++;
  }
}

customElements.define("fake-player", FakePlayer);

window.loadCardHelpers = () =>
  Promise.resolve({
    createCardElement: (config: PictureEntityCardConfig) => {
      const player = new FakePlayer();

      player.setConfig(config);

      return player;
    },
  });

registerCard();

const renderCard = async () => {
  const card = new CameraViewsCard();

  const config: LovelaceCardConfig & { views: string[] } = {
    type: "custom:camera-views-card",
    views: ["camera.driveway_fluent", "camera.driveway_telephoto_fluent"],
  };

  card.hass = mockHass();
  card.setConfig(config);
  document.body.append(card);
  await card.updateComplete;
  // The players are made once the card helpers load
  await window.loadCardHelpers?.();
  await card.updateComplete;

  return card;
};

const players = (card: CameraViewsCard) => [
  ...(card.shadowRoot?.querySelectorAll("fake-player") ?? []),
];

describe("CameraViewsCard", () => {
  it("keeps both players in place when the views swap", async () => {
    const card = await renderCard();
    const before = players(card);
    const parents = before.map((player) => player.parentElement);

    expect(before).toHaveLength(2);

    const inset = card.shadowRoot?.querySelector(".slot.inset");

    expect(inset).toBeInstanceOf(HTMLElement);

    if (inset instanceof HTMLElement) {
      inset.click();
    }

    await card.updateComplete;

    const after = players(card);

    expect(after).toEqual(before);
    expect(after.map((player) => player.parentElement)).toEqual(parents);
    expect(
      before.map((player) =>
        player instanceof FakePlayer ? player.disconnects : -1
      )
    ).toEqual([0, 0]);
    // The telephoto lens is now the main view, the wide one the inset
    expect(parents[1]?.closest(".slot")?.classList.contains("main")).toBe(true);
    expect(parents[0]?.closest(".slot")?.classList.contains("inset")).toBe(
      true
    );
  });

  it("gives the same players the screen's shape in full screen", async () => {
    const card = await renderCard();
    const before = players(card);
    const haCard = card.shadowRoot?.querySelector("ha-card");

    const ratios = () =>
      players(card).map((player) =>
        player instanceof FakePlayer ? player.config?.aspect_ratio : undefined
      );

    expect(ratios()).toEqual(["16:9", "16:9"]);

    // A browser tells the page the card's host is full screen, and only the
    // card's own shadow root that it's the ha-card inside
    const root = card.shadowRoot;

    if (!root) {
      throw new Error("The card has no shadow root");
    }

    const fullscreen = (inside: Element | null) => {
      Object.defineProperty(document, "fullscreenElement", {
        configurable: true,
        get: () => (inside ? card : null),
      });
      Object.defineProperty(root, "fullscreenElement", {
        configurable: true,
        get: () => inside,
      });
      document.dispatchEvent(new Event("fullscreenchange"));
    };

    fullscreen(haCard ?? null);
    await card.updateComplete;

    const screen = `${window.innerWidth}:${window.innerHeight}`;

    expect(players(card)).toEqual(before);
    expect(ratios()).toEqual([screen, screen]);

    fullscreen(null);
    await card.updateComplete;

    expect(ratios()).toEqual(["16:9", "16:9"]);
  });
});
