/**
 * The picture zoom, as Kestrel has it: 25% at a time up to 800%, around a
 * point that stays where it is, and moved around by dragging while it's
 * bigger than the stage. A view's pan is how far it's moved from the middle,
 * as a share of the stage, so it holds its place at any size.
 *
 * @module
 */
export interface PictureView {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

/** A point from the middle of the stage, as a share of it. */
export interface StagePoint {
  readonly x: number;
  readonly y: number;
}

export const WHOLE: PictureView = { scale: 1, x: 0, y: 0 };

export const MAX_SCALE = 8;

/** 100% to 800%, 25% at a time. */
const STEPS = Array.from({ length: 29 }, (_, index) => 1 + index / 4);

// How near two scales are to count as the same
const SLACK = 0.01;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/** Keeps the picture covering the stage: it can't be moved past its edges. */
const clampView = ({ scale, x, y }: PictureView): PictureView => {
  const reach = (scale - 1) / 2;

  return { scale, x: clamp(x, -reach, reach), y: clamp(y, -reach, reach) };
};

/** Zooms to `scale`, keeping the point `at` where it is. */
export const zoomTo = (
  view: PictureView,
  scale: number,
  at: StagePoint = { x: 0, y: 0 }
): PictureView => {
  const to = clamp(scale, 1, MAX_SCALE);

  return clampView({
    scale: to,
    x: at.x - ((at.x - view.x) / view.scale) * to,
    y: at.y - ((at.y - view.y) / view.scale) * to,
  });
};

/** Zooms a step in or out, around `at`. */
export const zoomStep = (
  view: PictureView,
  by: -1 | 1,
  at?: StagePoint
): PictureView => {
  const next =
    by > 0
      ? STEPS.find((step) => step > view.scale + SLACK)
      : STEPS.filter((step) => step < view.scale - SLACK).pop();

  return next === undefined ? view : zoomTo(view, next, at);
};

/** Moves the picture by a share of the stage. */
export const panBy = (view: PictureView, x: number, y: number) =>
  clampView({ scale: view.scale, x: view.x + x, y: view.y + y });

export const isZoomed = (view: PictureView) => view.scale > 1 + SLACK;

/**
 * The CSS transform that shows a view, on a picture the size of the stage,
 * so its percentages are shares of the stage at any size.
 */
export const transformOf = (view: PictureView) =>
  isZoomed(view)
    ? `translate(${view.x * 100}%, ${view.y * 100}%) scale(${view.scale})`
    : "";
