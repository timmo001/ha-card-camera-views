/**
 * Whether a view has something to show yet: a picture, or the player's own
 * error. The dashboard's players tell the page when a live stream starts, but
 * not when a snapshot or the still before a stream loads, when one fails, or
 * when a dropped stream reconnects behind a spinner. So this watches what the
 * player has drawn. It only reads: nothing inside the player is changed.
 *
 * @module
 */

/** The player's own word on what went wrong, which is never covered. */
const PROBLEMS =
  "ha-alert, ha-camera-placeholder, #brokenImage, .unavailable, hui-warning, hui-error-card";

/** What the player shows while it loads or reconnects, across releases. */
const BUSY =
  "ha-spinner, ha-circular-progress, .progress-container, [role='progressbar']";

/** How long a player that shows nothing at all is waited for. */
export const GIVE_UP_AFTER = 30_000;

// A player that isn't the one on show is kept with `display: none`
const isShown = (element: Element) => element.checkVisibility?.() ?? true;

export interface PictureWatch {
  stop(): void;
}

/**
 * Watch the player in `host`, and call `onChange` with whether it has
 * something to show, each time that changes. It starts as not having it.
 */
export const watchPicture = (
  host: Element,
  onChange: (ready: boolean) => void
): PictureWatch => {
  const watched = new Set<Element | ShadowRoot>();
  const awaited = new Set<string>();
  const posters = new Map<string, boolean>();
  let ready = false;
  let pictured = false;
  let gaveUp = false;
  let stopped = false;

  // The still a player shows before its stream has no event of its own
  const posterLoaded = (url: string) => {
    if (!posters.has(url)) {
      posters.set(url, false);

      const image = new Image();

      image.addEventListener("load", () => {
        posters.set(url, true);
        check();
      });
      image.src = url;
    }

    return posters.get(url) === true;
  };

  const hasPicture = (element: Element) =>
    (element instanceof HTMLImageElement && element.naturalWidth > 0) ||
    (element instanceof HTMLVideoElement &&
      (element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA ||
        (element.poster !== "" && posterLoaded(element.poster))));

  // Every element in the player, through its open shadow roots
  const collect = (root: Element | ShadowRoot): Element[] => {
    if (!watched.has(root)) {
      watched.add(root);
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "poster"],
      });
      // These don't leave the shadow root they happen in
      root.addEventListener("load", check, true);
      root.addEventListener("loadeddata", check, true);
    }

    return [...root.querySelectorAll("*")].flatMap((element) => {
      if (element.shadowRoot) {
        return [element, ...collect(element.shadowRoot)];
      }

      // The frontend loads its players when they're first needed
      const name = element.localName;

      if (
        name.includes("-") &&
        !awaited.has(name) &&
        !customElements.get(name)
      ) {
        awaited.add(name);
        void customElements.whenDefined(name).then(check);
      }

      return [element];
    });
  };

  const check = () => {
    if (stopped) {
      return;
    }

    const elements = collect(host);

    const shows = (selector: string) =>
      elements.some((element) => element.matches(selector) && isShown(element));

    // Once there's been a picture, only the player's spinner takes it away
    pictured ||= elements.some(
      (element) => isShown(element) && hasPicture(element)
    );

    const next = shows(PROBLEMS) || (!shows(BUSY) && (pictured || gaveUp));

    if (next !== ready) {
      ready = next;
      onChange(ready);
    }
  };

  const observer = new MutationObserver(check);

  const timer = window.setTimeout(() => {
    gaveUp = true;
    check();
  }, GIVE_UP_AFTER);

  check();

  return {
    stop: () => {
      stopped = true;
      window.clearTimeout(timer);
      observer.disconnect();

      for (const root of watched) {
        root.removeEventListener("load", check, true);
        root.removeEventListener("loadeddata", check, true);
      }
    },
  };
};
