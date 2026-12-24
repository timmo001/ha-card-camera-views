/**
 * The styles of the camera views card. The controls are Groundwork's, on
 * the dashboard's theme; over the picture they're translucent black with
 * white text and icons, set through Groundwork's own variables.
 *
 * @module
 */
import { css } from "lit";

export const cardStyles = css`
  :host {
    display: block;
    --cv-glass: rgb(0 0 0 / 45%);
    --cv-on-glass: #fff;
    --cv-pad: clamp(30px, 10cqw, 48px);
    --cv-gap: 8px;
    --cv-inset-width: clamp(96px, 28%, 256px);
    --cv-motion: 200ms ease-out;
  }

  ha-card {
    overflow: hidden;
    height: 100%;
    background: #000;
  }

  .stage {
    position: relative;
    aspect-ratio: var(--cv-ratio);
    background: #000;
    overflow: hidden;
    outline: none;
    container-type: inline-size;
    -webkit-tap-highlight-color: transparent;
    /* A finger scrolls the page over the picture, unless a drag steers or
       moves the zoomed picture */
    touch-action: pan-y;

    /* Everything over the picture, Groundwork's controls, its handle and the
       pad, is dark glass with white text, whatever the theme */
    --gw-overlay-controls-background: var(--cv-glass);
    --gw-overlay-controls-fill: rgb(255 255 255 / 12%);
    --gw-color-text-strong: var(--cv-on-glass);
    --gw-color-text-primary: var(--cv-on-glass);
    --gw-color-text-secondary: rgb(255 255 255 / 80%);
    --gw-color-fill-neutral-resting: transparent;
    --gw-color-fill-neutral-hovered: rgb(255 255 255 / 16%);
    --gw-color-fill-neutral-pressed: rgb(255 255 255 / 28%);
    --gw-color-fill-neutral-selected: rgb(255 255 255 / 22%);
  }

  .stage:focus-visible {
    box-shadow: inset 0 0 0 2px var(--primary-color);
  }

  .stage.moving,
  .stage[data-zoomed] {
    touch-action: none;
  }

  .stage[data-movable] {
    cursor: grab;
  }

  .stage.moving {
    cursor: crosshair;
  }

  .slot {
    --ha-card-border-radius: 0;
    --ha-card-border-width: 0;
    --ha-card-box-shadow: none;
    background: #000;
  }

  .slot > :not(.inset-name) {
    display: block;
    width: 100%;
    height: 100%;
  }

  .slot.main {
    position: absolute;
    inset: 0;
  }

  .picture > * {
    display: block;
    width: 100%;
    height: 100%;
  }

  /* The picture fades in over its skeleton, and any black around it comes
     with it. Positioned, so it stays on top once it's opaque */
  .picture {
    --ha-card-background: #000;
    position: relative;
    background: #000;
    transition: opacity var(--ha-animation-duration-fast, 150ms) ease-out;
  }

  /* Still there and playing, so its stream starts, but not to be seen: the
     player may have a spinner of its own */
  .picture.loading {
    opacity: 0;
    transition: none;
  }

  .skeleton {
    --ha-skeleton-border-radius: 0;
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  /* It fades in from the card's background, as in the frontend's own cards,
     not from the black of the stage: the background clears from over it */
  .skeleton::after {
    content: "";
    position: absolute;
    inset: 0;
    background: var(--ha-card-background, var(--card-background-color, #fff));
    animation: skeleton-in 300ms ease-in both;
  }

  @keyframes skeleton-in {
    to {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .picture {
      transition: none;
    }
  }

  /* The picture takes the presses, so a drag never picks up the image */
  .slot.main .picture > * {
    pointer-events: none;
    user-select: none;
    -webkit-user-select: none;
  }

  .slot.inset {
    position: absolute;
    z-index: 2;
    width: var(--cv-inset-width);
    aspect-ratio: var(--cv-ratio);
    border: 1px solid rgb(255 255 255 / 45%);
    border-radius: 6px;
    box-shadow: 0 2px 8px rgb(0 0 0 / 50%);
    cursor: pointer;
    outline: none;
    transition:
      bottom var(--cv-motion),
      border-color var(--cv-motion);
  }

  .slot.inset > :not(.inset-name) {
    border-radius: 5px;
    overflow: hidden;
  }

  /* The corner the inset sits in, from inset_position */
  .slot.inset.top {
    top: var(--cv-gap);
  }

  /* Above the controls while they show */
  .slot.inset.bottom {
    bottom: calc(var(--gw-overlay-controls-height, 0px) + var(--cv-gap));
  }

  .slot.inset.left {
    left: var(--cv-gap);
  }

  .slot.inset.right {
    right: var(--cv-gap);
  }

  .slot.inset:hover,
  .slot.inset:focus-visible {
    border-color: var(--primary-color);
  }

  .slot.inset:focus-visible {
    box-shadow:
      0 0 0 2px var(--primary-color),
      0 2px 8px rgb(0 0 0 / 50%);
  }

  .inset-name {
    position: absolute;
    left: 0;
    bottom: 0;
    max-width: calc(100% - 8px);
    padding: 0 6px;
    border-radius: 0 4px 0 5px;
    background: var(--cv-glass);
    color: var(--cv-on-glass);
    font-size: var(--ha-font-size-xs, 12px);
    line-height: 20px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: none;
  }

  .fallback {
    width: 100%;
    height: 100%;
  }

  .name-chip {
    position: absolute;
    z-index: 1;
    max-width: calc(100% - 16px);
    padding: 4px 8px;
    border-radius: 6px;
    background: var(--cv-glass);
    color: var(--cv-on-glass);
    font-size: var(--ha-font-size-m, 14px);
    line-height: 20px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: none;
    transition: bottom var(--cv-motion);
  }

  /* The corner the name sits in, from name_position */
  .name-chip.top {
    top: var(--cv-gap);
  }

  /* Above the controls while they show */
  .name-chip.bottom {
    bottom: calc(var(--gw-overlay-controls-height, 0px) + var(--cv-gap));
  }

  .name-chip.left {
    left: var(--cv-gap);
  }

  .name-chip.right {
    right: var(--cv-gap);
  }

  /* The hint in Move stops short of the pad */
  .name-chip.hint {
    max-width: calc(100% - 3 * var(--cv-pad) - 4 * var(--cv-gap));
  }

  /* Along the same edge as the next view, it stops short of it */
  .name-chip.narrow {
    max-width: calc(100% - var(--cv-inset-width) - 3 * var(--cv-gap));
  }

  /* In the same corner, it sits beside it */
  .name-chip.beside-inset.left {
    left: calc(var(--cv-inset-width) + 2 * var(--cv-gap));
  }

  .name-chip.beside-inset.right {
    right: calc(var(--cv-inset-width) + 2 * var(--cv-gap));
  }

  .problem {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 16px;
    background: var(--cv-glass);
    color: rgb(255 255 255 / 85%);
    text-align: center;
    font-size: var(--ha-font-size-m, 14px);
  }

  .problem svg,
  .icon svg {
    width: 22px;
    height: 22px;
    fill: currentColor;
  }

  .problem svg {
    width: 32px;
    height: 32px;
  }

  .icon {
    display: inline-flex;
  }

  /* In a button, an icon takes the button's own icon size, so it sits in
     the middle */
  gw-button .icon svg {
    width: 100%;
    height: 100%;
  }

  gw-button ha-icon {
    --mdc-icon-size: var(--gw-icon-size);
  }

  /* The bar lays the controls out but isn't drawn: each control is its own
     glass button over the picture, and the views share one pill */
  .controls[data-over] {
    padding: var(--cv-gap)
      max(
        var(--cv-gap),
        env(safe-area-inset-left, 0px),
        env(safe-area-inset-right, 0px)
      )
      max(var(--cv-gap), env(safe-area-inset-bottom, 0px));
    background: none;
    backdrop-filter: none;
  }

  .controls > gw-button::part(button),
  .controls::part(expand),
  .views {
    background-color: var(--cv-glass);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
  }

  .views {
    display: flex;
    gap: 4px;
    padding: 4px;
    border-radius: var(--gw-radius-pill);
  }

  .views gw-button::part(button) {
    background-color: transparent;
  }

  .controls gw-button::part(button):hover {
    background-image: linear-gradient(var(--gw-color-fill-neutral-hovered) 0 0);
  }

  .controls gw-button::part(button):active {
    background-image: linear-gradient(var(--gw-color-fill-neutral-pressed) 0 0);
  }

  /* The view showing, and Move while it's on, are solid white */
  .controls gw-button[pressed]::part(button) {
    color: #000;
    background-color: #fff;
    background-image: none;
  }

  /* The line a drag steers along, from where it was pressed */
  .steer-line {
    position: absolute;
    inset: 0;
    z-index: 2;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  .steer-line line {
    stroke: rgb(255 255 255 / 85%);
    stroke-width: 3;
    stroke-linecap: round;
    filter: drop-shadow(0 1px 2px rgb(0 0 0 / 60%));
  }

  .steer-line circle {
    fill: rgb(255 255 255 / 85%);
    filter: drop-shadow(0 1px 2px rgb(0 0 0 / 60%));
  }

  /* Move: a direction pad and the lens zoom over the picture, above the
     controls */
  .dpad,
  .lens {
    position: absolute;
    bottom: calc(var(--gw-overlay-controls-height, 0px) + var(--cv-gap));
    z-index: 3;
    padding: 4px;
    background: var(--cv-glass);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    transition: bottom var(--cv-motion);
  }

  .dpad {
    left: var(--cv-gap);
    display: grid;
    grid-template-columns: repeat(3, var(--cv-pad));
    grid-template-rows: repeat(3, var(--cv-pad));
    grid-template-areas:
      ". up ."
      "left . right"
      ". down .";
    border-radius: 50%;
  }

  .lens {
    right: var(--cv-gap);
    display: flex;
    flex-direction: column;
    gap: 2px;
    border-radius: calc(var(--cv-pad) / 2 + 4px);
  }

  .pad {
    place-self: center;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }

  .pad.held::part(button) {
    background: var(--gw-color-fill-neutral-pressed);
  }

  /* The keys and gestures, off the picture in the dashboard's theme */
  gw-popover kbd {
    display: inline-block;
    padding: 0 6px;
    border: 1px solid var(--gw-color-border-normal);
    border-radius: 4px;
    font-family: inherit;
    font-size: var(--gw-font-size-xs);
  }

  gw-popover gw-key-list[input="keys"] {
    margin-block-end: var(--gw-space-4);
  }

  /* Full screen: the stage and the players take the screen's own shape, so
     the picture is as large as the screen allows */
  ha-card.fullscreen {
    border-radius: 0;
  }

  ha-card.fullscreen .stage {
    width: 100%;
    height: 100%;
  }

  @media (prefers-reduced-motion: reduce) {
    * {
      transition: none !important;
    }
  }
`;
