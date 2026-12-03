/**
 * The styles of the camera views card: everything over the picture is
 * translucent black with white icons.
 *
 * @module
 */
import { css } from "lit";

export const cardStyles = css`
  :host {
    display: block;
    --cv-glass: rgb(0 0 0 / 45%);
    --cv-glass-strong: rgb(0 0 0 / 65%);
    --cv-glass-hover: rgb(255 255 255 / 16%);
    --cv-glass-pressed: rgb(255 255 255 / 28%);
    --cv-glass-border: rgb(255 255 255 / 14%);
    --cv-on-glass: #fff;
    --cv-control: clamp(32px, 9cqw, 40px);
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
  }

  .stage:focus-visible {
    box-shadow: inset 0 0 0 2px var(--primary-color);
  }

  .slot {
    --ha-card-border-radius: 0;
    --ha-card-border-width: 0;
    --ha-card-box-shadow: none;
    --ha-card-background: #000;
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

  .slot.inset.bottom {
    bottom: var(--cv-gap);
  }

  .slot.inset.left {
    left: var(--cv-gap);
  }

  .slot.inset.right {
    right: var(--cv-gap);
  }

  /* Above the controls while they show */
  .controls-shown .slot.inset.bottom {
    bottom: calc(var(--cv-control) + 3 * var(--cv-gap));
  }

  /* Tooltips go below an inset at the top, inside the picture */
  .slot.inset.top[data-tip]::after {
    top: calc(100% + 8px);
    bottom: auto;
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
    top: var(--cv-gap);
    right: var(--cv-gap);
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
  }

  /* In the other top corner when the inset is at the top */
  .name-chip.left {
    right: auto;
    left: var(--cv-gap);
  }

  .name-chip.beside-inset {
    max-width: calc(100% - var(--cv-inset-width) - 3 * var(--cv-gap));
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

  .problem svg {
    width: 32px;
    height: 32px;
  }

  /* The controls over the bottom of the picture */
  .controls {
    position: absolute;
    left: var(--cv-gap);
    right: var(--cv-gap);
    bottom: var(--cv-gap);
    z-index: 3;
    display: flex;
    align-items: center;
    gap: 4px;
    opacity: 0;
    transform: translateY(4px);
    pointer-events: none;
    transition:
      opacity var(--cv-motion),
      transform var(--cv-motion);
  }

  .controls-shown .controls,
  .controls:has(:focus-visible) {
    opacity: 1;
    transform: none;
    pointer-events: auto;
  }

  .spacer {
    flex: 1;
  }

  .group {
    display: flex;
    gap: 2px;
    padding: 2px;
    border-radius: calc(var(--cv-control) / 2 + 2px);
    background: var(--cv-glass);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
  }

  .group .control {
    background: transparent;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }

  button {
    font: inherit;
    -webkit-tap-highlight-color: transparent;
  }

  .control {
    position: relative;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--cv-control);
    height: var(--cv-control);
    padding: 0;
    border: none;
    border-radius: 50%;
    background: var(--cv-glass);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    color: var(--cv-on-glass);
    cursor: pointer;
    transition: background-color 150ms ease-out;
  }

  .control:hover,
  .group .control:hover {
    background: var(--cv-glass-hover);
  }

  .control:active,
  .control.held,
  .group .control:active {
    background: var(--cv-glass-pressed);
  }

  .control[aria-pressed="true"],
  .group .control[aria-pressed="true"] {
    background: rgb(255 255 255 / 92%);
    color: #000;
  }

  .control:focus-visible,
  .menu button:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 1px;
  }

  svg {
    width: 22px;
    height: 22px;
    fill: currentColor;
    flex: none;
  }

  ha-icon {
    --mdc-icon-size: 22px;
    display: flex;
  }

  /* Tooltips: on hover with a mouse, and on keyboard focus */
  [data-tip]::after {
    content: attr(data-tip);
    position: absolute;
    bottom: calc(100% + 8px);
    left: 50%;
    z-index: 5;
    padding: 4px 8px;
    border-radius: 6px;
    background: var(--cv-glass-strong);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    color: var(--cv-on-glass);
    font-size: var(--ha-font-size-s, 12px);
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 16px;
    white-space: nowrap;
    opacity: 0;
    transform: translate(-50%, 2px);
    transition:
      opacity 120ms ease-out,
      transform 120ms ease-out;
    pointer-events: none;
  }

  [data-tip-pos="start"]::after {
    left: 0;
    transform: translate(0, 2px);
  }

  [data-tip-pos="end"]::after {
    left: auto;
    right: 0;
    transform: translate(0, 2px);
  }

  @media (hover: hover) {
    [data-tip]:hover::after {
      opacity: 1;
      transform: translate(-50%, 0);
      transition-delay: 400ms;
    }
    [data-tip-pos="start"]:hover::after,
    [data-tip-pos="end"]:hover::after {
      transform: none;
    }
  }

  [data-tip]:focus-visible::after {
    opacity: 1;
    transform: translate(-50%, 0);
  }

  [data-tip-pos="start"]:focus-visible::after,
  [data-tip-pos="end"]:focus-visible::after {
    transform: none;
  }

  [aria-expanded="true"]::after {
    display: none;
  }

  /* Move: a direction pad and zoom over the picture */
  .dpad {
    position: absolute;
    left: var(--cv-gap);
    bottom: calc(var(--cv-control) + 3 * var(--cv-gap));
    z-index: 3;
    display: grid;
    grid-template-columns: repeat(3, var(--cv-pad));
    grid-template-rows: repeat(3, var(--cv-pad));
    grid-template-areas:
      ". up ."
      "left . right"
      ". down .";
    padding: 4px;
    border-radius: 50%;
    background: var(--cv-glass);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
  }

  .zoom {
    position: absolute;
    right: var(--cv-gap);
    bottom: calc(var(--cv-control) + 3 * var(--cv-gap));
    z-index: 3;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 4px;
    border-radius: calc(var(--cv-pad) / 2 + 4px);
    background: var(--cv-glass);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
  }

  .control.pad {
    width: var(--cv-pad);
    height: var(--cv-pad);
    background: transparent;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }

  .control.pad:hover {
    background: var(--cv-glass-hover);
  }

  .control.pad:active,
  .control.pad.held {
    background: var(--cv-glass-pressed);
  }

  .dpad .control.pad svg {
    width: 28px;
    height: 28px;
  }

  .zoom [data-tip]::after {
    bottom: 50%;
    left: auto;
    right: calc(100% + 12px);
    transform: translate(2px, 50%);
  }

  @media (hover: hover) {
    .zoom [data-tip]:hover::after {
      transform: translate(0, 50%);
    }
  }

  .zoom [data-tip]:focus-visible::after {
    transform: translate(0, 50%);
  }

  /* Presets */
  .menu-anchor {
    position: relative;
  }

  .menu {
    position: absolute;
    right: 0;
    bottom: calc(100% + 8px);
    z-index: 6;
    display: flex;
    flex-direction: column;
    min-width: 160px;
    max-height: 60cqw;
    overflow-y: auto;
    padding: 4px;
    border: 1px solid var(--cv-glass-border);
    border-radius: 12px;
    background: var(--cv-glass-strong);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
  }

  .menu button {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 36px;
    padding: 0 12px 0 8px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--cv-on-glass);
    font-size: var(--ha-font-size-m, 14px);
    text-align: start;
    white-space: nowrap;
    cursor: pointer;
  }

  .menu button[role="menuitem"] {
    padding: 0 12px;
  }

  .menu button:hover {
    background: var(--cv-glass-hover);
  }

  .check {
    display: inline-flex;
    width: 20px;
  }

  .check svg {
    width: 18px;
    height: 18px;
  }

  /* Full screen: the stage keeps the picture's shape, as large as fits and
     centered, so the controls stay on the picture rather than the bars
     around it */
  ha-card.fullscreen {
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 0;
  }

  ha-card.fullscreen .stage {
    width: min(100vw, calc(100dvh * var(--cv-ratio)));
  }

  @media (prefers-reduced-motion: reduce) {
    * {
      transition: none !important;
    }
  }
`;
