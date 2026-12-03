import { CARD_TYPE, findRelatedCameras, listCameras } from "./config";
import type { HomeAssistant } from "./types";

export const STRATEGY_TYPE = "camera-views";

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

/** The cameras of the dashboard, with their card and their views. */
export function resolveCameras(
  config: Pick<CameraDashboardConfig, "cameras">,
  hass: HomeAssistant
): ResolvedCamera[] {
  const resolve = (camera: DashboardCamera): ResolvedCamera => {
    const card = camera.card === "default" ? "default" : "camera-views";
    const autoViews = camera.views === undefined;
    const extra = autoViews
      ? findRelatedCameras(hass, camera.entity)
      : camera.views!.filter((view) => view && view !== camera.entity);
    return {
      entity: camera.entity,
      card,
      views: card === "camera-views" ? [camera.entity, ...extra] : [camera.entity],
      autoViews,
    };
  };

  if (config.cameras) {
    return config.cameras.filter((camera) => camera?.entity).map(resolve);
  }

  // Every camera, without the ones that are already a view of another
  const shown = new Set<string>();
  const result: ResolvedCamera[] = [];
  for (const entity of listCameras(hass)) {
    if (shown.has(entity)) {
      continue;
    }
    const camera = resolve({ entity });
    camera.views.forEach((view) => shown.add(view));
    result.push(camera);
  }
  return result;
}

export function cardForCamera(camera: ResolvedCamera): Record<string, unknown> {
  // The whole width of its section, which is two columns wide when large
  const grid_options = { columns: "full" };
  if (camera.card === "default") {
    return {
      type: "picture-entity",
      entity: camera.entity,
      camera_view: "live",
      show_state: false,
      grid_options,
    };
  }
  return {
    type: `custom:${CARD_TYPE}`,
    views: camera.views.map((entity) => ({ entity })),
    grid_options,
  };
}

export function generateDashboard(
  config: CameraDashboardConfig,
  hass: HomeAssistant
) {
  const cameras = resolveCameras(config, hass);
  const columnSpan = config.size === "large" ? 2 : 1;
  const sections = cameras.length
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
  return {
    title: config.title || "Cameras",
    views: [
      {
        title: config.title || "Cameras",
        path: "cameras",
        icon: "mdi:cctv",
        type: "sections",
        max_columns: columnSpan === 2 ? 4 : 3,
        sections,
      },
    ],
  };
}

export class CameraViewsDashboardStrategy extends HTMLElement {
  static registryDependencies = ["entities", "devices"];

  static configRequired = true;

  static async generate(config: CameraDashboardConfig, hass: HomeAssistant) {
    return generateDashboard(config, hass);
  }

  static getConfigElement() {
    return document.createElement("camera-views-strategy-editor");
  }

  static getCreateSuggestions() {
    return { title: "Cameras", icon: "mdi:cctv" };
  }
}

export const registerStrategy = () => {
  const tag = `ll-strategy-dashboard-${STRATEGY_TYPE}`;
  if (!customElements.get(tag)) {
    customElements.define(tag, CameraViewsDashboardStrategy);
  }
};
