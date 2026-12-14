/**
 * Turns agent output (markdown or structured tool input) into notebook page
 * elements, and places every new element in the first free area of the page.
 *
 * Nothing in this module talks to the database or the network, so it can run
 * in the client during a streaming response.
 */

import {
  clamp,
  createPageElement,
  newElementId,
  normalizeLinkInput,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  rectsIntersect,
  type ElementData,
  type ElementItem,
  type ElementType,
  type ListKind,
  type PageElement,
  type TextFont,
} from "@/lib/notebook-elements";
import type {
  AddElementToolInput,
  UpdateElementToolInput,
} from "@/lib/notebooks/elements";
import {
  findTemplateSection,
  getAgentTemplateLayout,
  getSectionText,
  getTemplateSection,
  type AgentTemplateLayout,
  type AgentTemplateSection,
  type AgentTemplateZone,
} from "@/lib/notebooks/template-layout";

const DEFAULT_MARGIN = 28;
const DEFAULT_GAP = 14;
const SCAN_STEP = 8;
const MAX_BLOCKS = 28;

export type MarkdownListEntry = {
  text: string;
  checked?: boolean;
};

export type MarkdownBlock =
  | { kind: "heading"; level: number; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "quote"; text: string }
  | { kind: "list"; listKind: ListKind; items: MarkdownListEntry[] }
  | { kind: "table"; rows: string[][] }
  | { kind: "code"; language: string; text: string }
  | { kind: "equation"; expression: string };

export type PlacementOptions = {
  /** Elements already on the page, including anything staged earlier. */
  existing: PageElement[];
  startY?: number;
  margin?: number;
  gap?: number;
  /** Restrict placement to a template writing region. */
  bounds?: AgentTemplateZone;
  /** Vertical scan step. Ruled pages pass the ruling spacing (28px). */
  yStep?: number;
};

export type BuildElementsResult = {
  elements: PageElement[];
  /** Template section id for each placed element, keyed by element id. */
  sections: Record<string, string>;
  /** True when the page ran out of room or the block limit was reached. */
  truncated: boolean;
};

export type StageElementsResult =
  | { ok: true; elements: PageElement[]; truncated: boolean }
  | { ok: false; error: string };

function nextZIndex(elements: PageElement[]): number {
  return elements.reduce((max, element) => Math.max(max, element.zIndex), 0) + 1;
}

/**
 * Finds the first free rectangle inside an optional template region. The scan
 * starts at the top and walks downward, trying the left edge and centred
 * column first so additions look intentional rather than pushed into a corner.
 */
export function findFreeSpace(
  existing: PageElement[],
  width: number,
  height: number,
  options: Omit<PlacementOptions, "existing"> = {},
): { x: number; y: number; width: number; height: number } | null {
  const margin = options.margin ?? DEFAULT_MARGIN;
  const gap = options.gap ?? DEFAULT_GAP;
  const bounds = options.bounds ?? {
    x: margin,
    y: margin,
    width: PAGE_WIDTH - margin * 2,
    height: PAGE_HEIGHT - margin * 2,
  };
  const minX = clamp(bounds.x, 0, PAGE_WIDTH);
  const minY = clamp(bounds.y, 0, PAGE_HEIGHT);
  const maxWidth = clamp(bounds.width, 24, PAGE_WIDTH - minX);
  const maxHeight = clamp(bounds.height, 24, PAGE_HEIGHT - minY);
  const w = Math.min(Math.max(24, width), maxWidth);
  const h = Math.min(Math.max(24, height), maxHeight);
  const firstY = clamp(options.startY ?? minY, minY, minY + maxHeight);
  const maxY = minY + maxHeight - h;
  const maxX = minX + maxWidth - w;

  if (maxY < firstY) {
    return null;
  }

  const obstacles = existing
    .filter((element) => element.width > 0 && element.height > 0)
    .map((element) => ({
      x: element.x - gap,
      y: element.y - gap,
      width: element.width + gap * 2,
      height: element.height + gap * 2,
    }));

  const centeredX = Math.round(minX + (maxWidth - w) / 2);
  const preferredX = [minX, centeredX, maxX].filter(
    (x) => x >= minX && x <= maxX,
  );

  const xCandidates = [...new Set(preferredX)];

  for (let x = minX; x <= maxX; x += SCAN_STEP) {
    if (!xCandidates.includes(x)) {
      xCandidates.push(x);
    }
  }

  const yStep = Math.max(1, options.yStep ?? SCAN_STEP);

  for (let y = firstY; y <= maxY; y += yStep) {
    for (const x of xCandidates) {
      const candidate = { x, y, width: w, height: h };

      if (
        !obstacles.some((obstacle) => rectsIntersect(candidate, obstacle))
      ) {
        return candidate;
      }
    }
  }

  return null;
}

