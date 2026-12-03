# Camera views card

A Home Assistant dashboard card (`custom:camera-views-card`) with several views of a camera to swap between and pan, tilt and zoom controls, plus a Cameras dashboard strategy (`custom:camera-views`) with its settings editor. It's written in Lit and TypeScript and built into one module, `dist/camera-views-card.js`, which HACS and manual installs load.

## Layout

- `src/camera-views-card.ts`: the entry point, which registers everything and lists the card and dashboard in the pickers
- `src/card/`: the card, its config (superstruct, with the defaults), visual editor form, styles and PTZ controllers
- `src/dashboard/`: the dashboard strategy, which generates the dashboard, and its settings editor
- `src/ha/types.ts`: the parts of the frontend's `hass` and dashboard APIs the card uses
- `*.test.ts` next to the code they test, with the mocked `hass` in `src/test-fixtures.ts`
- `docs/`: the README screenshots, and the pictures `demo.yaml` uses
- `demo.yaml`: the live demo on timmo.dev, read at each release
- `vendor/home-assistant-frontend`: a shallow submodule for reference and the `ha-frontend-*` skills. Lint, format and tests skip it.

## Stack

- pnpm 12, pinned in `package.json` and `mise.toml`, on Node 26. Dependencies are pinned exactly.
- Rolldown builds `src/` into `dist/` (`rolldown.config.mjs`, Babel for the output)
- Oxlint with the shared `@timmo001/oxlint-rules` preset, type-aware and type-checked (`oxlint.config.ts`)
- Prettier for formatting, Vitest for the tests

## Checks

- `mise run check` runs lint, the format check, the tests and the build. Run it before a push. `mise run format` writes formatting fixes.
- `mise run lint`, `mise run test`, `mise run build` and `pnpm start` (a watch build) run one part at a time.
- `hk.pkl` is the pre-push hook: the shared Markdown, YAML, Actions and shell lints, plus Oxlint. Install it once with `hk install`.
- `pnpm publish-to-local` copies the built bundle to a Home Assistant instance over SSH. It reads `.env`, from `.env.example`.

## Rollout

Once a change is reviewed and approved, it goes in without asking again.

- Hand finished work over with `change-review-handoff`, but swap its next-steps question for an approval question, since approving here means commit and push. Approve in the review, or an approving reply in the Inbox or chat, both count.
- On approval, commit the session's own changes to `main` through `dot git commit`, with a short imperative subject, leaving other sessions' work alone, then push. Notes on an approval are guidance: make the small, clear ones, rerun the checks and push without a second review.
- Don't ask whether something needs a review or a push. Make a sensible call, then say what you did and why.
- New branches, pull requests and releases still wait for the user to ask.
- CI runs Lint, Build, Test and HACS Validate from the shared workflows in `timmo001/workflows`, pinned to a tag. Renovate's config is read by Upkeep, which opens and lands dependency updates.
- `tooling.yml` records the Core and frontend releases the card was last reviewed against. Upkeep's drift job hands a newer one to an agent with the review note there; set `reviewed` once it's reviewed.
- A release is a published GitHub release. Bump `version` in `package.json` first. The Release workflow builds `camera-views-card.js` and attaches it. Don't hand-edit `dist/`.
- The README's install steps are what HACS users follow, so keep them accurate when install changes.
