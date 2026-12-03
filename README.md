# Camera views card

A Home Assistant camera card with more than one view of a camera, such as its wide and telephoto lenses. The other view plays small in a corner: select it, or press <kbd>L</kbd>, to swap them. Cameras that move get **Move**: drag the picture or hold the direction pad to pan and tilt, with zoom buttons, the home position and presets. Any view's picture zooms too, with a pinch or <kbd>Ctrl</kbd> and the wheel.

The controls are translucent buttons over the picture, each with its name as a tooltip. They slide away when you're not using them and leave a handle to bring them back. The card follows your dashboard's theme. The card follows your dashboard's theme.

| Light                                                                                                                                                                                                                              | Dark                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| ![The card showing a driveway camera, with its telephoto view in the corner and a tooltip over the telephoto button, in the light theme](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/card-light.png) | ![The same card in the dark theme](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/card-dark.png) |
| ![Move turned on: a translucent direction pad and zoom buttons over the picture](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/card-move-light.png)                                                    | ![Move in the dark theme](https://raw.githubusercontent.com/timmo001/ha-card-camera-views/main/docs/card-move-dark.png)     |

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

Edit a dashboard, select **Add card** and pick **Camera views** under the community cards. It starts with a camera and its other lens, if it has one. Picking a camera entity in the card picker suggests the card too.

The visual editor is laid out like the tile card's. **Views** lists the views: drag one to reorder it, or select it to set its camera, name, icon and pan, tilt and zoom. **Corner view**, **Name** and **Picture** hold the rest of the options. It saves only what you change from the defaults.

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

The controls show while the pointer is over the picture, and slide away a few seconds after it stops. On a touch screen, tap the picture, swipe up or select the handle at the bottom to bring them back, and tap again or pull them down to hide them. Hover over a button, or reach it with the keyboard, to see what it does.

### Pan, tilt and zoom

The **Move** button shows when the view's camera can move:

- **Reolink**: found from the PTZ buttons of the camera's device. Its presets show as buttons, and **Home** goes to its guard position.
- **ONVIF**, **Amcrest** and **Foscam**: set `ptz` to `onvif`, `amcrest` or `foscam` on the view. Home Assistant can't tell whether these cameras move, so the card doesn't show the controls on its own.
- **Anything else**: write the actions yourself, see [Your own pan, tilt and zoom actions](#your-own-pan-tilt-and-zoom-actions).

Select **Move** and a direction pad and zoom buttons show over the picture, with **Home** and the presets along the bottom when the camera has them. Drag the picture and the camera turns the way you drag, with a line from where you pressed, until you let go. Holding an arrow on the pad, or an arrow key, does the same. Select **Done** when you're done.

### Zoom the picture

Any view can be zoomed, up to 800%, whether or not its camera moves: <kbd>Ctrl</kbd> and the wheel, a pinch, a double-click or double tap, or <kbd>+</kbd> and <kbd>-</kbd>. Drag a zoomed picture to move around it. The zoom shows as a button along the bottom, and selecting it goes back to the whole picture. Each view keeps its own zoom.

### Keys

With the picture focused, or select the keyboard button to see them:

| Key                                 | What it does                                  |
| ----------------------------------- | --------------------------------------------- |
| <kbd>L</kbd>                        | Swap to the next view                         |
| <kbd>M</kbd>                        | Open or close Move                            |
| Arrow keys, in Move                 | Move the camera while held                    |
| <kbd>+</kbd>, <kbd>-</kbd>          | Zoom the picture                              |
| <kbd>+</kbd>, <kbd>-</kbd>, in Move | Zoom the camera's lens, if it can, while held |
| <kbd>0</kbd>                        | Back to the whole picture                     |
| <kbd>F</kbd>                        | Full screen                                   |
| <kbd>?</kbd>                        | The keys and gestures                         |
| <kbd>Esc</kbd>                      | Close the keys, or Move                       |

## Options

| Option           | Default     | What it does                                                                                                                                                                       |
| ---------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `views`          |             | The views, each with an `entity`, and an optional `name`, `icon` and `ptz`. A view can also be just an entity ID.                                                                  |
| `inset`          | `true`      | Play the next view small in a corner                                                                                                                                               |
| `inset_position` | `top-right` | The corner it plays in: `top-right`, `top-left`, `bottom-right` or `bottom-left`                                                                                                   |
| `show_name`      | `true`      | Show the name of the view on the picture                                                                                                                                           |
| `name_position`  | `auto`      | The corner the name sits in: `auto` (the top right, or the top left when the next view is there), or a corner like `inset_position`. In the next view's corner, it sits beside it. |
| `camera_view`    | `live`      | `live` for the stream, `auto` for snapshots every few seconds                                                                                                                      |
| `fit_mode`       | `contain`   | `contain` shows the whole picture, `cover` fills the card                                                                                                                          |
| `aspect_ratio`   | `16:9`      | The shape of the picture, like `16:9` or `4:3`                                                                                                                                     |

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

To release, bump `version` in `package.json`, then publish a GitHub release with a tag like `0.4.0`. The Release workflow builds the card and attaches `camera-views-card.js`.

<!-- ha-marketplace:exclude-end -->
