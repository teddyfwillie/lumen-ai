/**
 * Freehand drawing geometry and per-tool settings.
 *
 * Everything here is pure and safe to import from client or server code. The
 * paths are expressed in the page coordinate space, which is why the editor can
 * render the same helpers for a live draft, a saved element, and a thumbnail.
 */

import {
  clamp,
  type EditorTool,
  type PageElement,
  type StrokeErasure,
  type StrokePoint,
  type StrokeTool,
} from "@/lib/notebook-elements";

export type DrawPoint = { x: number; y: number; p: number };

export type DrawingSettings = {
  color: string;
  width: number;
  opacity: number;
};

export type EraserMode = "stroke" | "pixel";

export type EraserSettings = {
  mode: EraserMode;
  width: number;
};

export type ToolSettings = {
  pen: DrawingSettings;
  pencil: DrawingSettings;
  highlighter: DrawingSettings;
  eraser: EraserSettings;
};

export const STROKE_TOOLS: StrokeTool[] = ["pen", "pencil", "highlighter"];

export const TOOL_LABELS: Record<StrokeTool, string> = {
  pen: "Pen",
  pencil: "Pencil",
  highlighter: "Highlighter",
};

export const TOOL_SHORTCUTS: Record<StrokeTool, string> = {
  pen: "P",
  pencil: "B",
  highlighter: "H",
};

export const DEFAULT_TOOL_SETTINGS: ToolSettings = {
  pen: { color: "#1e293b", width: 3, opacity: 1 },
  pencil: { color: "#334155", width: 2.4, opacity: 0.88 },
  highlighter: { color: "#fde047", width: 18, opacity: 0.35 },
  eraser: { mode: "stroke", width: 18 },
};

export const TOOL_PALETTES: Record<StrokeTool, string[]> = {
  pen: [
    "#1e293b",
    "#7c3aed",
    "#2563eb",
    "#dc2626",
    "#059669",
    "#ea580c",
    "#db2777",
  ],
  pencil: [
    "#334155",
    "#1e293b",
    "#7c2d12",
    "#b45309",
    "#0f766e",
    "#4338ca",
  ],
  highlighter: [
    "#fde047",
    "#86efac",
    "#7dd3fc",
    "#f9a8d4",
    "#fdba74",
    "#c4b5fd",
  ],
};

export const THICKNESS_PRESETS: Record<StrokeTool, number[]> = {
  pen: [1.5, 2.5, 4, 6],
  pencil: [1.5, 2.5, 3.5, 5],
  highlighter: [12, 18, 26, 34],
};

export const ERASER_PRESETS = [10, 16, 24, 34];

export function isStrokeTool(tool: EditorTool): tool is StrokeTool {
  return tool === "pen" || tool === "pencil" || tool === "highlighter";
}

/** Tools that draw over existing elements instead of selecting them. */
export function isInkTool(tool: EditorTool): boolean {
  return (
    tool === "pen" ||
    tool === "pencil" ||
    tool === "highlighter" ||
    tool === "eraser" ||
    tool === "lasso"
  );
}

function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

function sanitizeDrawing(
  value: unknown,
  fallback: DrawingSettings,
): DrawingSettings {
  const candidate =
    value && typeof value === "object"
      ? (value as Partial<DrawingSettings>)
      : {};

  return {
    color: isHexColor(candidate.color) ? candidate.color : fallback.color,
    width:
      typeof candidate.width === "number" && Number.isFinite(candidate.width)
        ? clamp(candidate.width, 1, 60)
        : fallback.width,
    opacity:
      typeof candidate.opacity === "number" && Number.isFinite(candidate.opacity)
        ? clamp(candidate.opacity, 0.05, 1)
        : fallback.opacity,
  };
}

