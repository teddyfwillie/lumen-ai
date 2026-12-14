/**
 * Renders selected notebook elements to an image so vision models can read
 * handwriting, sketches, and diagrams that have no text representation.
 *
 * Only browser APIs are used. Remote images are intentionally left as labelled
 * placeholders: drawing them would taint the canvas, and the server attaches
 * the real image files separately.
 */

import { STICKY_COLORS, type PageElement } from "@/lib/notebook-elements";
import { fromStrokePoints } from "@/lib/drawing";

import { getSelectionBounds } from "@/lib/notebooks/selection";

const MAX_DIMENSION = 1_400;
const PADDING = 20;
const SANS =
  'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const HAND =
  '"Segoe Print", "Bradley Hand", "Comic Sans MS", "Comic Sans", cursive';
const MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

function fontFamily(element: PageElement): string {
  switch (element.data.fontFamily) {
    case "mono":
      return MONO;
    case "serif":
      return 'Georgia, "Times New Roman", serif';
    case "sans":
      return SANS;
    case "hand":
    default:
      return HAND;
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 40,
): number {
  const paragraphs = text.replace(/\r\n?/g, "\n").split("\n");
  let cursor = y;
  let lineCount = 0;

  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);

    if (words.length === 0) {
      cursor += lineHeight;
      lineCount += 1;
      continue;
    }

    let line = "";

    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;

      if (ctx.measureText(candidate).width > maxWidth && line) {
        ctx.fillText(line, x, cursor);
        cursor += lineHeight;
        lineCount += 1;
        line = word;

        if (lineCount >= maxLines) {
          return cursor;
        }
      } else {
        line = candidate;
      }
    }

    if (line) {
      ctx.fillText(line, x, cursor);
      cursor += lineHeight;
      lineCount += 1;
    }

    if (lineCount >= maxLines) {
      return cursor;
    }
  }

  return cursor;
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  size: number,
) {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  const head = Math.max(5, size * 2.6);

  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(
    toX - head * Math.cos(angle - Math.PI / 7),
    toY - head * Math.sin(angle - Math.PI / 7),
  );
  ctx.lineTo(
    toX - head * Math.cos(angle + Math.PI / 7),
    toY - head * Math.sin(angle + Math.PI / 7),
  );
  ctx.closePath();
  ctx.fill();
}

