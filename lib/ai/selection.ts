/**
 * Server-side resolver for AI Cursor selections.
 *
 * The client sends a compact `SelectionPayload` describing the selected
 * elements plus a rendered snapshot of handwriting and shapes. This module
 * validates the payload and loads the bytes that cannot travel as text: image
 * files become vision parts and uploaded PDFs are text-extracted on demand.
 */

import { Buffer } from "node:buffer";
import { z } from "zod";

import { elementTypeSchema } from "@/lib/notebooks/elements";
import { safeHttpUrl } from "@/lib/notebook-elements";

export const selectionElementSchema = z.object({
  id: z.string().min(1).max(80),
  type: elementTypeSchema,
  label: z.string().min(1).max(80),
  text: z.string().max(8_000),
  meta: z.string().max(200).optional(),
  url: z.string().max(4_096).optional(),
  name: z.string().max(255).optional(),
  contentType: z.string().max(200).optional(),
});

export const selectionPayloadSchema = z.object({
  pageTitle: z.string().max(200),
  templateLabel: z.string().max(80),
  pageNumber: z.number().int().min(0).max(10_000),
  pageCount: z.number().int().min(1).max(10_000),
  elements: z.array(selectionElementSchema).min(1).max(60),
  snapshot: z.string().max(3_500_000).optional(),
});

export type SelectionPayloadInput = z.infer<typeof selectionPayloadSchema>;

export type ResolvedSelectionImage = {
  name: string;
  mediaType: string;
  /** Base64-encoded bytes for the model provider. */
  data: string;
};

export type ResolvedSelectionDocument = {
  name: string;
  text: string;
};

export type ResolvedSelection = {
  images: ResolvedSelectionImage[];
  documents: ResolvedSelectionDocument[];
  /** Human-readable notes about items that could not be read. */
  notes: string[];
  hasImages: boolean;
};

const MAX_IMAGES = 4;
const MAX_DOCUMENTS = 3;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const MAX_DOCUMENT_BYTES = 6 * 1024 * 1024;
const MAX_DOCUMENT_CHARS = 40_000;
const FETCH_TIMEOUT_MS = 15_000;

