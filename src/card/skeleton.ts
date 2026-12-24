/**
 * The frontend's skeleton, `ha-skeleton`, for dashboards that don't have it.
 * The frontend only loads its own with the screens that use it, so a
 * dashboard often doesn't, and older releases have neither the element nor
 * its colors. This draws the same thing: the same colors, sheen, slant and
 * speed, with one wave across all of the skeletons on show.
 *
 * It follows `src/components/skeleton/ha-skeleton.ts` in the frontend.
 *
 * @module
 */
import { css, html, LitElement } from "lit";
import { property, query } from "lit/decorators.js";

export const SKELETON_TYPE = "camera-views-skeleton";

const SLANT_DEG = 20;

const SLANT = Math.tan((SLANT_DEG * Math.PI) / 180);

const waving = new Set<CameraViewsSkeleton>();

let frame: number | undefined;

const isRtl = (element: Element) => {
  try {
    return element.matches(":dir(rtl)");
  } catch {
    // Browsers without :dir() don't mirror the wave in the styles either
    return false;
  }
};

// Lay one track over the box around all the skeletons, and give each its own
// slice of the wave that runs along it
const placeWaves = () => {
  frame ??= requestAnimationFrame(() => {
    frame = undefined;

    // Read every skeleton before writing any, so layout runs once
    const boxes = [...waving].flatMap((skeleton) => {
      const rect = skeleton.getBoundingClientRect();

      return rect.width > 0 ? [{ skeleton, rect, rtl: isRtl(skeleton) }] : [];
    });

    const left = Math.min(...boxes.map(({ rect }) => rect.left));
    const right = Math.max(...boxes.map(({ rect }) => rect.right));
    const top = Math.min(...boxes.map(({ rect }) => rect.top));
    const bottom = Math.max(...boxes.map(({ rect }) => rect.bottom));
    const length = right - left + (bottom - top) * SLANT;

    for (const { skeleton, rect, rtl } of boxes) {
      const start = rtl ? rect.right - right : left - rect.left;

      // Lower down, the slanted wave arrives later
      skeleton.placeWave(start - (rect.top - top) * SLANT, length);
    }
  });
};

export class CameraViewsSkeleton extends LitElement {
  /** Dark mode, for releases without the frontend's color tokens. */
  @property({ type: Boolean, reflect: true }) public dark = false;

  @query(".wave") private _wave?: HTMLElement;

  private _resizeObserver?: ResizeObserver;

  public override connectedCallback(): void {
    super.connectedCallback();
    this._resizeObserver ??= new ResizeObserver(placeWaves);
    this._resizeObserver.observe(this);
    waving.add(this);
    placeWaves();
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._resizeObserver?.disconnect();
    waving.delete(this);
    placeWaves();
  }

  /** Put this skeleton's slice of the wave in its place on the track. */
  public placeWave(start: number, length: number): void {
    const wave = this._wave;

    if (!wave) {
      return;
    }

    wave.style.left = `${start}px`;
    wave.style.setProperty("--track-width", `${length}px`);

    // All waves count from the same moment, so they stay in step
    for (const animation of wave.getAnimations()) {
      if (animation.startTime !== 0) {
        animation.startTime = 0;
      }
    }
  }

  protected override render() {
    return html`<div class="indicator">
      <div class="wave" @animationiteration=${placeWaves}></div>
    </div>`;
  }

  public static override styles = css`
    :host {
      --color: var(
        --ha-skeleton-color,
        var(--ha-color-fill-neutral-normal-resting, #e6e6e6)
      );
      --sheen-color: var(
        --ha-skeleton-sheen-color,
        var(--ha-color-fill-neutral-normal-hover, #ccc)
      );
      display: block;
      width: 100%;
      height: 100%;
    }

    :host([dark]) {
      --color: var(
        --ha-skeleton-color,
        var(--ha-color-fill-neutral-normal-resting, #202020)
      );
      --sheen-color: var(
        --ha-skeleton-sheen-color,
        var(--ha-color-fill-neutral-normal-hover, #363636)
      );
    }

    .indicator {
      position: relative;
      height: 100%;
      overflow: hidden;
      background: var(--color);
      border-radius: var(
        --ha-skeleton-border-radius,
        var(--ha-border-radius-sm, 4px)
      );
    }

    /* Right to left, the wave is mirrored, so it starts at the top right */
    :host(:dir(rtl)) .indicator {
      transform: scaleX(-1);
    }

    .wave {
      position: absolute;
      top: 0;
      bottom: 0;
      left: 0;
      width: 400px;
      background: linear-gradient(
        90deg,
        transparent,
        var(--sheen-color),
        transparent
      );
      transform-origin: top left;
      transform: translateX(-100%) skewX(-20deg);
      animation: sheen var(--ha-skeleton-duration, 3s) linear infinite;
    }

    @keyframes sheen {
      from {
        transform: translateX(-100%) skewX(-20deg);
      }
      to {
        transform: translateX(var(--track-width, 100vw)) skewX(-20deg);
      }
    }

    @media (forced-colors: active) {
      :host,
      :host([dark]) {
        --color: GrayText;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .wave {
        display: none;
      }
    }
  `;
}

export const registerSkeleton = (): void => {
  if (!customElements.get(SKELETON_TYPE)) {
    customElements.define(SKELETON_TYPE, CameraViewsSkeleton);
  }
};

declare global {
  interface HTMLElementTagNameMap {
    "camera-views-skeleton": CameraViewsSkeleton;
  }
}