function drawStroke(
  ctx: CanvasRenderingContext2D,
  element: PageElement,
) {
  const points = fromStrokePoints(element.data.points);

  if (points.length === 0) {
    return;
  }

  ctx.save();
  ctx.globalAlpha = element.data.opacity ?? 1;
  ctx.strokeStyle = element.data.color ?? "#1e293b";
  ctx.lineWidth = element.data.width ?? 3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();

  if (points.length === 1) {
    ctx.arc(points[0].x, points[0].y, Math.max(1, ctx.lineWidth / 2), 0, Math.PI * 2);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.moveTo(points[0].x, points[0].y);

  for (let index = 1; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;
    ctx.quadraticCurveTo(current.x, current.y, midX, midY);
  }

  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();

  // Pixel eraser holes are drawn as paper-coloured dots so the snapshot reads
  // the same way as the live page.
  const erasures = element.data.erasures ?? [];

  if (erasures.length > 0) {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#fffefb";

    for (const [x, y, radius] of erasures) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawShape(ctx: CanvasRenderingContext2D, element: PageElement) {
  const kind = element.data.shapeKind ?? "rectangle";
  const stroke = element.data.stroke ?? "#7c3aed";
  const fill = element.data.fill ?? "transparent";
  const width = element.data.strokeWidth ?? 2;
  const { width: w, height: h } = element;

  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.fillStyle = fill;
  ctx.lineWidth = width;

  if (kind === "line" || kind === "arrow") {
    const x1 = ((element.data.startX ?? 1) / 100) * w;
    const y1 = ((element.data.startY ?? 99) / 100) * h;
    const x2 = ((element.data.endX ?? 99) / 100) * w;
    const y2 = ((element.data.endY ?? 1) / 100) * h;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    if (kind === "arrow") {
      drawArrowHead(ctx, x1, y1, x2, y2, width);
    }

    ctx.restore();
    return;
  }

  if (kind === "ellipse") {
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, Math.abs(w / 2 - width / 2), Math.abs(h / 2 - width / 2), 0, 0, Math.PI * 2);
    if (fill !== "transparent") {
      ctx.fill();
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  roundRect(ctx, width / 2, width / 2, Math.max(1, w - width), Math.max(1, h - width), 3);

  if (fill !== "transparent") {
    ctx.fill();
  }

  ctx.stroke();
  ctx.restore();
}

function drawTextLike(ctx: CanvasRenderingContext2D, element: PageElement) {
  const text = element.data.text ?? "";

  if (!text.trim()) {
    return;
  }

  const fontSize = element.data.fontSize ?? 18;
  const lineHeight = element.data.lineHeight ?? fontSize * 1.3;

  ctx.save();
  ctx.fillStyle = "#334155";
  ctx.textBaseline = "top";
  ctx.font = `${fontSize}px ${fontFamily(element)}`;
  drawWrappedText(ctx, text, 8, 6, Math.max(20, element.width - 16), lineHeight);
  ctx.restore();
}

function drawSticky(ctx: CanvasRenderingContext2D, element: PageElement) {
  const color =
    STICKY_COLORS.find((item) => item.id === element.data.color) ??
    STICKY_COLORS[0];

  ctx.save();
  roundRect(ctx, 0, 0, element.width, element.height, 6);
  ctx.fillStyle = color.hex;
  ctx.fill();
  ctx.fillStyle = color.dot;
  ctx.fillRect(0, 0, element.width, 6);
  ctx.fillStyle = "#3f2d0f";
  ctx.textBaseline = "top";
  ctx.font = `14px ${fontFamily(element)}`;
  drawWrappedText(
    ctx,
    element.data.text ?? "",
    12,
    16,
    Math.max(20, element.width - 24),
    20,
  );
  ctx.restore();
}

function drawQuickNote(ctx: CanvasRenderingContext2D, element: PageElement) {
  ctx.save();
  roundRect(ctx, 0, 0, element.width, element.height, 10);
  const gradient = ctx.createLinearGradient(0, 0, element.width, element.height);
  gradient.addColorStop(0, "#fbf7ff");
  gradient.addColorStop(1, "#fff8ea");
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = "#ddd6fe";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#8b5cf6";
  ctx.beginPath();
  ctx.arc(14, 14, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#7c3aed";
  ctx.font = `600 9px ${SANS}`;
  ctx.textBaseline = "middle";
  ctx.fillText("AI QUICKNOTE", 24, 14);

  ctx.strokeStyle = "#ede9fe";
  ctx.beginPath();
  ctx.moveTo(0, 27);
  ctx.lineTo(element.width, 27);
  ctx.stroke();

  ctx.fillStyle = "#334155";
  ctx.font = `12.5px ${SANS}`;
  ctx.textBaseline = "top";
  drawWrappedText(
    ctx,
    element.data.text ?? "",
    12,
    34,
    Math.max(20, element.width - 24),
    19,
  );
  ctx.restore();
}

function drawList(ctx: CanvasRenderingContext2D, element: PageElement) {
  const items = element.data.items ?? [];
  const kind = element.data.listKind ?? "bullet";

  ctx.save();
  ctx.fillStyle = "#334155";
  ctx.textBaseline = "top";
  ctx.font = `12px ${fontFamily(element)}`;

  items.slice(0, 20).forEach((item, index) => {
    const y = 8 + index * 20;
    const marker =
      kind === "checklist"
        ? item.checked
          ? "☑"
          : "☐"
        : kind === "ordered"
          ? `${index + 1}.`
          : "•";

    ctx.fillStyle = "#64748b";
    ctx.fillText(marker, 6, y);
    ctx.fillStyle = item.checked ? "#94a3b8" : "#334155";
    drawWrappedText(
      ctx,
      item.text,
      24,
      y,
      Math.max(20, element.width - 32),
      18,
      1,
    );
  });

  ctx.restore();
}

function drawTable(ctx: CanvasRenderingContext2D, element: PageElement) {
  const rows = element.data.rows ?? [];
  const columns = rows[0]?.length ?? 0;

  if (rows.length === 0 || columns === 0) {
    return;
  }

  const cellWidth = element.width / columns;
  const cellHeight = Math.min(28, element.height / rows.length);

  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, element.width, element.height);
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.font = `11px ${SANS}`;
  ctx.textBaseline = "middle";

  rows.forEach((row, rowIndex) => {
    if (rowIndex === 0) {
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, element.width, cellHeight);
    }

    row.forEach((cell, cellIndex) => {
      const x = cellIndex * cellWidth;
      const y = rowIndex * cellHeight;
      ctx.strokeRect(x, y, cellWidth, cellHeight);
      ctx.fillStyle = "#334155";
      const value = cell.length > 26 ? `${cell.slice(0, 25)}…` : cell;
      ctx.fillText(value, x + 4, y + cellHeight / 2, Math.max(8, cellWidth - 8));
    });
  });

  ctx.restore();
}

function drawCode(ctx: CanvasRenderingContext2D, element: PageElement) {
  ctx.save();
  roundRect(ctx, 0, 0, element.width, element.height, 8);
  ctx.fillStyle = "#0f172a";
  ctx.fill();
  ctx.fillStyle = "#94a3b8";
  ctx.font = `600 9px ${SANS}`;
  ctx.textBaseline = "top";
  ctx.fillText((element.data.language ?? "code").toUpperCase(), 10, 9);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = `11px ${MONO}`;
  drawWrappedText(
    ctx,
    element.data.text ?? "",
    10,
    24,
    Math.max(20, element.width - 20),
    16,
  );
  ctx.restore();
}

function drawEquation(ctx: CanvasRenderingContext2D, element: PageElement) {
  ctx.save();
  roundRect(ctx, 0, 0, element.width, element.height, 8);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.stroke();
  ctx.fillStyle = "#1e293b";
  ctx.font = `italic 18px ${fontFamily(element)}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    element.data.expression ?? "",
    element.width / 2,
    element.height / 2,
    Math.max(20, element.width - 24),
  );
  ctx.restore();
}

function drawLink(ctx: CanvasRenderingContext2D, element: PageElement) {
  ctx.save();
  roundRect(ctx, 0, 0, element.width, element.height, 8);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.stroke();

  let host = element.data.url ?? "Link";

  try {
    host = new URL(host).hostname.replace(/^www\./, "");
  } catch {
    // Keep the raw value.
  }

  ctx.fillStyle = "#64748b";
  ctx.font = `10px ${SANS}`;
  ctx.textBaseline = "top";
  ctx.fillText(host, 12, 12, Math.max(20, element.width - 24));
  ctx.fillStyle = "#334155";
  ctx.font = `600 13px ${SANS}`;
  drawWrappedText(
    ctx,
    element.data.url ?? "",
    12,
    32,
    Math.max(20, element.width - 24),
    18,
    3,
  );
  ctx.restore();
}

function drawAssetPlaceholder(
  ctx: CanvasRenderingContext2D,
  element: PageElement,
) {
  ctx.save();
  roundRect(ctx, 0, 0, element.width, element.height, 8);
  ctx.fillStyle = "#f8fafc";
  ctx.fill();
  ctx.strokeStyle = "#cbd5e1";
  ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#64748b";
  ctx.font = `600 11px ${SANS}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  const label = element.data.name || (element.type === "image" ? "Image" : "File");
  ctx.fillText(
    label.length > 34 ? `${label.slice(0, 33)}…` : label,
    element.width / 2,
    element.height / 2,
    Math.max(20, element.width - 24),
  );
  ctx.restore();
}

function drawElement(ctx: CanvasRenderingContext2D, element: PageElement) {
  ctx.save();
  ctx.translate(element.x, element.y);

  switch (element.type) {
    case "stroke":
      drawStroke(ctx, element);
      break;
    case "shape":
      drawShape(ctx, element);
      break;
    case "sticky":
      drawSticky(ctx, element);
      break;
    case "quicknote":
      drawQuickNote(ctx, element);
      break;
    case "list":
      drawList(ctx, element);
      break;
    case "table":
      drawTable(ctx, element);
      break;
    case "code":
      drawCode(ctx, element);
      break;
    case "equation":
      drawEquation(ctx, element);
      break;
    case "link":
      drawLink(ctx, element);
      break;
    case "image":
    case "file":
      drawAssetPlaceholder(ctx, element);
      break;
    case "text":
    default:
      drawTextLike(ctx, element);
      break;
  }

  ctx.restore();
}

export async function renderSelectionSnapshot(
  elements: PageElement[],
): Promise<string | undefined> {
  if (typeof document === "undefined" || elements.length === 0) {
    return undefined;
  }

  const bounds = getSelectionBounds(elements);
  const width = Math.max(1, bounds.width + PADDING * 2);
  const height = Math.max(1, bounds.height + PADDING * 2);
  const scale = Math.min(2, MAX_DIMENSION / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    return undefined;
  }

  ctx.fillStyle = "#fffefb";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.translate(PADDING - bounds.x, PADDING - bounds.y);

  const ordered = [...elements].sort(
    (a, b) => a.zIndex - b.zIndex || a.y - b.y || a.x - b.x,
  );

  for (const element of ordered) {
    drawElement(ctx, element);
  }

  try {
    return canvas.toDataURL("image/jpeg", 0.84);
  } catch {
    return undefined;
  }
}
