/**
 * Turns a structured diagram request into real notebook elements.
 *
 * The model sends nodes, edges, colors, and a style; this module owns the
 * geometry. Unlike a plain flowchart, the builder draws a small "sketchnote":
 * a colored title banner, icon badges, alternating palette bands, anchored
 * arrows, edge labels on a paper-colored chip, and a caption underneath.
 *
 * Every element is returned in origin-relative coordinates together with the
 * bundle size. The page paginator treats the whole bundle as one atomic block,
 * so a diagram is never cut in half between pages.
 */

import {
  clamp,
  createPageElement,
  type PageElement,
} from "@/lib/notebook-elements";
import type {
  AddDiagramToolInput,
  DiagramColor,
  DiagramNodeInput,
} from "@/lib/notebooks/elements";

type DiagramPaletteEntry = {
  fill: string;
  stroke: string;
  arrow: string;
  band: string;
  border: string;
};

const PALETTE: Record<DiagramColor, DiagramPaletteEntry> = {
  violet: {
    fill: "#ede9fe",
    stroke: "#7c3aed",
    arrow: "#7c3aed",
    band: "#ddd6fe",
    border: "#c4b5fd",
  },
  sky: {
    fill: "#e0f2fe",
    stroke: "#0284c7",
    arrow: "#0284c7",
    band: "#bae6fd",
    border: "#7dd3fc",
  },
  emerald: {
    fill: "#d1fae5",
    stroke: "#059669",
    arrow: "#059669",
    band: "#a7f3d0",
    border: "#6ee7b7",
  },
  amber: {
    fill: "#fef3c7",
    stroke: "#d97706",
    arrow: "#d97706",
    band: "#fde68a",
    border: "#fcd34d",
  },
  rose: {
    fill: "#ffe4e6",
    stroke: "#e11d48",
    arrow: "#e11d48",
    band: "#fecdd3",
    border: "#fda4af",
  },
  slate: {
    fill: "#f1f5f9",
    stroke: "#475569",
    arrow: "#475569",
    band: "#e2e8f0",
    border: "#cbd5e1",
  },
};

const COLOR_CYCLE: DiagramColor[] = [
  "violet",
  "sky",
  "emerald",
  "amber",
  "rose",
];

const PAPER = "#fffefb";

const NODE_W = 142;
const NODE_H = 84;
const GAP_X = 60;
const GAP_Y = 52;
const NODE_PADDING = 10;
const ICON_SIZE = 26;
const LABEL_SIZE = 15;
const DETAIL_SIZE = 11;
const TITLE_SIZE = 20;
const CAPTION_SIZE = 13;
const EDGE_LABEL_SIZE = 11;
const BANNER_HEIGHT = 44;
const BANNER_GAP = 16;
const CAPTION_GAP = 16;

