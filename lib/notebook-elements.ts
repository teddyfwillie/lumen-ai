/**
 * Shared types and helpers for the notebook page editor.
 *
 * Everything in this module is safe to import from client components: no
 * database, storage, or Node.js APIs live here.
 */

export const PAGE_WIDTH = 760;
export const PAGE_HEIGHT = 1075;

export type EditorTool =
  | "select"
  | "ai"
  | "hand"
  | "pen"
  | "pencil"
  | "highlighter"
  | "eraser"
  | "lasso"
  | "text"
  | "sticky"
  | "shape";

/** Tools that put ink on the page. */
export type StrokeTool = "pen" | "pencil" | "highlighter";

/** A relative stroke point: [x, y, pressure]. */
export type StrokePoint = [x: number, y: number, pressure: number];

/** A relative pixel-eraser hole: [x, y, radius]. */
export type StrokeErasure = [x: number, y: number, radius: number];

export type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";

export type ElementType =
  | "text"
  | "sticky"
  | "shape"
  | "stroke"
  | "image"
  | "file"
  | "table"
  | "link"
  | "code"
  | "equation"
  | "list"
  /** Short AI explanation anchored next to selected content. */
  | "quicknote";

export type ShapeKind = "rectangle" | "ellipse" | "line" | "arrow";
export type StickyColor = "amber" | "rose" | "sky" | "emerald" | "violet";
export type ListKind = "bullet" | "ordered" | "checklist";

/**
 * Faces available to text-bearing elements. `hand` is the notebook default so
 * agent notes and anything the user types read like a real notebook; the
 * toolbar can switch an element to a cleaner face when needed.
 */
export type TextFont = "hand" | "sans" | "serif" | "mono";

export const TEXT_FONTS: { id: TextFont; label: string; sample: string }[] = [
  { id: "hand", label: "Handwriting", sample: "Aa" },
  { id: "sans", label: "Sans", sample: "Aa" },
  { id: "serif", label: "Serif", sample: "Aa" },
  { id: "mono", label: "Mono", sample: "Aa" },
];

/** Explicit CSS stack for a notebook font. Safe on the server and client. */
export function textFontStack(font: TextFont | undefined): string {
  switch (font) {
    case "sans":
      return 'var(--font-sans), ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
    case "serif":
      return 'Georgia, "Times New Roman", ui-serif, serif';
    case "mono":
      return 'var(--font-geist-mono), ui-monospace, "SFMono-Regular", Menlo, monospace';
    case "hand":
    default:
      return 'var(--font-hand), "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';
  }
}

export type ElementItem = {
  id: string;
  text: string;
  checked?: boolean;
};

export type ElementData = {
  /** Text, sticky note, or code block contents. */
  text?: string;
  color?: StickyColor | string;
  shapeKind?: ShapeKind;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  /**
   * Normalized endpoints for line/arrow shapes (0–100 within the element box).
   * Diagram connectors use these to join any two anchors instead of always
   * drawing the default bottom-left → top-right diagonal.
   */
  startX?: number;
  startY?: number;
  endX?: number;
  endY?: number;
  /** Freehand ink recorded by the pen, pencil, or highlighter. */
  strokeTool?: StrokeTool;
  /** Ink colour and stroke width for a freehand stroke. */
  width?: number;
  /** Stroke points relative to the element's top-left corner. */
  points?: StrokePoint[];
  /** Pixel-eraser holes relative to the element's top-left corner. */
  erasures?: StrokeErasure[];
  /** Highlighter (and pencil) translucency, 0–1. */
  opacity?: number;
  /** Public URL for an uploaded asset or an inserted link. */
  url?: string;
  /** Object-storage key for uploaded assets. */
  key?: string;
  name?: string;
  contentType?: string;
  size?: number;
  rows?: string[][];
  items?: ElementItem[];
  listKind?: ListKind;
  language?: string;
  expression?: string;
  fontSize?: number;
  /** Pixel line height. Set for text that must sit on a templated ruling. */
  lineHeight?: number;
  align?: "left" | "center" | "right";
  /** Face used by text, sticky, and list elements. Defaults to handwriting. */
  fontFamily?: TextFont;
  /** Elements this quicknote was generated for. */
  sourceIds?: string[];
  /** Human-readable description of the quicknote's source selection. */
  sourceLabel?: string;
};

export type PageElement = {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  rotation: number;
  data: ElementData;
};

export type PageElementsMap = Record<string, PageElement[]>;

export const ELEMENT_TYPES: ElementType[] = [
  "text",
  "sticky",
  "shape",
  "stroke",
  "image",
  "file",
  "table",
  "link",
  "code",
  "equation",
  "list",
  "quicknote",
];