/** Places one element in free space without re-expanding it past the region. */
export function fitElementToSpot(
  element: PageElement,
  spot: { x: number; y: number; width: number; height: number },
  zIndex: number,
): PageElement {
  const width = clamp(spot.width, 4, PAGE_WIDTH);
  const height = clamp(spot.height, 4, PAGE_HEIGHT);

  return {
    ...element,
    x: clamp(spot.x, 0, PAGE_WIDTH - width),
    y: clamp(spot.y, 0, PAGE_HEIGHT - height),
    width,
    height,
    zIndex,
  };
}

/** Places one element in free space and clamps it to the page bounds. */
export function placeElement(
  existing: PageElement[],
  element: PageElement,
  options: Omit<PlacementOptions, "existing"> = {},
): PageElement | null {
  const spot = findFreeSpace(existing, element.width, element.height, options);

  if (!spot) {
    return null;
  }

  return fitElementToSpot(element, spot, nextZIndex(existing));
}

function estimateTextHeight(
  text: string,
  width: number,
  fontSize: number,
  lineHeight?: number,
) {
  const usable = Math.max(40, width - 16);
  const charsPerLine = Math.max(8, Math.floor(usable / (fontSize * 0.58)));
  let lines = 0;

  for (const part of text.split("\n")) {
    lines += Math.max(1, Math.ceil(part.length / charsPerLine));
  }

  if (lineHeight) {
    return clamp(Math.round(lines * lineHeight), lineHeight, 480);
  }

  return clamp(Math.round(lines * fontSize * 1.45 + 22), 40, 480);
}

const HEADING_FONT_SIZES = [0, 28, 24, 21, 18, 16, 16];

function stripInlineMarkdown(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => stripInlineMarkdown(cell));
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();

  return (
    trimmed.includes("|") &&
    /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(trimmed)
  );
}

function isTableStart(lines: string[], index: number): boolean {
  if (index + 1 >= lines.length) {
    return false;
  }

  return lines[index].includes("|") && isTableSeparator(lines[index + 1]);
}

/**
 * A deliberately small markdown parser. It covers the blocks the agent is
 * instructed to produce: headings, paragraphs, lists, tables, code fences,
 * block quotes, and display equations.
 */
