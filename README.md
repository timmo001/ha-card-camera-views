# Camera views card

A Home Assistant camera card with more than one view of a camera, such as its wide and telephoto lenses. The other view plays small in a corner: select it, or press <kbd>L</kbd>, to swap them. Cameras that move get **Move**: a direction pad you hold to pan and tilt, zoom buttons, the home position and presets.

The controls sit over the picture as translucent buttons, each with its name as a tooltip, and hide when you're not using them.

It also adds a **Cameras** dashboard: pick your cameras, and choose this card or the built-in picture card for each.

| Light                                                                                                                                                                                                                              | Dark                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| ![The card showing a driveway camera, with its telephoto view in the corner and a tooltip over the telephoto button, in the light theme](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/card-light.png) | ![The same card in the dark theme](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/card-dark.png) |
| ![Move turned on: a translucent direction pad and zoom buttons over the picture](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/card-move-light.png)                                                    | ![Move in the dark theme](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/card-move-dark.png)     |

The Cameras dashboard and its settings:

| Light                                                                                                                                                                                      | Dark                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| ![A dashboard with a camera views card for the driveway](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/dashboard-light.png)                                    | ![The dashboard in the dark theme](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/dashboard-dark.png)                 |
| ![The dashboard settings, with a camera picker and a choice of card for each camera](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/dashboard-editor-light.png) | ![The dashboard settings in the dark theme](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/dashboard-editor-dark.png) |

<!-- ha-marketplace:exclude-start -->

## Installation

### Marketplace (Recommended)