/** Merges stored settings (possibly stale or corrupt) with the defaults. */
export function mergeToolSettings(value: unknown): ToolSettings {
  const source =
    value && typeof value === "object"
      ? (value as Partial<Record<keyof ToolSettings, unknown>>)
      : {};
  const eraser =
    source.eraser && typeof source.eraser === "object"
      ? (source.eraser as Partial<EraserSettings>)
      : {};

  return {
    pen: sanitizeDrawing(source.pen, DEFAULT_TOOL_SETTINGS.pen),
    pencil: sanitizeDrawing(source.pencil, DEFAULT_TOOL_SETTINGS.pencil),
    highlighter: sanitizeDrawing(
      source.highlighter,
      DEFAULT_TOOL_SETTINGS.highlighter,
    ),
    eraser: {
      mode: eraser.mode === "pixel" ? "pixel" : "stroke",
      width:
        typeof eraser.width === "number" && Number.isFinite(eraser.width)
          ? clamp(eraser.width, 6, 60)
          : DEFAULT_TOOL_SETTINGS.eraser.width,
    },
  };
}

export function distance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Thins out closely spaced points while always keeping the endpoints. */
export function simplifyStroke(
  points: DrawPoint[],
  minDistance = 0.85,
): DrawPoint[] {
  if (points.length <= 2) {
    return points;
  }

  const result: DrawPoint[] = [points[0]];

  for (let index = 1; index < points.length - 1; index += 1) {
    if (distance(result[result.length - 1], points[index]) >= minDistance) {
      result.push(points[index]);
    }
  }

  result.push(points[points.length - 1]);
  return result;
}

/** A smooth quadratic path through the points, used for constant-width ink. */
export function buildSmoothPath(points: DrawPoint[]): string {
  if (points.length === 0) {
    return "";
  }

  if (points.length === 1) {
    const [only] = points;
    return `M ${only.x} ${only.y} L ${only.x + 0.01} ${only.y}`;
  }

  let path = `M ${points[0].x} ${points[0].y}`;

  for (let index = 1; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;
    path += ` Q ${current.x} ${current.y} ${midX} ${midY}`;
  }

  const last = points[points.length - 1];
  path += ` L ${last.x} ${last.y}`;
  return path;
}

function halfWidthAt(point: DrawPoint, baseWidth: number): number {
  const pressure = clamp(point.p, 0, 1);
  return Math.max(0.35, (baseWidth / 2) * (0.32 + 0.68 * pressure));
}

/**
 * Builds a filled ribbon outline whose width follows pen pressure. Rendering a
 * single filled path (rather than one node per segment) keeps pages with
 * hundreds of strokes light.
 */
export function buildRibbonPath(
  points: DrawPoint[],
  baseWidth: number,
): string {
  if (points.length < 2) {
    return "";
  }

  const left: [number, number][] = [];
  const right: [number, number][] = [];

  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const previous = points[Math.max(0, index - 1)];
    const next = points[Math.min(points.length - 1, index + 1)];
    const dx = next.x - previous.x;
    const dy = next.y - previous.y;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    const width = halfWidthAt(current, baseWidth);

    left.push([current.x + nx * width, current.y + ny * width]);
    right.push([current.x - nx * width, current.y - ny * width]);
  }

  const leftPath = left
    .map(([x, y], index) => `${index === 0 ? "M" : "L"} ${x} ${y}`)
    .join(" ");
  const rightPath = [...right]
    .reverse()
    .map(([x, y]) => `L ${x} ${y}`)
    .join(" ");

  return `${leftPath} ${rightPath} Z`;
}

export function strokeEndpoints(points: DrawPoint[], baseWidth: number): {
  first: { x: number; y: number; r: number };
  last: { x: number; y: number; r: number };
} | null {
  if (points.length === 0) {
    return null;
  }

  const first = points[0];
  const last = points[points.length - 1];

  return {
    first: { x: first.x, y: first.y, r: halfWidthAt(first, baseWidth) },
    last: { x: last.x, y: last.y, r: halfWidthAt(last, baseWidth) },
  };
}

