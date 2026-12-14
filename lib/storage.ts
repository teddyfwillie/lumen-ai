import { randomUUID } from "node:crypto";

import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

/**
 * Neon Object Storage bucket declared in `neon.ts`. It is public-read so the
 * shelf can render covers directly; writes still require the branch credential
 * injected as standard AWS_* environment variables.
 */
export const NOTEBOOK_COVERS_BUCKET = "notebook-covers";

/**
 * Page images and downloadable files share the branch bucket with covers.
 * Keeping uploads in one public-read bucket means the editor works with the
 * storage credentials already injected by `neon deploy`.
 */
export const MAX_NOTEBOOK_ASSET_BYTES = 20 * 1024 * 1024;

const COVER_CONTENT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

let client: S3Client | null = null;

function getClient(): S3Client {
  if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
    throw new Error("Neon Object Storage credentials are not configured");
  }

  if (!client) {
    // Neon requires path-style addressing. Credentials, endpoint, and region
    // are picked up from the AWS_* variables that `neon deploy` injects.
    client = new S3Client({ forcePathStyle: true });
  }

  return client;
}

export function getCoverExtension(contentType: string): string | null {
  return COVER_CONTENT_TYPES[contentType] ?? null;
}

/**
 * Uploads a cover and returns the object key. Keys are user-scoped and
 * unique per upload, so covers can be cached immutably without overwriting.
 */
export async function uploadNotebookCover(
  userId: string,
  file: File,
): Promise<string> {
  const extension = getCoverExtension(file.type);

  if (!extension) {
    throw new Error("Unsupported cover image type");
  }

  const key = `users/${userId}/notebook-covers/${randomUUID()}.${extension}`;
  const body = Buffer.from(await file.arrayBuffer());

  await getClient().send(
    new PutObjectCommand({
      Bucket: NOTEBOOK_COVERS_BUCKET,
      Key: key,
      Body: body,
      ContentType: file.type,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );

  return key;
}

/** Best-effort cleanup for an upload whose notebook row could not be saved. */
export async function deleteNotebookCover(key: string): Promise<void> {
  await getClient().send(
    new DeleteObjectCommand({
      Bucket: NOTEBOOK_COVERS_BUCKET,
      Key: key,
    }),
  );
}

function sanitizeExtension(name: string, contentType: string): string {
  const fromName = name.match(/\.([a-z0-9]{1,12})$/i)?.[1]?.toLowerCase();

  if (fromName) {
    return fromName;
  }

  return (
    COVER_CONTENT_TYPES[contentType] ??
    (contentType === "application/pdf"
      ? "pdf"
      : contentType.startsWith("text/")
        ? "txt"
        : "bin")
  );
}

function buildContentDisposition(name: string): string {
  const fallback = name
    .replace(/[^\x20-\x7E]/g, "_")
    .replace(/["\\]/g, "'");

  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/**
 * Uploads a page asset (image or arbitrary file) and returns its object key.
 * Keys are user- and notebook-scoped and immutable, so public URLs cache well.
 */
export async function uploadNotebookAsset(
  userId: string,
  notebookId: string,
  file: File,
): Promise<string> {
  const contentType = file.type || "application/octet-stream";
  const extension = sanitizeExtension(file.name, contentType);
  const key = `users/${userId}/notebooks/${notebookId}/assets/${randomUUID()}.${extension}`;
  const body = Buffer.from(await file.arrayBuffer());

  await getClient().send(
    new PutObjectCommand({
      Bucket: NOTEBOOK_COVERS_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
      ContentDisposition: contentType.startsWith("image/")
        ? undefined
        : buildContentDisposition(file.name || `download.${extension}`),
    }),
  );

  return key;
}

/**
 * Builds the public URL for any object in the branch bucket. The endpoint is
 * branch-scoped, so URLs are derived at read time rather than persisted.
 */
export function getStorageObjectUrl(key: string | null): string | null {
  if (!key) {
    return null;
  }

  const endpoint = process.env.AWS_ENDPOINT_URL_S3;

  if (!endpoint) {
    return null;
  }

  const encodedKey = key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  return `${endpoint.replace(/\/+$/, "")}/${NOTEBOOK_COVERS_BUCKET}/${encodedKey}`;
}

/**
 * Builds the public URL for a stored cover. Kept as a named helper because the
 * shelf code reads it directly.
 */
export function getNotebookCoverUrl(key: string | null): string | null {
  return getStorageObjectUrl(key);
}
