# Camera views card

A camera card for Home Assistant dashboards with more than one view of a camera, such as its wide and its telephoto lens. The other view plays small in a corner: select it, or press <kbd>L</kbd>, to swap them. A camera that moves gets **Move**: a direction pad you hold to pan and tilt, zoom buttons, its home position, and its presets.

The controls sit over the picture as translucent icon buttons, each with its name as a tooltip, and get out of the way when you're not using them.

It also brings a **Cameras** dashboard: pick your cameras, and for each one, choose this card or the built-in picture card.

| Light | Dark |
| --- | --- |
| ![The card showing a driveway camera, with its telephoto view in the corner and a tooltip over the telephoto button, in the light theme](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/card-light.png) | ![The same card in the dark theme](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/card-dark.png) |
| ![Move turned on: a translucent direction pad and zoom buttons over the picture](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/card-move-light.png) | ![Move in the dark theme](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/card-move-dark.png) |

The Cameras dashboard and its settings:

| Light | Dark |
| --- | --- |
| ![A dashboard with a camera views card for the driveway](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/dashboard-light.png) | ![The dashboard in the dark theme](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/dashboard-dark.png) |
| ![The dashboard settings, with a camera picker and a choice of card for each camera](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/dashboard-editor-light.png) | ![The dashboard settings in the dark theme](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/dashboard-editor-dark.png) |

<!-- ha-marketplace:exclude-start -->
## Installation

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=timmo001&repository=ha-card-camera-views&category=plugin)

1. Select the badge above, or add `https://github.com/timmo001/ha-card-camera-views` as a custom repository of the type **Dashboard** in the Marketplace.
2. Install **Camera views card**.
3. Reload your browser.

The Marketplace adds the dashboard resource for you. To install it by hand instead, download `camera-views-card.js` from the [latest release](https://github.com/timmo001/ha-card-camera-views/releases/latest), put it in `www/` in your configuration folder, and add `/local/camera-views-card.js` as a dashboard resource of the type **JavaScript module**.
<!-- ha-marketplace:exclude-end -->

## Add the card

Edit a dashboard, select **Add card**, and pick **Camera views** under the community cards. It starts with a camera, and its other lens when the camera has one, and you set the rest in the visual editor.

You can also pick a camera entity in the card picker: the card is suggested for it.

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

The first view plays large. With `inset`, the next one plays small in the bottom corner, and selecting it swaps them. The view buttons in the bottom left pick any view: a telescope for a telephoto lens, a camera for the others, or the `icon` you give a view. Both views play at once, so a swap is instant; turn `inset` off to play one stream at a time.

The controls show while the pointer is over the picture, and hide a few seconds after it stops. On a touch screen, tap the picture to show or hide them. Hover over a button, or reach it with the keyboard, to see what it does.

### Pan, tilt and zoom

The **Move** button shows when the view's camera can move:

- **Reolink**: found by itself, from the PTZ buttons of the camera's device. Its presets show as buttons, and **Home** goes to its guard position.
- **ONVIF**, **Amcrest** and **Foscam**: set `ptz` to `onvif`, `amcrest` or `foscam` on the view. Home Assistant can't tell whether these cameras move, so the card doesn't show the controls on its own.
- **Anything else**: write the actions yourself, see [below](#your-own-pan-tilt-and-zoom-actions).

Select the **Move** button (the four arrows), and a direction pad and zoom buttons show over the picture, with **Home** and **Presets** next to the Move button when the camera has them. Hold an arrow, or an arrow key, and the camera moves until you let go. <kbd>+</kbd> and <kbd>-</kbd> zoom. Select Move again when you're done.

### Keys

With the picture focused:

| Key | What it does |
| --- | --- |
| <kbd>L</kbd> | Swap to the next view |
| <kbd>M</kbd> | Open or close Move |
| Arrow keys, in Move | Move the camera while held |
| <kbd>+</kbd>, <kbd>-</kbd>, in Move | Zoom while held |
| <kbd>F</kbd> | Full screen |
| <kbd>Esc</kbd> | Close the presets, or Move |

## Options

| Option | Default | What it does |
| --- | --- | --- |
| `views` | | The views, each with an `entity`, and an optional `name`, `icon` and `ptz`. A view can also be just an entity id. |
| `inset` | `true` | Play the next view small in the corner. |
| `show_name` | `true` | Show the name of the view on the picture. |
| `camera_view` | `live` | `live` for the stream, `auto` for snapshots every few seconds. |
| `fit_mode` | `contain` | `contain` shows the whole picture, `cover` fills the card. |
| `aspect_ratio` | `16:9` | The shape of the picture, like `16:9` or `4:3`. |

`ptz` on a view is `auto` (the default), `none`, `onvif`, `amcrest`, `foscam`, or your own actions.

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

The directions are `up`, `down`, `left`, `right`, `zoom_in` and `zoom_out`, with `stop` and `home`. Only the ones you set get a button. Actions like these can only be edited in YAML.

## The Cameras dashboard

Go to **Settings** > **Dashboards**, select **Add dashboard**, and pick **Cameras** under the community dashboards. Its settings open before it's created:

- **Cameras**: pick each camera, and put them in order. Until you change the list, every camera is shown.
- **Card**: for each camera, the camera views card or the built-in picture card.
- **More views**: for the camera views card, the other views of the camera. A camera's other lens is found by itself.
- **Camera size**: normal, up to three side by side, or large, two sections wide.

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

| Option | What it does |
| --- | --- |
| `title` | The title of the dashboard. |
| `size` | `normal` or `large`. |
| `cameras` | The cameras, each with an `entity`, a `card` (`camera-views` or `default`) and, for `camera-views`, its other `views`. Left out, every camera is shown with the camera views card. |

## Compatibility

Needs Home Assistant 2025.1 or later. The video plays through the built-in picture card, so every stream Home Assistant plays (WebRTC, HLS or MJPEG) works.

<!-- ha-marketplace:exclude-start -->
## Development

```bash
npm install
npm run check   # types, tests and a build
npm run watch   # rebuilds dist/camera-views-card.js on every change
```

`dev/demo.html` and `dev/dashboard.html` run the card and the dashboard in the frontend of the [Home Assistant demo](https://contributors.home-assistant.io/frontend/custom-ui/demo/). Serve the repository with `python3 -m http.server 8765`, and open `http://127.0.0.1:8765/dev/demo.html`. `node dev/screenshots.cjs` takes the screenshots in `docs/`, and `node dev/interaction-check.cjs` drives the card and the dashboard settings and checks what they do.

To release, publish a GitHub release with a tag like `v0.2.0`, or push an annotated tag, whose message becomes the release notes:

```bash
git tag -a v0.2.0 -m "What changed"
git push origin v0.2.0
```

Either way, the release workflow builds the card and attaches `camera-views-card.js`. A tag with a hyphen, like `v0.2.0-beta.1`, is published as a pre-release.
<!-- ha-marketplace:exclude-end -->