export const SHAPE_KINDS: { id: ShapeKind; label: string }[] = [
  { id: "rectangle", label: "Rectangle" },
  { id: "ellipse", label: "Ellipse" },
  { id: "line", label: "Line" },
  { id: "arrow", label: "Arrow" },
];

export const STICKY_COLORS: {
  id: StickyColor;
  label: string;
  surface: string;
  border: string;
  text: string;
  dot: string;
  hex: string;
}[] = [
  {
    id: "amber",
    label: "Sunshine",
    surface: "bg-amber-100",
    border: "border-amber-200",
    text: "text-amber-950",
    dot: "bg-amber-300",
    hex: "#fef3c7",
  },
  {
    id: "rose",
    label: "Rose",
    surface: "bg-rose-100",
    border: "border-rose-200",
    text: "text-rose-950",
    dot: "bg-rose-300",
    hex: "#ffe4e6",
  },
  {
    id: "sky",
    label: "Sky",
    surface: "bg-sky-100",
    border: "border-sky-200",
    text: "text-sky-950",
    dot: "bg-sky-300",
    hex: "#e0f2fe",
  },
  {
    id: "emerald",
    label: "Mint",
    surface: "bg-emerald-100",
    border: "border-emerald-200",
    text: "text-emerald-950",
    dot: "bg-emerald-300",
    hex: "#d1fae5",
  },
  {
    id: "violet",
    label: "Lavender",
    surface: "bg-violet-100",
    border: "border-violet-200",
    text: "text-violet-950",
    dot: "bg-violet-300",
    hex: "#ede9fe",
  },
];

export const LIST_KINDS: { id: ListKind; label: string }[] = [
  { id: "bullet", label: "Bulleted list" },
  { id: "ordered", label: "Numbered list" },
  { id: "checklist", label: "Checklist" },
];

export const ELEMENT_TYPE_LABELS: Record<ElementType, string> = {
  text: "Text",
  sticky: "Sticky note",
  shape: "Shape",
  stroke: "Ink stroke",
  image: "Image",
  file: "File",
  table: "Table",
  link: "Link",
  code: "Code block",
  equation: "Equation",
  list: "List",
  quicknote: "AI quicknote",
};

const DEFAULT_SIZES: Record<ElementType, { width: number; height: number }> = {
  text: { width: 280, height: 64 },
  sticky: { width: 220, height: 200 },
  shape: { width: 180, height: 120 },
  stroke: { width: 120, height: 80 },
  image: { width: 420, height: 280 },
  file: { width: 340, height: 92 },
  table: { width: 440, height: 200 },
  link: { width: 460, height: 260 },
  code: { width: 460, height: 190 },
  equation: { width: 400, height: 140 },
  list: { width: 320, height: 160 },
  quicknote: { width: 300, height: 140 },
};

const MIN_SIZES: Record<ElementType, { width: number; height: number }> = {
  text: { width: 80, height: 32 },
  sticky: { width: 120, height: 100 },
  shape: { width: 24, height: 24 },
  stroke: { width: 8, height: 8 },
  image: { width: 64, height: 48 },
  file: { width: 220, height: 64 },
  table: { width: 240, height: 80 },
  link: { width: 260, height: 140 },
  code: { width: 240, height: 100 },
  equation: { width: 180, height: 80 },
  list: { width: 200, height: 80 },
  quicknote: { width: 200, height: 84 },
};