type Box = {
  node: DiagramNodeInput;
  color: DiagramPaletteEntry;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type DiagramBuild = {
  elements: PageElement[];
  width: number;
  height: number;
};

type DiagramContent = {
  elements: PageElement[];
  width: number;
  height: number;
  boxes: Box[];
  /** Edges that should be drawn, resolved to node ids. */
  edges: { from: string; to: string; label?: string }[];
  mode: "horizontal" | "vertical" | "grid" | "radial";
};

type ResolvedStyle =
  | "flow"
  | "mindmap"
  | "cycle"
  | "timeline"
  | "comparison"
  | "hierarchy";

function paletteFor(node: DiagramNodeInput, index: number): DiagramPaletteEntry {
  const name = node.color ?? COLOR_CYCLE[index % COLOR_CYCLE.length] ?? "violet";

  return PALETTE[name] ?? PALETTE.violet;
}

function truncateLabel(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim();

  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/** Compact text height for a fixed-width box, tuned for the hand face. */
function textHeight(text: string, width: number, fontSize: number): number {
  const usable = Math.max(24, width - 4);
  const charsPerLine = Math.max(6, Math.floor(usable / (fontSize * 0.54)));
  let lines = 0;

  for (const part of text.split("\n")) {
    lines += Math.max(1, Math.ceil(part.length / charsPerLine));
  }

  return clamp(
    Math.round(lines * fontSize * 1.35 + 2),
    Math.round(fontSize * 1.15),
    400,
  );
}

function textElement(
  text: string,
  width: number,
  fontSize: number,
  align: "left" | "center" | "right" = "center",
  fontFamily: "hand" | "sans" | "mono" = "hand",
): PageElement {
  const safeWidth = Math.max(20, Math.round(width));
  const height = textHeight(text, safeWidth, fontSize);
  const element = createPageElement("text", {
    width: safeWidth,
    height,
    data: { text, fontSize, align, fontFamily },
  });

  // Narrow diagram labels must keep their measured width. The editor pads a
  // text element to its usual minimum, which would push labels out of a node.
  return { ...element, width: safeWidth, height };
}

function rectElement(options: {
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  stroke: string;
  strokeWidth?: number;
  kind?: "rectangle" | "ellipse";
}): PageElement {
  return {
    ...createPageElement("shape", {
      x: options.x,
      y: options.y,
      width: Math.max(2, options.width),
      height: Math.max(2, options.height),
      data: {
        shapeKind: options.kind ?? "rectangle",
        fill: options.fill,
        stroke: options.stroke,
        strokeWidth: options.strokeWidth ?? 2,
      },
    }),
    width: Math.max(2, Math.round(options.width)),
    height: Math.max(2, Math.round(options.height)),
  };
}

function lineElement(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  color: string,
  strokeWidth = 2,
  kind: "line" | "arrow" = "line",
): PageElement {
  const deltaX = endX - startX;
  const deltaY = endY - startY;
  const width = Math.max(Math.abs(deltaX), 2);
  const height = Math.max(Math.abs(deltaY), 2);
  const x = Math.min(startX, endX);
  const y = Math.min(startY, endY);
  const percent = (value: number, size: number) =>
    clamp((value / size) * 100, 0, 100);

  return {
    ...createPageElement("shape", {
      x: Math.round(x),
      y: Math.round(y),
      width: Math.max(2, Math.round(width)),
      height: Math.max(2, Math.round(height)),
      data: {
        shapeKind: kind,
        stroke: color,
        strokeWidth,
        startX: percent(startX - x, width),
        startY: percent(startY - y, height),
        endX: percent(endX - x, width),
        endY: percent(endY - y, height),
      },
    }),
    width: Math.max(2, Math.round(width)),
    height: Math.max(2, Math.round(height)),
  };
}

function nodeElements(box: Box): PageElement[] {
  const label = truncateLabel(box.node.label, 40);
  const detail = box.node.detail
    ? truncateLabel(box.node.detail, 56)
    : "";
  const icon = box.node.icon?.trim().slice(0, 8) ?? "";
  const showIcon = Boolean(icon) && box.width >= 116;
  const labelSize = box.width < 104 ? 13 : LABEL_SIZE;
  const detailSize = box.width < 104 ? 10 : DETAIL_SIZE;
  const elements: PageElement[] = [
    rectElement({
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      fill: box.color.fill,
      stroke: box.color.stroke,
      kind: box.node.shape ?? "rectangle",
    }),
  ];

  let textX = box.x + NODE_PADDING;
  let textWidth = box.width - NODE_PADDING * 2;

  if (showIcon) {
    const badgeY = box.y + (box.height - ICON_SIZE) / 2;

    elements.push(
      rectElement({
        x: textX,
        y: badgeY,
        width: ICON_SIZE,
        height: ICON_SIZE,
        fill: PAPER,
        stroke: box.color.border,
        strokeWidth: 1.5,
        kind: "ellipse",
      }),
      {
        ...createPageElement("text", {
          x: textX,
          y: badgeY + 2,
          width: ICON_SIZE,
          height: ICON_SIZE,
          data: {
            text: icon,
            fontSize: 16,
            align: "center",
            fontFamily: "sans",
          },
        }),
        width: ICON_SIZE,
        height: ICON_SIZE,
      },
    );

    textX += ICON_SIZE + 6;
    textWidth = box.width - (textX - box.x) - NODE_PADDING;
  }

  const labelElement = textElement(
    label,
    Math.max(28, textWidth),
    labelSize,
    showIcon ? "left" : "center",
  );
  const detailElement = detail
    ? textElement(
        detail,
        Math.max(28, textWidth),
        detailSize,
        showIcon ? "left" : "center",
      )
    : null;
  const contentHeight =
    labelElement.height + (detailElement ? detailElement.height + 2 : 0);
  let textY = box.y + Math.max(4, (box.height - contentHeight) / 2);

  labelElement.x = textX;
  labelElement.y = Math.round(textY);
  elements.push(labelElement);
  textY += labelElement.height + 2;

  if (detailElement) {
    detailElement.x = textX;
    detailElement.y = Math.round(textY);
    elements.push(detailElement);
  }

  return elements;
}

function anchorPoints(from: Box, to: Box) {
  const fromCenter = {
    x: from.x + from.width / 2,
    y: from.y + from.height / 2,
  };
  const toCenter = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  const deltaX = toCenter.x - fromCenter.x;
  const deltaY = toCenter.y - fromCenter.y;

  if (Math.abs(deltaX) >= Math.abs(deltaY)) {
    return deltaX >= 0
      ? {
          x1: from.x + from.width,
          y1: fromCenter.y,
          x2: to.x,
          y2: toCenter.y,
        }
      : {
          x1: from.x,
          y1: fromCenter.y,
          x2: to.x + to.width,
          y2: toCenter.y,
        };
  }

  return deltaY >= 0
    ? {
        x1: fromCenter.x,
        y1: from.y + from.height,
        x2: toCenter.x,
        y2: to.y,
      }
    : {
        x1: fromCenter.x,
        y1: from.y,
        x2: toCenter.x,
        y2: to.y + to.height,
      };
}

function edgeLabelElement(
  text: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): PageElement[] {
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  const horizontal =
    Math.abs(x2 - x1) >= Math.abs(y2 - y1);
  const labelWidth = 96;
  const label = textElement(
    truncateLabel(text, 26),
    labelWidth,
    EDGE_LABEL_SIZE,
    "center",
  );
  const left = Math.round(
    horizontal ? midX - labelWidth / 2 : midX + 8,
  );
  const top = Math.round(
    horizontal ? midY - label.height / 2 : midY - label.height / 2,
  );
  const chip = rectElement({
    x: left - 3,
    y: top - 1,
    width: labelWidth + 6,
    height: label.height + 4,
    fill: PAPER,
    stroke: PAPER,
    strokeWidth: 0,
  });

  label.x = left;
  label.y = top;

  return [chip, label];
}

function edgesFor(
  input: AddDiagramToolInput,
  boxes: Box[],
  options: { ring?: boolean; rootId?: string } = {},
): { from: string; to: string; label?: string }[] {
  const ids = new Set(boxes.map((box) => box.node.id));
  const explicit = input.edges.filter(
    (edge) => ids.has(edge.from) && ids.has(edge.to) && edge.from !== edge.to,
  );

  if (explicit.length > 0) {
    return explicit;
  }

  if (options.rootId) {
    return boxes
      .filter((box) => box.node.id !== options.rootId)
      .map((box) => ({ from: options.rootId as string, to: box.node.id }));
  }

  if (options.ring && boxes.length > 1) {
    return boxes.map((box, index) => ({
      from: box.node.id,
      to: boxes[(index + 1) % boxes.length].node.id,
    }));
  }

  return boxes.slice(0, -1).map((box, index) => ({
    from: box.node.id,
    to: boxes[index + 1].node.id,
  }));
}

function drawEdges(
  elements: PageElement[],
  edges: { from: string; to: string; label?: string }[],
  byId: Map<string, Box>,
) {
  for (const edge of edges) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);

    if (!from || !to) {
      continue;
    }

    const anchors = anchorPoints(from, to);

    elements.push(
      lineElement(
        anchors.x1,
        anchors.y1,
        anchors.x2,
        anchors.y2,
        from.color.arrow,
        2,
        "arrow",
      ),
    );

    if (edge.label?.trim()) {
      elements.push(
        ...edgeLabelElement(edge.label, anchors.x1, anchors.y1, anchors.x2, anchors.y2),
      );
    }
  }
}

