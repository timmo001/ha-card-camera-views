/**
 * The card's visual editor, as a form the frontend renders from
 * `getConfigForm()`. Views written as entity ids and PTZ written as actions
 * are only edited in YAML.
 *
 * @module
 */
import {
  array,
  assert,
  enums,
  optional,
  string,
  type as looseObject,
} from "superstruct";
import type { LovelaceCardConfig } from "../ha/types";
import {
  INSET_POSITIONS,
  NAME_POSITIONS,
  PTZ_MODES,
  type PtzMode,
} from "./config";

const POSITION_LABELS = {
  auto: "Automatic",
  "top-right": "Top right",
  "top-left": "Top left",
  "bottom-right": "Bottom right",
  "bottom-left": "Bottom left",
} satisfies Record<(typeof NAME_POSITIONS)[number], string>;

const positionSelector = (
  positions: readonly (keyof typeof POSITION_LABELS)[]
) => ({
  select: {
    mode: "dropdown",
    options: positions.map((value) => ({
      value,
      label: POSITION_LABELS[value],
    })),
  },
});

const PTZ_LABELS = {
  auto: "Automatic (Reolink)",
  none: "Off",
  onvif: "ONVIF",
  amcrest: "Amcrest",
  foscam: "Foscam",
} satisfies Record<PtzMode, string>;

const LABELS = new Map([
  ["views", "Views"],
  ["inset", "Show the next view in a corner"],
  ["inset_position", "Corner of the next view"],
  ["show_name", "Show the name on the picture"],
  ["name_position", "Corner of the name"],
  ["camera_view", "Camera view"],
  ["fit_mode", "Fit"],
  ["aspect_ratio", "Aspect ratio"],
]);

const HELPERS = new Map([
  [
    "views",
    "Each view is a camera entity, such as the wide and the telephoto lens of one camera. Pan, tilt and zoom are found automatically for Reolink; pick the integration for ONVIF, Amcrest or Foscam cameras that move.",
  ],
  [
    "inset",
    "Plays the next view small in a corner. Select it, or press L, to swap.",
  ],
  [
    "name_position",
    "Automatic is the top right, or the top left when the next view is there.",
  ],
  ["aspect_ratio", "Like 16:9 or 4:3."],
]);

// What the form can show: every view as an object, with PTZ as a mode
const editableConfigStruct = looseObject({
  views: optional(
    array(
      looseObject({
        entity: string(),
        ptz: optional(enums(PTZ_MODES)),
      })
    )
  ),
});

export const cardConfigForm = {
  schema: [
    {
      name: "views",
      required: true,
      selector: {
        object: {
          multiple: true,
          reorder: true,
          label_field: "name",
          description_field: "entity",
          fields: {
            entity: {
              label: "Camera",
              required: true,
              selector: { entity: { filter: { domain: "camera" } } },
            },
            name: { label: "Name", selector: { text: {} } },
            icon: { label: "Icon", selector: { icon: {} } },
            ptz: {
              label: "Pan, tilt and zoom",
              default: "auto",
              selector: {
                select: {
                  mode: "dropdown",
                  options: PTZ_MODES.map((value) => ({
                    value,
                    label: PTZ_LABELS[value],
                  })),
                },
              },
            },
          },
        },
      },
    },
    {
      type: "grid",
      name: "",
      schema: [
        { name: "inset", default: true, selector: { boolean: {} } },
        { name: "show_name", default: true, selector: { boolean: {} } },
      ],
    },
    {
      type: "grid",
      name: "",
      schema: [
        {
          name: "inset_position",
          default: "top-right",
          selector: positionSelector(INSET_POSITIONS),
        },
        {
          name: "name_position",
          default: "auto",
          selector: positionSelector(NAME_POSITIONS),
        },
      ],
    },
    {
      type: "grid",
      name: "",
      schema: [
        {
          name: "camera_view",
          default: "live",
          selector: {
            select: {
              mode: "dropdown",
              options: [
                { value: "live", label: "Live" },
                { value: "auto", label: "Snapshots" },
              ],
            },
          },
        },
        {
          name: "fit_mode",
          default: "contain",
          selector: {
            select: {
              mode: "dropdown",
              options: [
                { value: "contain", label: "Whole picture" },
                { value: "cover", label: "Fill" },
              ],
            },
          },
        },
        { name: "aspect_ratio", default: "16:9", selector: { text: {} } },
      ],
    },
  ],
  computeLabel: (schema: { name: string }) => LABELS.get(schema.name),
  computeHelper: (schema: { name: string }) => HELPERS.get(schema.name),
  assertConfig: (config: LovelaceCardConfig) => {
    assert(config, editableConfigStruct);
  },
};