[![Open your Home Assistant instance and open a repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=timmo001&repository=ha-card-camera-views&category=plugin)

1. Open the repository in the Marketplace with the button above, or add `https://github.com/timmo001/ha-card-camera-views` as a custom repository of the type **Dashboard**
2. Select **Install**
3. Reload your browser

The Marketplace adds the dashboard resource for you.

### Manual

1. Download `camera-views-card.js` from the [latest release](https://github.com/timmo001/ha-card-camera-views/releases/latest)
2. Put it in the `www` folder of your configuration
3. Add `/local/camera-views-card.js` as a dashboard resource of the type **JavaScript module**

<!-- ha-marketplace:exclude-end -->

## Add the card

Edit a dashboard, select **Add card** and pick **Camera views** under the community cards. It starts with a camera and its other lens, if it has one, and you set the rest in the visual editor. Picking a camera entity in the card picker suggests the card too.

```yaml
type: custom:camera-views-card
views:
  - entity: camera.driveway_fluent
    name: Wide
  - entity: camera.driveway_telephoto_fluent
    name: Telephoto
```

### Views

Each view is a camera entity. They don't have to be the same camera: any cameras you want to swap between work.

The first view plays large. With `inset`, the next one plays small in the top right corner, or the one you set with `inset_position`, and selecting it swaps them. The view buttons in the bottom left pick any view: a telescope for a telephoto lens, a camera for the others, or the `icon` you give a view. Both views play at once, so a swap is instant; turn `inset` off to play one stream at a time.

The controls show while the pointer is over the picture, and hide a few seconds after it stops. On a touch screen, tap the picture to show or hide them. Hover over a button, or reach it with the keyboard, to see what it does.

### Pan, tilt and zoom

The **Move** button shows when the view's camera can move:

- **Reolink**: found from the PTZ buttons of the camera's device. Its presets show as buttons, and **Home** goes to its guard position.
- **ONVIF**, **Amcrest** and **Foscam**: set `ptz` to `onvif`, `amcrest` or `foscam` on the view. Home Assistant can't tell whether these cameras move, so the card doesn't show the controls on its own.
- **Anything else**: write the actions yourself, see [Your own pan, tilt and zoom actions](#your-own-pan-tilt-and-zoom-actions).

Select **Move** (the four arrows) and a direction pad and zoom buttons show over the picture, with **Home** and **Presets** next to it when the camera has them. Hold an arrow, or an arrow key, and the camera moves until you let go. <kbd>+</kbd> and <kbd>-</kbd> zoom. Select **Move** again when you're done.

### Keys

With the picture focused:

| Key                                 | What it does               |
| ----------------------------------- | -------------------------- |
| <kbd>L</kbd>                        | Swap to the next view      |
| <kbd>M</kbd>                        | Open or close Move         |
| Arrow keys, in Move                 | Move the camera while held |
| <kbd>+</kbd>, <kbd>-</kbd>, in Move | Zoom while held            |
| <kbd>F</kbd>                        | Full screen                |
| <kbd>Esc</kbd>                      | Close the presets, or Move |

## Options

| Option           | Default     | What it does                                                                                                      |
| ---------------- | ----------- | ----------------------------------------------------------------------------------------------------------------- |
| `views`          |             | The views, each with an `entity`, and an optional `name`, `icon` and `ptz`. A view can also be just an entity ID. |
| `inset`          | `true`      | Play the next view small in a corner                                                                              |
| `inset_position` | `top-right` | The corner it plays in: `top-right`, `top-left`, `bottom-right` or `bottom-left`                                  |
| `show_name`      | `true`      | Show the name of the view on the picture                                                                          |
| `camera_view`    | `live`      | `live` for the stream, `auto` for snapshots every few seconds                                                     |
| `fit_mode`       | `contain`   | `contain` shows the whole picture, `cover` fills the card                                                         |
| `aspect_ratio`   | `16:9`      | The shape of the picture, like `16:9` or `4:3`                                                                    |

`ptz` on a view is `auto` (the default), `none`, `onvif`, `amcrest`, `foscam` or your own actions.

### Your own pan, tilt and zoom actions

For a camera the card doesn't know, give each direction an action. Each one runs when you press, and `stop` runs when you let go:

```yaml
type: custom:camera-views-card
views:
  - entity: camera.attic
    ptz:
      left:
        action: perform-action
        perform_action: script.attic_camera_move
        data:
          direction: left
      right:
        action: perform-action
        perform_action: script.attic_camera_move
        data:
          direction: right
      stop:
        action: perform-action
        perform_action: script.attic_camera_stop
```

The directions are `up`, `down`, `left`, `right`, `zoom_in` and `zoom_out`, with `stop` and `home`. Only the ones you set get a button. These actions can only be edited in YAML.

## The Cameras dashboard

Go to **Settings** > **Dashboards**, select **Add dashboard** and pick **Cameras** under the community dashboards. Its settings open before it's created:

- **Cameras**: pick each camera and put them in order. Until you change the list, every camera is shown.
- **Card**: the camera views card or the built-in picture card, for each camera.
- **More views**: the other views of a camera on the camera views card. A camera's other lens is found for you.
- **Camera size**: normal, up to three side by side, or large, two side by side. On a narrower screen, fewer fit on a row.

In YAML:

```yaml
strategy:
  type: custom:camera-views
  title: Cameras
  size: large
  cameras:
    - entity: camera.driveway_fluent
      views:
        - camera.driveway_telephoto_fluent
    - entity: camera.garden
      card: default
```

| Option    | What it does                                                                                                                                                                       |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`   | The title of the dashboard                                                                                                                                                         |
| `size`    | `normal` or `large`                                                                                                                                                                |
| `cameras` | The cameras, each with an `entity`, a `card` (`camera-views` or `default`) and, for `camera-views`, its other `views`. Left out, every camera is shown with the camera views card. |

## Compatibility

Needs Home Assistant 2025.1 or later. The video plays through the built-in picture card, so every stream Home Assistant plays (WebRTC, HLS or MJPEG) works.

<!-- ha-marketplace:exclude-start -->

## Development

The tools are pinned in `mise.toml`:

```sh
mise install
mise run check
```

`mise run check` lints, checks formatting, runs the tests and builds `dist/camera-views-card.js`. `pnpm start` rebuilds on every change and serves `dist/` on port 4000, and `pnpm publish-to-local` copies a build to a Home Assistant instance over SSH, set in `.env` (see `.env.example`).

To release, publish a GitHub release with a tag like `v0.2.0`. The Release workflow builds the card and attaches `camera-views-card.js`.

<!-- ha-marketplace:exclude-end -->