function toBox(
  node: DiagramNodeInput,
  index: number,
  x: number,
  y: number,
  width = NODE_W,
  height = NODE_H,
): Box {
  return {
    node,
    color: paletteFor(node, index),
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  };
}

function contentWidth(boxes: Box[]): number {
  return boxes.length === 0
    ? 0
    : Math.max(...boxes.map((box) => box.x + box.width));
}

function contentHeight(boxes: Box[]): number {
  return boxes.length === 0
    ? 0
    : Math.max(...boxes.map((box) => box.y + box.height));
}

function flowLayout(
  input: AddDiagramToolInput,
  maxWidth: number,
): DiagramContent {
  const nodes = input.nodes;
  const count = nodes.length;
  const horizontalWidth = count * NODE_W + (count - 1) * GAP_X;
  const horizontal =
    input.direction === "horizontal" ||
    (input.direction !== "vertical" && horizontalWidth <= maxWidth);
  const boxes = nodes.map((node, index) =>
    horizontal
      ? toBox(node, index, index * (NODE_W + GAP_X), 0)
      : toBox(node, index, 0, index * (NODE_H + GAP_Y)),
  );
  const edges = edgesFor(input, boxes);
  const elements: PageElement[] = [];
  const byId = new Map(boxes.map((box) => [box.node.id, box]));

  for (const box of boxes) {
    elements.push(...nodeElements(box));
  }

  drawEdges(elements, edges, byId);

  return {
    elements,
    width: contentWidth(boxes),
    height: contentHeight(boxes),
    boxes,
    edges,
    mode: horizontal ? "horizontal" : "vertical",
  };
}

