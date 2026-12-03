import { PTZ_MODES } from "./types";

const PTZ_LABELS: Record<string, string> = {
  auto: "Automatic (Reolink)",
  none: "Off",
  onvif: "ONVIF",
  amcrest: "Amcrest",
  foscam: "Foscam",
};

const LABELS: Record<string, string> = {
  views: "Views",
  inset: "Show the next view in the corner",
  show_name: "Show the name on the picture",
  camera_view: "Camera view",
  fit_mode: "Fit",
  aspect_ratio: "Aspect ratio",
};

const HELPERS: Record<string, string> = {
  views:
    "Each view is a camera entity, such as the wide and the telephoto lens of one camera. Pan, tilt and zoom are found automatically for Reolink; pick the integration for ONVIF, Amcrest or Foscam cameras that move.",
  inset:
    "Plays the next view small in a corner. Select it, or press L, to swap.",
  aspect_ratio: "Like 16:9 or 4:3.",
};

/** The visual editor of the card, as a form the frontend renders. */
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
  computeLabel: (schema: { name: string }) => LABELS[schema.name],
  computeHelper: (schema: { name: string }) => HELPERS[schema.name],
  assertConfig: (config: Record<string, unknown>) => {
    const views = config.views;
    if (views !== undefined && !Array.isArray(views)) {
      throw new Error("`views` is a list");
    }
    for (const view of (views as unknown[]) ?? []) {
      if (typeof view !== "object" || view === null) {
        throw new Error("Views written as entity ids can only be edited in YAML");
      }
      const ptz = (view as { ptz?: unknown }).ptz;
      if (ptz !== undefined && typeof ptz !== "string") {
        throw new Error("PTZ actions can only be edited in YAML");
      }
    }
  },
};
