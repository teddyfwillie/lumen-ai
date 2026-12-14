/**
 * Block-based pagination for agent content.
 *
 * Notes are built as an ordered list of blocks. Each block is placed into the
 * template's writing region on the current page; when it no longer fits, the
 * block is placed on a fresh page with the same template. A diagram is one
 * block, so it is never split across pages. Oversized blocks are scaled down
 * only after the section and the full page have both been tried.
 *
 * The paginator works on page "slots": slot 0 is the page the caller already
 * has open, and slots 1..n are pages that should be created afterwards. That
 * keeps layout synchronous while page creation stays an async server action.
 */

import {
  clamp,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  rectsIntersect,
  type PageElement,
} from "@/lib/notebook-elements";
import {
  findFreeSpace,
  makeContentBlock,
  type ContentBlock,
} from "@/lib/notebooks/element-factory";
import {
  getAgentTemplateLayout,
  getSectionText,
  getTemplateSection,
  type AgentTemplateSection,
} from "@/lib/notebooks/template-layout";

const PAGE_MARGIN = 32;
const DEFAULT_GAP = 14;
const MIN_SCALE = 0.28;
const MAX_NEW_PAGES = 8;

const PAGE_ZONE = {
  x: PAGE_MARGIN,
  y: PAGE_MARGIN,
  width: PAGE_WIDTH - PAGE_MARGIN * 2,
  height: PAGE_HEIGHT - PAGE_MARGIN * 2,
};

export type LayoutPage = {
  /** 0 is the caller's page; higher slots are pages to create. */
  slot: number;
  adds: PageElement[];
  sections: Record<string, string>;
  blocks: string[][];
};

export type LayoutResult = {
  pages: LayoutPage[];
  /** Number of new pages requested (pages.length - 1). */
  createdCount: number;
  placed: number;
  total: number;
  truncated: boolean;
};

export type LayoutBlocksOptions = {
  blocks: ContentBlock[];
  template: string;
  /** Elements already on the starting page, including staged additions. */
  existing: PageElement[];
};

function regionDiffers(
  section: AgentTemplateSection,
  zone: typeof PAGE_ZONE,
): boolean {
  return (
    Math.abs(section.zone.x - zone.x) > 2 ||
    Math.abs(section.zone.y - zone.y) > 2 ||
    Math.abs(section.zone.width - zone.width) > 2 ||
    Math.abs(section.zone.height - zone.height) > 2
  );
}

function canScale(block: ContentBlock): boolean {
  if (block.kind === "diagram") {
    return true;
  }

  if (block.elements.length !== 1) {
    return false;
  }

  return [
    "shape",
    "image",
    "table",
    "code",
    "equation",
    "link",
    "sticky",
    "file",
  ].includes(block.elements[0].type);
}

function scaledElement(element: PageElement, factor: number): PageElement {
  const size = (value: number) => Math.max(4, Math.round(value * factor));
  const data = { ...element.data };

  if (data.fontSize) {
    data.fontSize = Math.max(8, Math.round(data.fontSize * factor));
  }

  if (data.lineHeight) {
    data.lineHeight = Math.max(8, Math.round(data.lineHeight * factor));
  }

  if (data.strokeWidth) {
    data.strokeWidth = Math.max(1, Math.round(data.strokeWidth * factor * 10) / 10);
  }

  if (data.points) {
    data.points = data.points.map(
      ([x, y, pressure]) =>
        [
          Math.round(x * factor * 100) / 100,
          Math.round(y * factor * 100) / 100,
          pressure,
        ] as [number, number, number],
    );
  }

  if (data.erasures) {
    data.erasures = data.erasures.map(
      ([x, y, radius]) =>
        [
          Math.round(x * factor * 100) / 100,
          Math.round(y * factor * 100) / 100,
          Math.max(1, Math.round(radius * factor)),
        ] as [number, number, number],
    );
  }

  return {
    ...element,
    x: Math.round(element.x * factor),
    y: Math.round(element.y * factor),
    width: size(element.width),
    height: size(element.height),
    data,
  };
}