function mindmapLayout(
  input: AddDiagramToolInput,
  maxWidth: number,
): DiagramContent {
  const rootNode = input.nodes[0];
  const branches = input.nodes.slice(1);
  const rootWidth = 168;
  const rootHeight = 90;
  const radiusX = Math.max(
    150,
    Math.min(250, maxWidth / 2 - NODE_W / 2 - 4),
  );
  const radiusY = Math.max(
    150,
    branches.length > 4 ? 240 : 160,
  );
  const centerX = radiusX + NODE_W / 2;
  const centerY = radiusY + rootHeight / 2;
  const boxes: Box[] = [
    toBox(rootNode, 0, centerX - rootWidth / 2, centerY - rootHeight / 2, rootWidth, rootHeight),
  ];

  branches.forEach((node, index) => {
    const angle = (index / Math.max(1, branches.length)) * Math.PI * 2 - Math.PI / 2;
    boxes.push(
      toBox(
        node,
        index + 1,
        centerX + Math.cos(angle) * radiusX - NODE_W / 2,
        centerY + Math.sin(angle) * radiusY - NODE_H / 2,
      ),
    );
  });

  const edges = edgesFor(input, boxes, { rootId: rootNode.id });
  const elements: PageElement[] = [];
  const byId = new Map(boxes.map((box) => [box.node.id, box]));

  for (const box of boxes) {
    elements.push(...nodeElements(box));
  }

  drawEdges(elements, edges, byId);

  return {
    elements,
    width: contentWidth(boxes),
    height: contentHeight(boxes),
    boxes,
    edges,
    mode: "radial",
  };
}

function cycleLayout(
  input: AddDiagramToolInput,
  maxWidth: number,
): DiagramContent {
  const count = input.nodes.length;
  const radiusX = Math.min(
    Math.max(170, count * 52),
    Math.max(140, maxWidth / 2 - NODE_W / 2),
  );
  const radiusY = Math.max(150, count * 38);
  const centerX = radiusX + NODE_W / 2;
  const centerY = radiusY + NODE_H / 2;
  const boxes = input.nodes.map((node, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;

    return toBox(
      node,
      index,
      centerX + Math.cos(angle) * radiusX - NODE_W / 2,
      centerY + Math.sin(angle) * radiusY - NODE_H / 2,
    );
  });
  const edges = edgesFor(input, boxes, { ring: true });
  const elements: PageElement[] = [];
  const byId = new Map(boxes.map((box) => [box.node.id, box]));

  for (const box of boxes) {
    elements.push(...nodeElements(box));
  }

  drawEdges(elements, edges, byId);

  return {
    elements,
    width: contentWidth(boxes),
    height: contentHeight(boxes),
    boxes,
    edges,
    mode: "radial",
  };
}