export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = line.match(/^```([\w+#.-]*)\s*$/);

    if (fence) {
      const language = fence[1] || "text";
      const body: string[] = [];
      index += 1;

      while (index < lines.length && !/^```/.test(lines[index])) {
        body.push(lines[index]);
        index += 1;
      }

      if (index < lines.length) {
        index += 1;
      }

      blocks.push({ kind: "code", language, text: body.join("\n") });
      continue;
    }

    if (/^\s*\$\$/.test(line)) {
      const body: string[] = [];
      const first = line.replace(/^\s*\$\$/, "");

      if (first.replace(/\$\$.*$/, "").trim()) {
        body.push(first.replace(/\$\$.*$/, "").trim());
      }

      if (first.includes("$$") && first.indexOf("$$") > 0) {
        blocks.push({ kind: "equation", expression: first.split("$$")[0] });
        index += 1;
        continue;
      }

      index += 1;

      while (index < lines.length && !/\$\$/.test(lines[index])) {
        body.push(lines[index]);
        index += 1;
      }

      if (index < lines.length) {
        const tail = lines[index].split("$$")[0];

        if (tail.trim()) {
          body.push(tail);
        }

        index += 1;
      }

      blocks.push({ kind: "equation", expression: body.join("\n").trim() });
      continue;
    }

    if (/^\s*\\\[/.test(line)) {
      const body: string[] = [];
      const first = line.replace(/^\s*\\\[/, "");

      if (first.trim()) {
        body.push(first.replace(/\\\].*$/, "").trim());
      }

      index += 1;

      while (index < lines.length && !/\\\]/.test(lines[index])) {
        body.push(lines[index]);
        index += 1;
      }

      if (index < lines.length) {
        const tail = lines[index].replace(/\\\].*$/, "");

        if (tail.trim()) {
          body.push(tail);
        }

        index += 1;
      }

      blocks.push({ kind: "equation", expression: body.join("\n").trim() });
      continue;
    }

    if (isTableStart(lines, index)) {
      const rows: string[][] = [splitTableRow(line)];
      index += 2;

      while (
        index < lines.length &&
        lines[index].includes("|") &&
        lines[index].trim()
      ) {
        rows.push(splitTableRow(lines[index]));
        index += 1;
      }

      blocks.push({ kind: "table", rows });
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/);

    if (heading) {
      blocks.push({
        kind: "heading",
        level: heading[1].length,
        text: stripInlineMarkdown(heading[2].replace(/\s+#+\s*$/, "")),
      });
      index += 1;
      continue;
    }

    if (/^\s*>/.test(line)) {
      const body: string[] = [];

      while (index < lines.length && /^\s*>/.test(lines[index])) {
        body.push(stripInlineMarkdown(lines[index].replace(/^\s*>\s?/, "")));
        index += 1;
      }

      blocks.push({ kind: "quote", text: body.join("\n") });
      continue;
    }

    const listItem = line.match(/^\s*([-*+]|\d+[.)])\s+(.*)$/);

    if (listItem) {
      const items: MarkdownListEntry[] = [];
      let checklist = false;
      let ordered = /^\d/.test(listItem[1]);

      while (index < lines.length) {
        const match = lines[index].match(/^\s*([-*+]|\d+[.)])\s+(.*)$/);

        if (!match) {
          break;
        }

        const text = match[2];
        const check = text.match(/^\[([ xX])\]\s+(.*)$/);
        const checked = Boolean(check && check[1].toLowerCase() === "x");

        if (check) {
          checklist = true;
        }

        ordered = ordered || /^\d/.test(match[1]);
        items.push({
          text: stripInlineMarkdown(check ? check[2] : text),
          checked,
        });
        index += 1;
      }

      blocks.push({
        kind: "list",
        listKind: checklist ? "checklist" : ordered ? "ordered" : "bullet",
        items,
      });
      continue;
    }

    // Paragraph: consume until a blank line or the start of another block.
    const body: string[] = [];

    while (index < lines.length) {
      const current = lines[index];

      if (
        !current.trim() ||
        /^```/.test(current) ||
        /^\s*\$\$/.test(current) ||
        /^\s*\\\[/.test(current) ||
        /^(#{1,6})\s+/.test(current) ||
        /^\s*>/.test(current) ||
        /^\s*([-*+]|\d+[.)])\s+/.test(current) ||
        isTableStart(lines, index)
      ) {
        break;
      }

      body.push(stripInlineMarkdown(current));
      index += 1;
    }

    if (body.join("\n").trim()) {
      blocks.push({ kind: "paragraph", text: body.join("\n") });
    }
  }

  return blocks;
}

function chunkText(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) {
    return [text];
  }

  const sentences = text.match(/[^.!?\n]+[.!?]+|[^.!?\n]+$/g) ?? [text];
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    const candidate = current ? `${current} ${sentence.trim()}` : sentence.trim();

    if (candidate.length > maxChars && current) {
      chunks.push(current);
      current = sentence.trim();
    } else {
      current = candidate;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks.length > 0 ? chunks : [text.slice(0, maxChars)];
}

function textElement(
  text: string,
  options: {
    fontSize?: number;
    lineHeight?: number;
    width?: number;
    align?: ElementData["align"];
    fontFamily?: TextFont;
  } = {},
): PageElement {
  const fontSize = options.fontSize ?? 16;
  const width = options.width ?? 520;
  const lineHeight = options.lineHeight;
  const height = estimateTextHeight(text, width, fontSize, lineHeight);
  const element = createPageElement("text", {
    width,
    height,
    data: {
      text,
      fontSize,
      ...(lineHeight ? { lineHeight } : {}),
      align: options.align ?? "left",
      fontFamily: options.fontFamily ?? "hand",
    },
  });

  // Ruled text must be allowed to be shorter than the editor's minimum text
  // height, otherwise a single line is padded and drifts off the ruling.
  return lineHeight ? { ...element, height } : element;
}

function listElement(
  items: MarkdownListEntry[],
  listKind: ListKind,
  width = 480,
  fontFamily: TextFont = "hand",
): PageElement {
  const normalized: ElementItem[] = items
    .map((item) => ({ ...item, text: item.text.trim() }))
    .filter((item) => item.text)
    .map((item) => ({
      id: newElementId(),
      text: item.text,
      checked: Boolean(item.checked),
    }));

  const usable = Math.max(80, width - 24);
  const charsPerLine = Math.max(8, Math.floor(usable / (13 * 0.58)));
  const lineCount = normalized.reduce(
    (total, item) =>
      total + Math.max(1, Math.ceil(item.text.length / charsPerLine)),
    0,
  );

  return createPageElement("list", {
    width,
    height: clamp(36 + lineCount * 30, 84, 440),
    data: { items: normalized, listKind, fontFamily },
  });
}

function tableElement(rows: string[][], maxWidth = 620): PageElement | null {
  if (rows.length < 2) {
    return null;
  }

  const columnCount = Math.max(...rows.map((row) => row.length));

  if (columnCount === 0) {
    return null;
  }

  const normalized = rows
    .slice(0, 14)
    .map((row) => Array.from({ length: columnCount }, (_, index) => row[index] ?? ""));

  return createPageElement("table", {
    width: Math.min(maxWidth, clamp(columnCount * 138, 260, 620)),
    height: clamp(44 + normalized.length * 36, 84, 480),
    data: { rows: normalized },
  });
}

function codeElement(text: string, language: string, width = 520): PageElement {
  const lines = text.split("\n").length;

  return createPageElement("code", {
    width,
    height: clamp(64 + lines * 20, 120, 460),
    data: { text, language: language || "text" },
  });
}

function equationElement(expression: string, width = 480): PageElement {
  return createPageElement("equation", {
    width,
    height: 120,
    data: { expression },
  });
}

function textWidthFor(
  layout: AgentTemplateLayout,
  section: AgentTemplateSection,
): number {
  const text = getSectionText(layout, section);

  return Math.min(section.zone.width, text.maxWidth ?? section.zone.width);
}

function maxCharsFor(
  width: number,
  fontSize: number,
  lineHeight?: number,
): number {
  const charsPerLine = Math.max(
    10,
    Math.floor((width - 20) / (fontSize * 0.58)),
  );

  // Keep a paragraph together instead of turning every sentence into its own
  // block with a blank ruled line between. The conservative line estimate in
  // `estimateTextHeight` leaves room when a paragraph wraps to fewer lines.
  return clamp(charsPerLine * (lineHeight ? 8 : 6), 100, 900);
}

function sectionPlacement(
  layout: AgentTemplateLayout,
  sectionId: string,
  startY?: number,
): Omit<PlacementOptions, "existing"> {
  const section = getTemplateSection(layout, sectionId);
  const text = getSectionText(layout, section);

  return {
    bounds: section.zone,
    gap: section.gap ?? layout.gap,
    yStep: text.spacing ?? text.lineHeight,
    startY,
  };
}

const SCHEDULE_TIME_PATTERN =
  /^\s*(?:[•\-*]\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:[—–:-]\s*|\s+)(.+)$/i;

/**
 * Reads an hour-prefixed schedule line so it can be snapped to the printed
 * hour row. The printed hour label is already on the template, so the time is
 * removed from the text that is written on the page.
 */
function parseScheduleTime(
  text: string,
): { hour: number; task: string } | null {
  const match = text.match(SCHEDULE_TIME_PATTERN);

  if (!match) {
    return null;
  }

  let hour = Number(match[1]);
  const minute = Number(match[2] ?? "0");
  const meridiem = match[3]?.toLowerCase();
  const task = match[4]?.trim();

  if (!Number.isFinite(hour) || !Number.isFinite(minute) || !task) {
    return null;
  }

  if (meridiem === "pm" && hour < 12) {
    hour += 12;
  }

  if (meridiem === "am" && hour === 12) {
    hour = 0;
  }

  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }

  return { hour: hour + minute / 60, task };
}

function elementsForBlock(
  block: MarkdownBlock,
  layout: AgentTemplateLayout,
  section: AgentTemplateSection,
): PageElement[] {
  const text = getSectionText(layout, section);
  const width = textWidthFor(layout, section);
  const fontSize = text.fontSize;
  const lineHeight = text.lineHeight;

  switch (block.kind) {
    case "heading": {
      const headingSize = lineHeight
        ? fontSize
        : (HEADING_FONT_SIZES[block.level] ?? 18);
      const headingWidth = lineHeight
        ? width
        : Math.min(
            width,
            clamp(Math.round(block.text.length * headingSize * 0.6 + 40), 180, 600),
          );

      return [
        textElement(block.text, {
          fontSize: headingSize,
          lineHeight,
          width: headingWidth,
        }),
      ];
    }

    case "paragraph":
      return chunkText(
        block.text,
        maxCharsFor(width, fontSize, lineHeight),
      ).map((chunk) =>
        textElement(chunk, { fontSize, lineHeight, width }),
      );

    case "quote":
      return chunkText(
        `❝ ${block.text}`,
        maxCharsFor(width, fontSize, lineHeight),
      ).map((chunk) =>
        textElement(chunk, {
          fontSize: lineHeight ? fontSize : Math.min(fontSize, 15),
          lineHeight,
          width,
        }),
      );

    case "list": {
      // Ruled and grid pages read best as text lines, not as a floating list
      // panel. Prefixing each item keeps the ruling intact.
      if (lineHeight) {
        const chunks: { items: MarkdownListEntry[]; offset: number }[] = [];

        for (let index = 0; index < block.items.length; index += 8) {
          chunks.push({
            items: block.items.slice(index, index + 8),
            offset: index,
          });
        }

        return chunks.map(({ items, offset }) => {
          const text = items
            .map((item, index) => {
              const prefix = section.plainList
                ? ""
                : block.listKind === "ordered"
                  ? `${offset + index + 1}. `
                  : block.listKind === "checklist"
                    ? item.checked
                      ? "✓ "
                      : "☐ "
                    : "• ";

              return `${prefix}${item.text}`;
            })
            .join("\n");

          return textElement(text, { fontSize, lineHeight, width });
        });
      }

      const chunks: MarkdownListEntry[][] = [];

      for (let index = 0; index < block.items.length; index += 12) {
        chunks.push(block.items.slice(index, index + 12));
      }

      return chunks.map((items) =>
        listElement(items, block.listKind, width),
      );
    }

    case "table": {
      const element = tableElement(block.rows, width);
      return element ? [element] : [];
    }

    case "code":
      return [codeElement(block.text, block.language, width)];

    case "equation":
      return block.expression ? [equationElement(block.expression, width)] : [];

    default:
      return [];
  }
}

/**
 * One unplaced group of elements. A block is the unit of pagination: notes move
 * to a new page between blocks, and diagrams are a single block so they are
 * never cut in half.
 */
export type ContentBlock = {
  section: string;
  elements: PageElement[];
  width: number;
  height: number;
  kind: "markdown" | "diagram" | "element" | "selection";
  /**
   * `section` pins the block to the section's top-left instead of free space.
   * Timed planner rows rely on this: their y offsets already match the printed
   * hour rows, so the block must not be shifted by the free-space scan.
   */
  anchor?: "section";
};

export function makeContentBlock(
  section: string,
  elements: PageElement[],
  kind: ContentBlock["kind"],
): ContentBlock {
  const width = Math.max(
    1,
    ...elements.map((element) => element.x + element.width),
  );
  const height = Math.max(
    1,
    ...elements.map((element) => element.y + element.height),
  );

  return {
    section,
    elements,
    width: Math.ceil(width),
    height: Math.ceil(height),
    kind,
  };
}

/**
 * Timed schedule lines snap to the printed hour rows, so they are built as one
 * block whose element y-offsets are measured from the section top.
 */
function scheduleRowElements(
  block: MarkdownBlock,
  layout: AgentTemplateLayout,
  section: AgentTemplateSection,
): PageElement[] | null {
  if (block.kind !== "list" || !section.timeRows) {
    return null;
  }

  const text = getSectionText(layout, section);
  const width = textWidthFor(layout, section);
  const rowCount = Math.floor(section.zone.height / section.timeRows.step);
  const elements: PageElement[] = [];

  for (const item of block.items) {
    const parsed = parseScheduleTime(item.text);

    if (!parsed) {
      return null;
    }

    const row = Math.floor(parsed.hour) - section.timeRows.startHour;

    if (row < 0 || row >= rowCount) {
      return null;
    }

    const element = textElement(parsed.task, {
      fontSize: text.fontSize,
      lineHeight: text.lineHeight,
      width,
    });

    element.x = 0;
    element.y = Math.round(row * section.timeRows.step);
    elements.push(element);
  }

  return elements;
}

/**
 * Parses markdown into ordered blocks without placing them. The paginator owns
 * page selection, so this can continue content onto as many pages as needed.
 */
export function buildContentBlocks(
  markdown: string,
  options: {
    layout?: AgentTemplateLayout;
    section?: string | null;
    maxBlocks?: number;
    fontFamily?: TextFont;
  } = {},
): { blocks: ContentBlock[]; truncated: boolean } {
  const layout = options.layout ?? getAgentTemplateLayout("blank");
  let currentSection = getTemplateSection(layout, options.section).id;
  const maxBlocks = options.maxBlocks ?? MAX_BLOCKS;
  const parsed = parseMarkdownBlocks(markdown);
  const limited = parsed.slice(0, maxBlocks);
  const truncated = parsed.length > maxBlocks;
  const blocks: ContentBlock[] = [];

  for (const block of limited) {
    if (block.kind === "heading" && layout.sections.length > 1) {
      const matched = findTemplateSection(layout, block.text);

      if (matched) {
        currentSection = matched.id;
        continue;
      }
    }

    const section = getTemplateSection(layout, currentSection);
    const scheduled = scheduleRowElements(block, layout, section);

    if (scheduled && scheduled.length > 0) {
      const block = makeContentBlock(currentSection, scheduled, "markdown");
      block.anchor = "section";
      blocks.push(block);
      continue;
    }

    for (const element of elementsForBlock(block, layout, section)) {
      if (options.fontFamily && element.type === "text") {
        element.data.fontFamily = options.fontFamily;
      }

      blocks.push(makeContentBlock(currentSection, [element], "markdown"));
    }
  }

  return { blocks, truncated };
}

/** Converts markdown into elements and places them in free space. */
export function buildElementsFromMarkdown(
  markdown: string,
  options: PlacementOptions & {
    maxBlocks?: number;
    layout?: AgentTemplateLayout;
    section?: string;
  },
): BuildElementsResult {
  const layout = options.layout ?? getAgentTemplateLayout("blank");
  let currentSection = getTemplateSection(layout, options.section).id;
  const blocks = parseMarkdownBlocks(markdown).slice(
    0,
    options.maxBlocks ?? MAX_BLOCKS,
  );
  const placed: PageElement[] = [];
  const sections: Record<string, string> = {};
  const occupied = [...options.existing];
  let truncated = blocks.length >= (options.maxBlocks ?? MAX_BLOCKS);
  let startY = options.startY;

  for (const block of blocks) {
    // A heading that names a template section acts as a routing marker. The
    // template already prints that label, so the heading itself is dropped.
    if (block.kind === "heading" && layout.sections.length > 1) {
      const matched = findTemplateSection(layout, block.text);

      if (matched) {
        currentSection = matched.id;
        continue;
      }
    }

    const section = getTemplateSection(layout, currentSection);

    // A time-prefixed schedule list is placed on the matching printed hour
    // row instead of being stacked into one block at the top of the section.
    if (block.kind === "list" && section.timeRows) {
      const text = getSectionText(layout, section);
      const width = textWidthFor(layout, section);
      const rowCount = Math.floor(
        section.zone.height / section.timeRows.step,
      );
      const scratch = [...occupied];
      const created: PageElement[] = [];
      let allTimed = true;

      for (const item of block.items) {
        const parsed = parseScheduleTime(item.text);

        if (!parsed) {
          allTimed = false;
          break;
        }

        const row = Math.floor(parsed.hour) - section.timeRows.startHour;

        if (row < 0 || row >= rowCount) {
          allTimed = false;
          break;
        }

        const element = textElement(parsed.task, {
          fontSize: text.fontSize,
          lineHeight: text.lineHeight,
          width,
        });
        const next = placeElement(scratch, element, {
          ...sectionPlacement(layout, currentSection),
          startY:
            section.timeRows.startY + row * section.timeRows.step,
        });

        if (!next) {
          truncated = true;
          continue;
        }

        scratch.push(next);
        created.push(next);
      }

      if (allTimed) {
        occupied.push(...created);

        for (const next of created) {
          placed.push(next);
          sections[next.id] = currentSection;
        }

        startY = undefined;
        continue;
      }
    }

    for (const element of elementsForBlock(block, layout, section)) {
      const next = placeElement(
        occupied,
        element,
        sectionPlacement(layout, currentSection, startY),
      );

      if (!next) {
        truncated = true;
        continue;
      }

      placed.push(next);
      sections[next.id] = currentSection;
      occupied.push(next);
      startY = undefined;
    }
  }

  return { elements: placed, sections, truncated };
}

/** Builds one element from an agent tool call, in free space. */
export function elementFromToolInput(
  input: AddElementToolInput,
  options: PlacementOptions & {
    layout?: AgentTemplateLayout;
    section?: string;
  },
): PageElement | null {
  const { existing } = options;
  const layout = options.layout ?? getAgentTemplateLayout("blank");
  const sectionId = getTemplateSection(
    layout,
    options.section ?? input.section,
  ).id;
  const section = getTemplateSection(layout, sectionId);
  const sectionText = getSectionText(layout, section);
  const maxWidth = textWidthFor(layout, section);
  const lineHeight = sectionText.lineHeight;
  const timedText =
    input.type === "text" && section.timeRows
      ? parseScheduleTime(input.text ?? "")
      : null;
  let element: PageElement | null = null;

  switch (input.type) {
    case "text": {
      const text = (timedText?.task ?? input.text)?.trim();

      if (!text) {
        return null;
      }

      const fontSize = lineHeight
        ? sectionText.fontSize
        : input.headingLevel !== undefined
          ? (HEADING_FONT_SIZES[input.headingLevel] ?? 18)
          : (input.fontSize ?? 16);

      element = textElement(text, {
        fontSize,
        lineHeight,
        width: maxWidth,
        align: input.align,
      });
      break;
    }

    case "sticky": {
      const text = input.text?.trim() ?? "";

      element = createPageElement("sticky", {
        width: Math.min(240, maxWidth),
        height: 200,
        data: { text, color: input.color ?? "amber" },
      });
      break;
    }

    case "shape":
      element = createPageElement("shape", {
        width: Math.min(200, maxWidth),
        height: 140,
        data: { shapeKind: input.shapeKind ?? "rectangle" },
      });
      break;

    case "list": {
      if (!input.items?.length) {
        return null;
      }

      const items = input.items.map((item) =>
        typeof item === "string"
          ? { text: item }
          : { text: item.text, checked: item.checked },
      );

      if (lineHeight) {
        const text = items
          .map((item, index) => {
            const prefix = section.plainList
              ? ""
              : input.listKind === "ordered"
                ? `${index + 1}. `
                : input.listKind === "checklist"
                  ? item.checked
                    ? "✓ "
                    : "☐ "
                  : "• ";

            return `${prefix}${item.text}`;
          })
          .join("\n");

        element = textElement(text, {
          fontSize: sectionText.fontSize,
          lineHeight,
          width: maxWidth,
        });
      } else {
        element = listElement(items, input.listKind ?? "bullet", maxWidth);
      }
      break;
    }

    case "table":
      element = input.rows ? tableElement(input.rows, maxWidth) : null;
      break;

    case "code": {
      const code = input.text ?? "";

      if (!code.trim()) {
        return null;
      }

      element = codeElement(code, input.language ?? "text", maxWidth);
      break;
    }

    case "equation":
      element = input.expression
        ? equationElement(input.expression, maxWidth)
        : null;
      break;

    case "link": {
      const url = normalizeLinkInput(input.url ?? input.text ?? "");

      if (!url) {
        return null;
      }

      element = createPageElement("link", {
        width: Math.min(460, maxWidth),
        height: 260,
        data: { url },
      });
      break;
    }

    default:
      return null;
  }

  if (!element) {
    return null;
  }

  const scheduleRow =
    timedText && section.timeRows
      ? Math.floor(timedText.hour) - section.timeRows.startHour
      : null;
  const startY =
    scheduleRow !== null &&
    scheduleRow >= 0 &&
    section.timeRows
      ? section.timeRows.startY + scheduleRow * section.timeRows.step
      : options.startY;

  return placeElement(
    existing,
    element,
    sectionPlacement(layout, sectionId, startY),
  );
}

/**
 * Builds one add_element call as an unplaced block, so the paginator can move
 * it to a fresh page when the current page is full.
 */
export function blockFromToolInput(
  input: AddElementToolInput,
  options: {
    layout?: AgentTemplateLayout;
    section?: string | null;
    fontFamily?: TextFont;
  } = {},
): ContentBlock | null {
  const layout = options.layout ?? getAgentTemplateLayout("blank");
  const sectionId = getTemplateSection(
    layout,
    options.section ?? input.section,
  ).id;
  const section = getTemplateSection(layout, sectionId);
  const sectionText = getSectionText(layout, section);
  const maxWidth = textWidthFor(layout, section);
  const lineHeight = sectionText.lineHeight;
  const timedText =
    input.type === "text" && section.timeRows
      ? parseScheduleTime(input.text ?? "")
      : null;
  const fontFamily = options.fontFamily ?? input.fontFamily ?? "hand";
  let element: PageElement | null = null;
  let rowOffset = 0;

  switch (input.type) {
    case "text": {
      const text = (timedText?.task ?? input.text)?.trim();

      if (!text) {
        return null;
      }

      const fontSize = lineHeight
        ? sectionText.fontSize
        : input.headingLevel !== undefined
          ? (HEADING_FONT_SIZES[input.headingLevel] ?? 18)
          : (input.fontSize ?? 16);

      element = textElement(text, {
        fontSize,
        lineHeight,
        width: maxWidth,
        align: input.align,
        fontFamily,
      });

      if (timedText && section.timeRows) {
        const row = Math.floor(timedText.hour) - section.timeRows.startHour;

        if (row < 0) {
          return null;
        }

        rowOffset = row * section.timeRows.step;
      }
      break;
    }

    case "sticky":
      element = createPageElement("sticky", {
        width: Math.min(240, maxWidth),
        height: 200,
        data: {
          text: input.text?.trim() ?? "",
          color: input.color ?? "amber",
          fontFamily,
        },
      });
      break;

    case "shape":
      element = createPageElement("shape", {
        width: Math.min(200, maxWidth),
        height: 140,
        data: { shapeKind: input.shapeKind ?? "rectangle" },
      });
      break;

    case "list": {
      if (!input.items?.length) {
        return null;
      }

      const items = input.items.map((item) =>
        typeof item === "string"
          ? { text: item }
          : { text: item.text, checked: item.checked },
      );

      if (lineHeight) {
        const text = items
          .map((item, index) => {
            const prefix = section.plainList
              ? ""
              : input.listKind === "ordered"
                ? `${index + 1}. `
                : input.listKind === "checklist"
                  ? item.checked
                    ? "✓ "
                    : "☐ "
                  : "• ";

            return `${prefix}${item.text}`;
          })
          .join("\n");

        element = textElement(text, {
          fontSize: sectionText.fontSize,
          lineHeight,
          width: maxWidth,
          fontFamily,
        });
      } else {
        element = listElement(
          items,
          input.listKind ?? "bullet",
          maxWidth,
          fontFamily,
        );
      }
      break;
    }

    case "table":
      element = input.rows ? tableElement(input.rows, maxWidth) : null;
      break;

    case "code": {
      const code = input.text ?? "";

      if (!code.trim()) {
        return null;
      }

      element = codeElement(code, input.language ?? "text", maxWidth);
      break;
    }

    case "equation":
      element = input.expression
        ? equationElement(input.expression, maxWidth)
        : null;
      break;

    case "link": {
      const url = normalizeLinkInput(input.url ?? input.text ?? "");

      if (!url) {
        return null;
      }

      element = createPageElement("link", {
        width: Math.min(460, maxWidth),
        height: 260,
        data: { url },
      });
      break;
    }

    default:
      return null;
  }

  if (!element) {
    return null;
  }

  element.x = 0;
  element.y = rowOffset;

  const block = makeContentBlock(sectionId, [element], "element");

  if (timedText) {
    block.anchor = "section";
  }

  return block;
}

/**
 * Converts a text selection into either text blocks (via the markdown parser)
 * or a single sticky block.
 */
export function selectionBlocks(
  text: string,
  options: {
    asSticky?: boolean;
    layout?: AgentTemplateLayout;
    section?: string | null;
    fontFamily?: TextFont;
  } = {},
): { blocks: ContentBlock[]; truncated: boolean } {
  const value = text.trim();
  const layout = options.layout ?? getAgentTemplateLayout("blank");
  const sectionId = getTemplateSection(layout, options.section).id;

  if (!value) {
    return { blocks: [], truncated: false };
  }

  if (options.asSticky) {
    const element = createPageElement("sticky", {
      width: Math.min(250, textWidthFor(layout, getTemplateSection(layout, sectionId))),
      height: 210,
      data: {
        text: value.replace(/\n{3,}/g, "\n\n").slice(0, 2_000),
        color: "amber",
        fontFamily: options.fontFamily ?? "hand",
      },
    });

    return {
      blocks: [makeContentBlock(sectionId, [element], "selection")],
      truncated: false,
    };
  }

  return buildContentBlocks(value, {
    ...options,
    layout,
    section: sectionId,
    maxBlocks: 8,
  });
}

/**
 * Converts a text selection into either a text element (via the markdown
 * parser) or a single sticky note.
 */
export function elementsFromSelection(
  text: string,
  options: PlacementOptions & {
    asSticky?: boolean;
    layout?: AgentTemplateLayout;
    section?: string;
  },
): BuildElementsResult {
  const value = text.trim();
  const layout = options.layout ?? getAgentTemplateLayout("blank");
  const sectionId = getTemplateSection(layout, options.section).id;
  const section = getTemplateSection(layout, sectionId);

  if (!value) {
    return { elements: [], sections: {}, truncated: false };
  }

  if (options.asSticky) {
    const element = placeElement(
      options.existing,
      createPageElement("sticky", {
        width: Math.min(250, textWidthFor(layout, section)),
        height: 210,
        data: {
          text: value.replace(/\n{3,}/g, "\n\n").slice(0, 2_000),
          color: "amber",
        },
      }),
      sectionPlacement(layout, sectionId, options.startY),
    );

    return {
      elements: element ? [element] : [],
      sections: element ? { [element.id]: sectionId } : {},
      truncated: !element,
    };
  }

  return buildElementsFromMarkdown(value, {
    ...options,
    layout,
    section: sectionId,
    maxBlocks: 8,
  });
}

/** Applies an update patch to an element without changing geometry. */
export function applyElementUpdate(
  element: PageElement,
  patch: UpdateElementToolInput,
): PageElement {
  const data: ElementData = { ...element.data };
  const stringFields = [
    "text",
    "language",
    "expression",
    "align",
    "color",
    "shapeKind",
    "fontFamily",
  ] as const;

  for (const field of stringFields) {
    const value = patch[field];

    if (value !== undefined) {
      (data as Record<string, unknown>)[field] = value;
    }
  }

  if (patch.fontSize !== undefined) {
    data.fontSize = patch.fontSize;
  }

  if (patch.items) {
    data.items = patch.items.map((item) =>
      typeof item === "string"
        ? { id: newElementId(), text: item, checked: false }
        : { id: newElementId(), text: item.text, checked: item.checked ?? false },
    );
    data.listKind = patch.listKind ?? data.listKind ?? "bullet";
  } else if (patch.listKind) {
    data.listKind = patch.listKind;
  }

  if (patch.rows) {
    const columnCount = Math.max(...patch.rows.map((row) => row.length));
    data.rows = patch.rows.map((row) =>
      Array.from({ length: columnCount }, (_, index) => row[index] ?? ""),
    );
  }

  if (patch.url !== undefined) {
    const url = normalizeLinkInput(patch.url);

    if (url) {
      data.url = url;
    }
  }

  if (patch.headingLevel) {
    data.fontSize = HEADING_FONT_SIZES[patch.headingLevel] ?? data.fontSize;
  }

  return {
    ...element,
    data,
  };
}

export type { ElementType };