function scaleBlock(block: ContentBlock, factor: number): ContentBlock {
  return makeContentBlock(
    block.section,
    block.elements.map((element) => scaledElement(element, factor)),
    block.kind,
  );
}

type Spot = {
  x: number;
  y: number;
  width: number;
  height: number;
};

function findSpot(
  existing: PageElement[],
  block: ContentBlock,
  zone: { x: number; y: number; width: number; height: number },
  startY: number,
  gap: number,
  yStep?: number,
): Spot | null {
  // findFreeSpace shrinks the requested rectangle to the zone; refuse instead
  // so an oversized block can never spill past the page.
  if (block.width > zone.width + 1 || block.height > zone.height + 1) {
    return null;
  }

  return findFreeSpace(existing, block.width, block.height, {
    bounds: zone,
    startY,
    gap,
    yStep,
  });
}

export function layoutBlocks({
  blocks,
  template,
  existing,
}: LayoutBlocksOptions): LayoutResult {
  const layout = getAgentTemplateLayout(template);
  const pages: LayoutPage[] = [
    { slot: 0, adds: [], sections: {}, blocks: [] },
  ];
  const pageElements: PageElement[][] = [[...existing]];
  const cursors = new Map<string, number>();
  let currentSlot = 0;
  let placed = 0;
  let truncated = false;

  const cursorFor = (slot: number, sectionId: string): number | undefined =>
    cursors.get(`${slot}:${sectionId}`);

  const setCursor = (slot: number, sectionId: string, y: number) => {
    cursors.set(`${slot}:${sectionId}`, y);
  };

  const commit = (
    slot: number,
    block: ContentBlock,
    spot: Spot,
    useElements: PageElement[],
  ) => {
    const target = pageElements[slot];
    const page = pages[slot];
    const baseZ =
      target.reduce((max, element) => Math.max(max, element.zIndex), 0) + 1;
    const placedElements = useElements.map((element, index) => {
      const width = Math.max(4, element.width);
      const height = Math.max(4, element.height);

      return {
        ...element,
        x: clamp(Math.round(spot.x + element.x), 0, Math.max(0, PAGE_WIDTH - width)),
        y: clamp(Math.round(spot.y + element.y), 0, Math.max(0, PAGE_HEIGHT - height)),
        zIndex: baseZ + index,
      };
    });

    target.push(...placedElements);
    page.adds.push(...placedElements);
    page.blocks.push(placedElements.map((element) => element.id));

    for (const element of placedElements) {
      page.sections[element.id] = block.section;
    }

    setCursor(slot, block.section, spot.y + spot.height + DEFAULT_GAP);
    placed += 1;
  };

  const tryPlace = (
    slot: number,
    block: ContentBlock,
  ): { spot: Spot; elements: PageElement[] } | null => {
    const target = pageElements[slot];
    const section = getTemplateSection(layout, block.section);
    const text = getSectionText(layout, section);
    const gap = section.gap ?? layout.gap;
    const yStep = text.spacing ?? text.lineHeight;

    // Timed planner rows are pinned to the section's printed rows. Their
    // element offsets already encode the row, so free-space scanning would
    // shift them off the ruling.
    if (block.anchor === "section") {
      if (
        block.width > section.zone.width + 1 ||
        block.height > section.zone.height + 1
      ) {
        return null;
      }

      const spot: Spot = {
        x: section.zone.x,
        y: section.zone.y,
        width: block.width,
        height: block.height,
      };
      const obstacles = target
        .filter((element) => element.width > 0 && element.height > 0)
        .map((element) => ({
          x: element.x - gap,
          y: element.y - gap,
          width: element.width + gap * 2,
          height: element.height + gap * 2,
        }));
      const collides = block.elements.some((element) => {
        const candidate = {
          x: spot.x + element.x,
          y: spot.y + element.y,
          width: element.width,
          height: element.height,
        };

        return obstacles.some((obstacle) =>
          rectsIntersect(candidate, obstacle),
        );
      });

      return collides ? null : { spot, elements: block.elements };
    }

    const rawStart = Math.max(
      section.zone.y,
      cursorFor(slot, section.id) ?? section.zone.y,
    );
    // Keep ruled text on the printed lines: scan from the next grid line
    // rather than from the previous block's arbitrary bottom edge.
    const startY =
      yStep && yStep > 1
        ? section.zone.y +
          Math.ceil((rawStart - section.zone.y) / yStep) * yStep
        : rawStart;

    // 1. The template's own writing region, in reading order.
    const sectionSpot = findSpot(target, block, section.zone, startY, gap, yStep);

    if (sectionSpot) {
      return { spot: sectionSpot, elements: block.elements };
    }

    // 2. The full page writing area when the template region is smaller.
    if (regionDiffers(section, PAGE_ZONE)) {
      const pageSpot = findSpot(
        target,
        block,
        PAGE_ZONE,
        PAGE_ZONE.y,
        DEFAULT_GAP,
      );

      if (pageSpot) {
        return { spot: pageSpot, elements: block.elements };
      }
    }

    // 3. Scale only a self-contained block, and only when it is larger than
    // the page itself. A normal paragraph on a full page moves instead.
    if (canScale(block)) {
      const factor = Math.min(
        1,
        PAGE_ZONE.width / Math.max(1, block.width),
        PAGE_ZONE.height / Math.max(1, block.height),
      );

      if (factor < 0.995) {
        const scaled = scaleBlock(block, Math.max(MIN_SCALE, factor));
        const scaledSectionSpot = findSpot(
          target,
          scaled,
          section.zone,
          startY,
          gap,
          yStep,
        );

        if (scaledSectionSpot) {
          return { spot: scaledSectionSpot, elements: scaled.elements };
        }

        if (regionDiffers(section, PAGE_ZONE)) {
          const scaledPageSpot = findSpot(
            target,
            scaled,
            PAGE_ZONE,
            PAGE_ZONE.y,
            DEFAULT_GAP,
          );

          if (scaledPageSpot) {
            return { spot: scaledPageSpot, elements: scaled.elements };
          }
        }
      }
    }

    return null;
  };

  const addPage = (): boolean => {
    if (pages.length - 1 >= MAX_NEW_PAGES) {
      return false;
    }

    pages.push({ slot: pages.length, adds: [], sections: {}, blocks: [] });
    pageElements.push([]);
    currentSlot = pages.length - 1;

    return true;
  };

  for (const block of blocks) {
    const remaining = block;
    let placedThisBlock = false;

    for (let attempt = 0; attempt < MAX_NEW_PAGES + 3; attempt += 1) {
      const result = tryPlace(currentSlot, remaining);

      if (result) {
        commit(currentSlot, remaining, result.spot, result.elements);
        placedThisBlock = true;
        break;
      }

      const pageIsEmpty = pageElements[currentSlot].length === 0;

      // A brand-new page that still rejects the block means the block is
      // larger than a page. Scale it hard rather than dropping content.
      if (pageIsEmpty && canScale(remaining)) {
        const factor = Math.max(
          MIN_SCALE,
          Math.min(
            1,
            PAGE_ZONE.width / Math.max(1, remaining.width),
            PAGE_ZONE.height / Math.max(1, remaining.height),
          ),
        );
        const scaled = scaleBlock(remaining, factor);
        const spot = findSpot(
          pageElements[currentSlot],
          scaled,
          PAGE_ZONE,
          PAGE_ZONE.y,
          DEFAULT_GAP,
        );

        if (spot) {
          commit(currentSlot, scaled, spot, scaled.elements);
          placedThisBlock = true;
          break;
        }
      }

      // Try the rest of the block on a fresh page before giving up.
      if (!pageIsEmpty) {
        if (!addPage()) {
          break;
        }

        continue;
      }

      break;
    }

    if (!placedThisBlock) {
      truncated = true;
    }
  }

  return {
    pages,
    createdCount: pages.length - 1,
    placed,
    total: blocks.length,
    truncated,
  };
}