function timelineLayout(
  input: AddDiagramToolInput,
  maxWidth: number,
): DiagramContent {
  const count = input.nodes.length;
  const spacing = Math.max(
    NODE_W + 42,
    Math.min(210, (maxWidth - NODE_W) / Math.max(1, count - 1)),
  );
  const width = NODE_W + spacing * (count - 1);
  const laneHeight = NODE_H + 54;
  const spineY = laneHeight + 14;
  const boxes = input.nodes.map((node, index) =>
    toBox(
      node,
      index,
      index * spacing,
      index % 2 === 0 ? 0 : laneHeight,
    ),
  );
  const elements: PageElement[] = [];

  elements.push(
    lineElement(
      NODE_W / 2,
      spineY,
      width - NODE_W / 2,
      spineY,
      "#94a3b8",
      2.5,
      "line",
    ),
  );

  boxes.forEach((box) => {
    const centerX = box.x + box.width / 2;
    const above = box.y < spineY;

    elements.push(
      lineElement(
        centerX,
        spineY,
        centerX,
        above ? box.y + box.height : box.y,
        box.color.arrow,
        2,
        "line",
      ),
    );
    elements.push(...nodeElements(box));
  });

  const explicit = input.edges.filter(
    (edge) =>
      input.nodes.some((node) => node.id === edge.from) &&
      input.nodes.some((node) => node.id === edge.to),
  );

  if (explicit.length > 0) {
    const byId = new Map(boxes.map((box) => [box.node.id, box]));
    drawEdges(elements, explicit, byId);
  }

  return {
    elements,
    width,
    height: Math.max(spineY + 12, contentHeight(boxes)),
    boxes,
    edges: explicit,
    mode: "horizontal",
  };
}

function comparisonLayout(
  input: AddDiagramToolInput,
  maxWidth: number,
): DiagramContent {
  const count = input.nodes.length;
  const split = Math.ceil(count / 2);
  const columnWidth = Math.min(
    NODE_W + 12,
    Math.max(120, (maxWidth - 56) / 2),
  );
  const columnGap = 44;
  const rowGap = 26;
  const leftNodes = input.nodes.slice(0, split);
  const rightNodes = input.nodes.slice(split);
  const boxes: Box[] = [];

  leftNodes.forEach((node, index) => {
    boxes.push(
      toBox(node, index, 0, index * (NODE_H + rowGap), columnWidth),
    );
  });

  rightNodes.forEach((node, index) => {
    const box = toBox(
      node,
      index + split,
      columnWidth + columnGap,
      index * (NODE_H + rowGap),
      columnWidth,
    );

    // Give each column its own palette so the two sides read as categories.
    box.color = paletteFor(
      { ...node, color: node.color ?? COLOR_CYCLE[(index + 2) % COLOR_CYCLE.length] },
      index + split,
    );
    boxes.push(box);
  });

  const height = contentHeight(boxes);
  const elements: PageElement[] = [
    lineElement(
      columnWidth + columnGap / 2,
      0,
      columnWidth + columnGap / 2,
      Math.max(height, NODE_H),
      "#cbd5e1",
      1.5,
      "line",
    ),
  ];

  for (const box of boxes) {
    elements.push(...nodeElements(box));
  }

  const explicit = input.edges.filter(
    (edge) =>
      input.nodes.some((node) => node.id === edge.from) &&
      input.nodes.some((node) => node.id === edge.to),
  );

  if (explicit.length > 0) {
    drawEdges(elements, explicit, new Map(boxes.map((box) => [box.node.id, box])));
  }

  return {
    elements,
    width: contentWidth(boxes),
    height,
    boxes,
    edges: explicit,
    mode: "grid",
  };
}

