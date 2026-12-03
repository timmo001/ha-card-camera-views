/**
 * An MDI icon from its path, without depending on the frontend's `ha-svg-icon`,
 * which isn't a promised API for custom cards.
 *
 * @module
 */
import { html, svg } from "lit";

export const icon = (path: string) =>
  html`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    ${svg`<path d=${path}></path>`}
  </svg>`;