export function strokeBounds(
  points: DrawPoint[],
  padding: number,
): { x: number; y: number; width: number; height: number } {
  if (points.length === 0) {
    return { x: 0, y: 0, width: 8, height: 8 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }

  return {
    x: minX - padding,
    y: minY - padding,
    width: Math.max(8, maxX - minX + padding * 2),
    height: Math.max(8, maxY - minY + padding * 2),
  };
}

export function toStrokePoints(points: DrawPoint[]): StrokePoint[] {
  return points.map((point) => [
    Math.round(point.x * 100) / 100,
    Math.round(point.y * 100) / 100,
    Math.round(clamp(point.p, 0.05, 1) * 1000) / 1000,
  ]);
}

export function fromStrokePoints(points: StrokePoint[] | undefined): DrawPoint[] {
  if (!Array.isArray(points)) {
    return [];
  }

  return points
    .filter(
      (point): point is StrokePoint =>
        Array.isArray(point) &&
        point.length >= 2 &&
        Number.isFinite(point[0]) &&
        Number.isFinite(point[1]),
    )
    .map((point) => ({
      x: point[0],
      y: point[1],
      p: Number.isFinite(point[2]) ? clamp(point[2], 0.05, 1) : 0.5,
    }));
}

export function pointInPolygon(point: { x: number; y: number }, polygon: DrawPoint[]): boolean {
  let inside = false;

  for (
    let index = 0, previous = polygon.length - 1;
    index < polygon.length;
    previous = index, index += 1
  ) {
    const a = polygon[index];
    const b = polygon[previous];
    const intersects =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y || 1e-9) + a.x;

    if (intersects) {
      inside = !inside;
    }
  }

  return inside;
}

function rectCorners(element: PageElement): { x: number; y: number }[] {
  return [
    { x: element.x, y: element.y },
    { x: element.x + element.width, y: element.y },
    { x: element.x + element.width, y: element.y + element.height },
    { x: element.x, y: element.y + element.height },
    { x: element.x + element.width / 2, y: element.y + element.height / 2 },
  ];
}

/** True when a freehand lasso loop catches the element. */
export function elementHitsLasso(
  element: PageElement,
  polygon: DrawPoint[],
): boolean {
  if (polygon.length < 3) {
    return false;
  }

  if (element.type === "stroke") {
    for (const point of fromStrokePoints(element.data.points)) {
      if (
        pointInPolygon(
          { x: element.x + point.x, y: element.y + point.y },
          polygon,
        )
      ) {
        return true;
      }
    }
  }

  return rectCorners(element).some((corner) =>
    pointInPolygon(corner, polygon),
  );
}

/** True when an eraser disc touches any point along a stroke. */
export function strokeHitsPoint(
  element: PageElement,
  point: { x: number; y: number },
  radius: number,
): boolean {
  if (element.type !== "stroke") {
    return false;
  }

  const points = fromStrokePoints(element.data.points);
  const strokeWidth = element.data.width ?? 3;
  const reach = radius + strokeWidth / 2;

  for (const candidate of points) {
    const dx = element.x + candidate.x - point.x;
    const dy = element.y + candidate.y - point.y;

    if (dx * dx + dy * dy <= reach * reach) {
      return true;
    }
  }

  return false;
}

/** Converts a saved stroke to absolute page coordinates for thumbnails. */
export function absoluteStrokePoints(element: PageElement): DrawPoint[] {
  return fromStrokePoints(element.data.points).map((point) => ({
    ...point,
    x: point.x + element.x,
    y: point.y + element.y,
  }));
}

export function clampColorInput(value: string, fallback: string): string {
  return isHexColor(value) ? value : fallback;
}

export function applyErasures(
  existing: StrokeErasure[] | undefined,
  additions: StrokeErasure[],
): StrokeErasure[] {
  const next = existing ? [...existing] : [];

  for (const addition of additions) {
    const last = next[next.length - 1];

    if (
      !last ||
      Math.hypot(addition[0] - last[0], addition[1] - last[1]) > 0.75 ||
      Math.abs(addition[2] - last[2]) > 0.5
    ) {
      next.push(addition);
    }
  }

  // A generous ceiling keeps a single very long eraser session from bloating
  // the JSON payload; dense points still read as a continuous erased area.
  return next.length > 4_000 ? next.slice(next.length - 4_000) : next;
}