function hierarchyLayout(
  input: AddDiagramToolInput,
  maxWidth: number,
): DiagramContent {
  const nodes = input.nodes;
  const incoming = new Map<string, string>();
  const ids = new Set(nodes.map((node) => node.id));
  const explicit = input.edges.filter(
    (edge) => ids.has(edge.from) && ids.has(edge.to) && edge.from !== edge.to,
  );

  for (const edge of explicit) {
    if (!incoming.has(edge.to)) {
      incoming.set(edge.to, edge.from);
    }
  }

  const roots = nodes.filter((node) => !incoming.has(node.id));

  if (roots.length === 0) {
    roots.push(nodes[0]);
  }

  const levels: DiagramNodeInput[][] = [];
  const placed = new Set<string>();
  let frontier = roots;

  frontier.forEach((node) => placed.add(node.id));

  while (frontier.length > 0) {
    levels.push(frontier);
    const next: DiagramNodeInput[] = [];

    for (const parent of frontier) {
      for (const edge of explicit) {
        if (edge.from !== parent.id || placed.has(edge.to)) {
          continue;
        }

        const child = nodes.find((node) => node.id === edge.to);

        if (child) {
          placed.add(child.id);
          next.push(child);
        }
      }
    }

    // With no edges at all, hang every remaining node under the first level.
    if (explicit.length === 0 && levels.length === 1) {
      for (const node of nodes) {
        if (!placed.has(node.id)) {
          placed.add(node.id);
          next.push(node);
        }
      }
    }

    frontier = next;
  }

  for (const node of nodes) {
    if (!placed.has(node.id)) {
      levels.push([node]);
    }
  }

  const rowGap = 58;
  const colGap = 28;
  const boxes: Box[] = [];
  const nodeWidths = levels.map((level) =>
    Math.max(
      64,
      Math.min(
        NODE_W,
        Math.floor(
          (maxWidth - (level.length - 1) * colGap) / level.length,
        ),
      ),
    ),
  );
  const rowWidths = levels.map(
    (level, index) =>
      level.length * nodeWidths[index] + (level.length - 1) * colGap,
  );
  const width = Math.max(NODE_W, ...rowWidths);

  levels.forEach((level, levelIndex) => {
    const scaledNodeWidth = nodeWidths[levelIndex];
    const actualRowWidth = rowWidths[levelIndex];
    const startX = Math.max(0, (width - actualRowWidth) / 2);

    level.forEach((node, index) => {
      boxes.push(
        toBox(
          node,
          nodes.indexOf(node),
          startX + index * (scaledNodeWidth + colGap),
          levelIndex * (NODE_H + rowGap),
          scaledNodeWidth,
        ),
      );
    });
  });

  const elements: PageElement[] = [];
  const byId = new Map(boxes.map((box) => [box.node.id, box]));

  for (const box of boxes) {
    elements.push(...nodeElements(box));
  }

  const edges =
    explicit.length > 0
      ? explicit
      : levels.length > 1
        ? boxes
            .slice(levels[0].length)
            .map((box) => ({ from: roots[0].id, to: box.node.id }))
        : [];

  drawEdges(elements, edges, byId);

  return {
    elements,
    width,
    height: contentHeight(boxes),
    boxes,
    edges,
    mode: "grid",
  };
}

function resolveStyle(input: AddDiagramToolInput): ResolvedStyle {
  if (input.style !== "auto") {
    return input.style;
  }

  const ids = new Set(input.nodes.map((node) => node.id));
  const edges = input.edges.filter(
    (edge) => ids.has(edge.from) && ids.has(edge.to) && edge.from !== edge.to,
  );

  if (edges.length === 0) {
    return input.nodes.length >= 3 ? "mindmap" : "flow";
  }

  const outgoing = new Map<string, number>();
  const incoming = new Map<string, number>();

  for (const edge of edges) {
    outgoing.set(edge.from, (outgoing.get(edge.from) ?? 0) + 1);
    incoming.set(edge.to, (incoming.get(edge.to) ?? 0) + 1);
  }

  const ring =
    input.nodes.length >= 3 &&
    input.nodes.every(
      (node) =>
        (outgoing.get(node.id) ?? 0) === 1 &&
        (incoming.get(node.id) ?? 0) === 1,
    );

  if (ring) {
    return "cycle";
  }

  const tree =
    edges.length === input.nodes.length - 1 &&
    input.nodes.every((node) => (incoming.get(node.id) ?? 0) <= 1) &&
    [...outgoing.values()].some((count) => count >= 2);

  return tree ? "hierarchy" : "flow";
}

function layoutContent(
  style: ResolvedStyle,
  input: AddDiagramToolInput,
  maxWidth: number,
): DiagramContent {
  switch (style) {
    case "mindmap":
      return mindmapLayout(input, maxWidth);
    case "cycle":
      return cycleLayout(input, maxWidth);
    case "timeline":
      return timelineLayout(input, maxWidth);
    case "comparison":
      return comparisonLayout(input, maxWidth);
    case "hierarchy":
      return hierarchyLayout(input, maxWidth);
    case "flow":
    default:
      return flowLayout(input, maxWidth);
  }
}