const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function normalizeText(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeMediaType(value: string | undefined): string | null {
  if (!value) {
    return null;
  }

  const type = value.split(";")[0]?.trim().toLowerCase();

  return type || null;
}

function imageMediaType(element: {
  contentType?: string;
  name?: string;
  url?: string;
}): string | null {
  const declared = normalizeMediaType(element.contentType);

  if (declared && IMAGE_TYPES.has(declared)) {
    return declared;
  }

  if (declared === "image/jpg") {
    return "image/jpeg";
  }

  const candidate = `${element.url ?? ""} ${element.name ?? ""}`;

  if (/\.png(?:$|[?#\s])/i.test(candidate)) {
    return "image/png";
  }

  if (/\.webp(?:$|[?#\s])/i.test(candidate)) {
    return "image/webp";
  }

  if (/\.gif(?:$|[?#\s])/i.test(candidate)) {
    return "image/gif";
  }

  if (/\.jpe?g(?:$|[?#\s])/i.test(candidate)) {
    return "image/jpeg";
  }

  return null;
}

function isPdf(element: { contentType?: string; name?: string; url?: string }) {
  const declared = normalizeMediaType(element.contentType);

  if (declared === "application/pdf") {
    return true;
  }

  return /\.pdf(?:$|[?#\s])/i.test(`${element.url ?? ""} ${element.name ?? ""}`);
}

function isAllowedAssetUrl(url: URL, requestUrl?: string): boolean {
  const allowed = new Set<string>();

  if (requestUrl) {
    try {
      allowed.add(new URL(requestUrl).origin);
    } catch {
      // Ignore malformed request URL.
    }
  }

  const storageEndpoint = process.env.AWS_ENDPOINT_URL_S3;

  if (storageEndpoint) {
    try {
      allowed.add(new URL(storageEndpoint).origin);
    } catch {
      // Ignore malformed endpoint.
    }
  }

  return allowed.has(url.origin);
}

async function fetchAsset(
  rawUrl: string,
  requestUrl: string | undefined,
  maxBytes: number,
): Promise<{ bytes: Buffer; contentType: string | null } | null> {
  const safe = safeHttpUrl(rawUrl);

  if (!safe) {
    return null;
  }

  let url: URL;

  try {
    url = new URL(safe);
  } catch {
    return null;
  }

  if (!isAllowedAssetUrl(url, requestUrl)) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      redirect: "error",
      signal: controller.signal,
      headers: { Accept: "application/pdf,image/*,*/*;q=0.5" },
    });

    if (!response.ok) {
      return null;
    }

    const declaredLength = Number(response.headers.get("content-length") ?? "0");

    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return null;
    }

    const buffer = Buffer.from(await response.arrayBuffer());

    if (buffer.byteLength > maxBytes) {
      return null;
    }

    return {
      bytes: buffer,
      contentType: normalizeMediaType(
        response.headers.get("content-type") ?? undefined,
      ),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function extractPdf(buffer: Buffer): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: true });

  return normalizeText(text);
}

function parseSnapshot(
  snapshot: string | undefined,
): ResolvedSelectionImage | null {
  if (!snapshot) {
    return null;
  }

  const match = snapshot.match(
    /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/,
  );

  if (!match) {
    return null;
  }

  return {
    name: "Selection snapshot",
    mediaType: match[1],
    data: match[2],
  };
}

/**
 * Loads the image and PDF contents referenced by a selection payload.
 * Failures are reported as soft notes so one unreadable file never blocks an
 * explanation of the rest of the selection.
 */
export async function resolveSelection(
  payload: SelectionPayloadInput,
  requestUrl?: string,
): Promise<ResolvedSelection> {
  const images: ResolvedSelectionImage[] = [];
  const documents: ResolvedSelectionDocument[] = [];
  const notes: string[] = [];

  const snapshot = parseSnapshot(payload.snapshot);

  if (snapshot) {
    images.push(snapshot);
  } else if (payload.snapshot) {
    notes.push("The rendered selection snapshot could not be read.");
  }

  const seenUrls = new Set<string>();
  let imageCount = 0;
  let documentCount = 0;
  const maxImages = snapshot ? MAX_IMAGES - 1 : MAX_IMAGES;

  for (const element of payload.elements) {
    if (!element.url) {
      continue;
    }

    const key = `${element.type}:${element.url}`;

    if (seenUrls.has(key)) {
      continue;
    }

    const wantsImage =
      element.type === "image" || imageMediaType(element) !== null;
    const wantsPdf = isPdf(element);

    if (!wantsImage && !wantsPdf) {
      continue;
    }

    if (wantsImage && wantsPdf) {
      // Trust the declared image type over a misleading extension.
      continue;
    }

    if (wantsImage) {
      imageCount += 1;

      if (imageCount > maxImages) {
        notes.push(
          `Only the first ${maxImages} selected images are attached. "${element.name ?? element.label}" was left out.`,
        );
        continue;
      }
    } else {
      documentCount += 1;

      if (documentCount > MAX_DOCUMENTS) {
        notes.push(
          `Only the first ${MAX_DOCUMENTS} selected PDFs are read. "${element.name ?? element.label}" was left out.`,
        );
        continue;
      }
    }

    seenUrls.add(key);

    if (wantsImage) {
      const mediaType = imageMediaType(element);

      if (!mediaType) {
        notes.push(`"${element.name ?? element.label}" is not a supported image type.`);
        continue;
      }

      const asset = await fetchAsset(element.url, requestUrl, MAX_IMAGE_BYTES);

      if (!asset) {
        notes.push(`"${element.name ?? element.label}" could not be loaded.`);
        continue;
      }

      const actualType =
        asset.contentType && IMAGE_TYPES.has(asset.contentType)
          ? asset.contentType
          : mediaType;

      images.push({
        name: element.name ?? element.label,
        mediaType: actualType,
        data: asset.bytes.toString("base64"),
      });
      continue;
    }

    const asset = await fetchAsset(element.url, requestUrl, MAX_DOCUMENT_BYTES);

    if (!asset) {
      notes.push(`"${element.name ?? element.label}" could not be loaded.`);
      continue;
    }

    try {
      const text = await extractPdf(asset.bytes);

      if (!text) {
        notes.push(
          `"${element.name ?? element.label}" has no extractable text (it may be scanned).`,
        );
        continue;
      }

      const clipped =
        text.length > MAX_DOCUMENT_CHARS
          ? `${text.slice(0, MAX_DOCUMENT_CHARS - 1).trimEnd()}…`
          : text;

      documents.push({
        name: element.name ?? element.label,
        text: clipped,
      });
    } catch {
      notes.push(`"${element.name ?? element.label}" could not be read.`);
    }
  }

  return {
    images,
    documents,
    notes,
    hasImages: images.length > 0,
  };
}
