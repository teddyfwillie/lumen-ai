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

/**
 * Builds the public URL for a stored cover. The endpoint is branch-scoped, so
 * this is derived at read time rather than persisted with the notebook row.
 */
export function getNotebookCoverUrl(key: string | null): string | null {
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