export function newElementId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `el-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function getElementMinSize(type: ElementType): {
  width: number;
  height: number;
} {
  return MIN_SIZES[type];
}

function defaultData(type: ElementType): ElementData {
  switch (type) {
    case "text":
      return { text: "", fontSize: 18, align: "left", fontFamily: "hand" };
    case "sticky":
      return { text: "", color: "amber", fontFamily: "hand" };
    case "shape":
      return {
        shapeKind: "rectangle",
        fill: "transparent",
        stroke: "#7c3aed",
        strokeWidth: 2,
      };
    case "stroke":
      return {
        strokeTool: "pen",
        color: "#1e293b",
        width: 3,
        opacity: 1,
        points: [],
        erasures: [],
      };
    case "image":
      return { url: "", name: "Image" };
    case "file":
      return { url: "", name: "File", size: 0 };
    case "table":
      return {
        rows: [
          ["", "", ""],
          ["", "", ""],
          ["", "", ""],
        ],
      };
    case "link":
      return { url: "" };
    case "code":
      return {
        text: "",
        language: "ts",
      };
    case "equation":
      return { expression: "E = mc^2" };
    case "list":
      return {
        listKind: "bullet",
        fontFamily: "hand",
        items: [
          { id: newElementId(), text: "", checked: false },
          { id: newElementId(), text: "", checked: false },
          { id: newElementId(), text: "", checked: false },
        ],
      };
    case "quicknote":
      return { text: "", fontFamily: "sans", sourceIds: [] };
    default:
      return {};
  }
}

export function createPageElement(
  type: ElementType,
  overrides: Partial<Omit<PageElement, "type" | "data">> & {
    data?: ElementData;
  } = {},
): PageElement {
  const size = DEFAULT_SIZES[type];
  const min = MIN_SIZES[type];

  return {
    id: overrides.id ?? newElementId(),
    type,
    x: Math.max(0, overrides.x ?? 0),
    y: Math.max(0, overrides.y ?? 0),
    width: Math.max(min.width, overrides.width ?? size.width),
    height: Math.max(min.height, overrides.height ?? size.height),
    zIndex: overrides.zIndex ?? 1,
    rotation: overrides.rotation ?? 0,
    data: { ...defaultData(type), ...overrides.data },
  };
}

export function clampElementToPage(element: PageElement): PageElement {
  const min = MIN_SIZES[element.type];
  const minHeight =
    element.type === "text" && element.data.lineHeight
      ? Math.min(min.height, Math.max(4, element.data.lineHeight))
      : min.height;
  const width = clamp(element.width, min.width, PAGE_WIDTH);
  const height = clamp(element.height, minHeight, PAGE_HEIGHT);

  return {
    ...element,
    width,
    height,
    x: clamp(element.x, 0, Math.max(0, PAGE_WIDTH - width)),
    y: clamp(element.y, 0, Math.max(0, PAGE_HEIGHT - height)),
  };
}

export function duplicateElements(
  elements: PageElement[],
  options: { offsetX?: number; offsetY?: number; topZ?: number } = {},
): PageElement[] {
  const offsetX = options.offsetX ?? 28;
  const offsetY = options.offsetY ?? 28;
  const topZ =
    options.topZ ??
    elements.reduce((max, element) => Math.max(max, element.zIndex), 0);

  return elements.map((element, index) =>
    clampElementToPage({
      ...element,
      id: newElementId(),
      x: element.x + offsetX,
      y: element.y + offsetY,
      zIndex: topZ + index + 1,
      data: structuredCloneSafe(element.data),
    }),
  );
}

function structuredCloneSafe(data: ElementData): ElementData {
  if (typeof structuredClone === "function") {
    return structuredClone(data);
  }

  return JSON.parse(JSON.stringify(data)) as ElementData;
}

export function rectsIntersect(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) {
    return "0 KB";
  }

  const units = ["B", "KB", "MB", "GB"];
  const exponent = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024)),
  );
  const value = bytes / 1024 ** exponent;

  return `${value >= 10 || exponent === 0 ? Math.round(value) : value.toFixed(1)} ${units[exponent]}`;
}

/** Only http(s) URLs are ever handed to anchors or image sources. */
export function safeHttpUrl(value: string | undefined): string | null {
  if (!value) {
    return null;
  }

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

export function normalizeLinkInput(value: string): string | null {
  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  const candidate = /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  return safeHttpUrl(candidate);
}

export type LinkPreview =
  | { kind: "youtube"; id: string; url: string }
  | { kind: "vimeo"; id: string; url: string }
  | { kind: "image"; url: string }
  | { kind: "video"; url: string }
  | { kind: "link"; url: string; host: string; label: string };

export function getLinkPreview(value: string | undefined): LinkPreview | null {
  const url = safeHttpUrl(value);

  if (!url) {
    return null;
  }

  const parsed = new URL(url);
  const host = parsed.hostname.replace(/^www\./, "");
  const path = parsed.pathname;

  if (host === "youtu.be") {
    const id = path.split("/").filter(Boolean)[0];

    if (id) {
      return { kind: "youtube", id, url };
    }
  }

  if (host.endsWith("youtube.com")) {
    const id =
      parsed.searchParams.get("v") ??
      path.match(/\/(?:shorts|embed|live)\/([^/?#]+)/)?.[1];

    if (id) {
      return { kind: "youtube", id, url };
    }
  }

  if (host.endsWith("vimeo.com")) {
    const id = path.split("/").filter(Boolean)[0];

    if (id && /^\d+$/.test(id)) {
      return { kind: "vimeo", id, url };
    }
  }

  if (/\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(path)) {
    return { kind: "image", url };
  }

  if (/\.(mp4|webm|ogv|mov)$/i.test(path)) {
    return { kind: "video", url };
  }

  const lastSegment = decodeURIComponent(
    path.split("/").filter(Boolean).pop() ?? "",
  )
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/[-_]+/g, " ")
    .trim();

  return {
    kind: "link",
    url,
    host,
    label: lastSegment || host,
  };
}

export function getYoutubeThumbnail(id: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
}

export function getVimeoThumbnail(id: string): string {
  return `https://vumbnail.com/${encodeURIComponent(id)}.jpg`;
}

export function getFaviconUrl(host: string): string {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
}
