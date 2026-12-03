/**
 * The Cameras dashboard: which cameras it shows, with which card, laid out
 * one section per camera.
 *
 * @module
 */
import {
  findRelatedCameras,
  listCameras,
  type CameraViewsCardConfig,
} from "../card/config";
import { CARD_TYPE } from "../card/const";
import type {
  HomeAssistant,
  LovelaceCardConfig,
  PictureEntityCardConfig,
} from "../ha/types";

export const CARD_KINDS = ["camera-views", "default"] as const;

export type CardKind = (typeof CARD_KINDS)[number];

export interface DashboardCamera {
  entity: string;
  /** `camera-views` for this card, `default` for the built-in camera card. */
  card?: CardKind;
  /** More views for `camera-views`. Left out, the other lenses are found. */
  views?: string[];
}

export interface CameraDashboardConfig {
  type: string;
  title?: string;
  /** Left out, every camera is shown with this card. */
  cameras?: DashboardCamera[];
  size?: "normal" | "large";
}

export interface ResolvedCamera {
  entity: string;
  card: CardKind;
  views: string[];
  /** Whether the views were found rather than picked. */
  autoViews: boolean;
}

type DashboardCardConfig =
  | PictureEntityCardConfig
  | (Pick<CameraViewsCardConfig, "type" | "views"> & {
      grid_options: { columns: "full" };
    });

interface MarkdownCardConfig extends LovelaceCardConfig {
  type: "markdown";
  content: string;
}

interface DashboardSection {
  type: "grid";
  column_span?: number;
  cards: (DashboardCardConfig | MarkdownCardConfig)[];
}

const resolveCamera = (
  hass: HomeAssistant,
  camera: DashboardCamera
): ResolvedCamera => {
  const card = camera.card === "default" ? "default" : "camera-views";

  const extra =
    camera.views === undefined
      ? findRelatedCameras(hass, camera.entity)
      : camera.views.filter((view) => view && view !== camera.entity);

  return {
    entity: camera.entity,
    card,
    views:
      card === "camera-views" ? [camera.entity, ...extra] : [camera.entity],
    autoViews: camera.views === undefined,
  };
};

/** The cameras of the dashboard, with their card and their views. */
export const resolveCameras = (
  config: Pick<CameraDashboardConfig, "cameras">,
  hass: HomeAssistant
): ResolvedCamera[] => {
  if (config.cameras) {
    return config.cameras
      .filter((camera) => camera.entity)
      .map((camera) => resolveCamera(hass, camera));
  }

  // Every camera, without the ones that are already a view of another
  const shown = new Set<string>();
  const result: ResolvedCamera[] = [];

  for (const entity of listCameras(hass)) {
    if (!shown.has(entity)) {
      const camera = resolveCamera(hass, { entity });

      camera.views.forEach((view) => shown.add(view));
      result.push(camera);
    }
  }

  return result;
};

// The whole width of its section, which is two columns wide when large
const cardForCamera = (camera: ResolvedCamera): DashboardCardConfig =>
  camera.card === "default"
    ? {
        type: "picture-entity",
        entity: camera.entity,
        camera_view: "live",
        show_state: false,
        grid_options: { columns: "full" },
      }
    : {
        type: `custom:${CARD_TYPE}`,
        views: camera.views.map((entity) => ({ entity })),
        grid_options: { columns: "full" },
      };

export const generateDashboard = (
  config: CameraDashboardConfig,
  hass: HomeAssistant
) => {
  const cameras = resolveCameras(config, hass);
  const columnSpan = config.size === "large" ? 2 : 1;

  const sections: DashboardSection[] = cameras.length
    ? cameras.map((camera) => ({
        type: "grid",
        column_span: columnSpan,
        cards: [cardForCamera(camera)],
      }))
    : [
        {
          type: "grid",
          cards: [
            {
              type: "markdown",
              content:
                "No cameras yet. Add a camera to Home Assistant, or pick cameras in the settings of this dashboard.",
            },
          ],
        },
      ];

  const title = config.title || "Cameras";

  return {
    title,
    views: [
      {
        title,
        path: "cameras",
        icon: "mdi:cctv",
        type: "sections",
        max_columns: columnSpan === 2 ? 4 : 3,
        sections,
      },
    ],
  };
};