function finish(elements: PageElement[]): DiagramBuild {
  const width = Math.max(
    1,
    ...elements.map((element) => element.x + element.width),
  );
  const height = Math.max(
    1,
    ...elements.map((element) => element.y + element.height),
  );

  return {
    elements: elements.map((element, index) => ({
      ...element,
      x: Math.round(element.x),
      y: Math.round(element.y),
      zIndex: index + 1,
    })),
    width: Math.ceil(width),
    height: Math.ceil(height),
  };
}

function decorate(
  content: DiagramContent,
  input: AddDiagramToolInput,
  maxWidth: number,
): PageElement[] {
  const elements: PageElement[] = [];
  const canvasWidth = Math.max(maxWidth, content.width);
  const contentX = Math.max(0, (canvasWidth - content.width) / 2);
  let cursorY = 0;

  if (input.title?.trim()) {
    const title = truncateLabel(input.title, 100);
    const bannerWidth = Math.min(
      canvasWidth,
      Math.max(230, Math.round(title.length * TITLE_SIZE * 0.56 + 72)),
    );
    const bannerX = (canvasWidth - bannerWidth) / 2;
    const titleText = textElement(title, bannerWidth - 36, TITLE_SIZE, "center");
    const bannerHeight = Math.max(
      BANNER_HEIGHT,
      titleText.height + 16,
    );
    const banner = rectElement({
      x: bannerX,
      y: 0,
      width: bannerWidth,
      height: bannerHeight,
      fill: "#ede9fe",
      stroke: "#c4b5fd",
      strokeWidth: 1.5,
    });
    const accent = rectElement({
      x: bannerX,
      y: bannerHeight - 5,
      width: bannerWidth,
      height: 5,
      fill: "#fb7185",
      stroke: "#fb7185",
      strokeWidth: 0,
    });
    const dots = ["#fb7185", "#fbbf24", "#38bdf8"].map((color, index) =>
      rectElement({
        x: canvasWidth - 34 + index * 9,
        y: 9,
        width: 7,
        height: 7,
        fill: color,
        stroke: color,
        strokeWidth: 0,
        kind: "ellipse",
      }),
    );

    titleText.x = bannerX + 18;
    titleText.y = Math.round((bannerHeight - titleText.height) / 2) - 1;
    elements.push(banner, accent, titleText, ...dots);
    cursorY = bannerHeight + BANNER_GAP;
  }

  for (const element of content.elements) {
    elements.push({
      ...element,
      x: Math.round(element.x + contentX),
      y: Math.round(element.y + cursorY),
    });
  }

  cursorY += content.height;

  const caption = input.caption?.trim();

  if (caption) {
    const captionWidth = Math.min(canvasWidth - 8, 640);
    const captionElement = textElement(
      truncateLabel(caption, 320),
      captionWidth,
      CAPTION_SIZE,
      "center",
    );

    captionElement.x = Math.round((canvasWidth - captionWidth) / 2);
    captionElement.y = Math.round(cursorY + CAPTION_GAP);
    elements.push(captionElement);
  }

  // Decorative palette chips at the bottom-left, echoing the reference
  // sketchnote's colour swatches without stealing attention from the content.
  const swatches = ["#0f766e", "#f97316", "#eab308", "#1e3a8a", "#d6c7a1"];
  const swatchY =
    cursorY + (caption ? CAPTION_GAP + 44 : 18);
  swatches.forEach((color, index) => {
    elements.push(
      rectElement({
        x: 2 + index * 14,
        y: swatchY,
        width: 10,
        height: 10,
        fill: color,
        stroke: color,
        strokeWidth: 0,
        kind: "ellipse",
      }),
    );
  });

  return elements;
}

/**
 * Builds a complete, origin-relative diagram bundle. The caller decides where
 * the bundle goes; the bundle can be scaled to fit a page without splitting it.
 */
export function buildDiagram(
  input: AddDiagramToolInput,
  maxWidth: number,
): DiagramBuild {
  const safeInput: AddDiagramToolInput = {
    ...input,
    edges: input.edges ?? [],
  };
  const style = resolveStyle(safeInput);
  const content = layoutContent(
    style,
    safeInput,
    Math.max(180, maxWidth),
  );

  return finish(decorate(content, safeInput, Math.max(180, maxWidth)));
}
