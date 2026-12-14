import { Buffer } from "node:buffer";

import { auth } from "@/lib/auth/server";
import {
  getAgentAttachmentKind,
  MAX_AGENT_ATTACHMENT_BYTES,
  MAX_AGENT_ATTACHMENT_TEXT,
} from "@/lib/ai/attachments";

export const maxDuration = 60;

function normalizeText(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function extractPdf(buffer: Buffer): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: true });

  return text;
}

async function extractDocx(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const { value } = await mammoth.extractRawText({ buffer });

  return value;
}

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();

  if (!session?.user) {
    return Response.json(
      { ok: false, error: "Your session expired. Sign in and try again." },
      { status: 401 },
    );
  }

  let formData: FormData;
  const declaredSize = Number(request.headers.get("content-length") ?? "0");

  if (declaredSize > MAX_AGENT_ATTACHMENT_BYTES + 1_000_000) {
    return Response.json(
      { ok: false, error: "Documents must be 5 MB or smaller." },
      { status: 413 },
    );
  }

  try {
    formData = await request.formData();
  } catch {
    return Response.json(
      { ok: false, error: "We couldn't read that upload." },
      { status: 400 },
    );
  }

  const entry = formData.get("file");

  if (!entry || typeof entry === "string") {
    return Response.json(
      { ok: false, error: "Pick a document to attach." },
      { status: 400 },
    );
  }

  const file = entry as File;
  const kind = getAgentAttachmentKind(file.name);

  if (!kind) {
    return Response.json(
      {
        ok: false,
        error: "Attach a PDF, DOCX, TXT, or Markdown file.",
      },
      { status: 415 },
    );
  }

  if (file.size > MAX_AGENT_ATTACHMENT_BYTES) {
    return Response.json(
      { ok: false, error: "Documents must be 5 MB or smaller." },
      { status: 413 },
    );
  }

  let rawText = "";

  try {
    const buffer = Buffer.from(await file.arrayBuffer());

    if (kind === "pdf") {
      rawText = await extractPdf(buffer);
    } else if (kind === "docx") {
      rawText = await extractDocx(buffer);
    } else {
      rawText = buffer.toString("utf8");
    }
  } catch {
    return Response.json(
      {
        ok: false,
        error:
          kind === "pdf"
            ? "We couldn't read that PDF. It may be encrypted or image-only."
            : "We couldn't read that document. Try exporting it again.",
      },
      { status: 422 },
    );
  }

  const text = normalizeText(rawText);

  if (text.length < 10) {
    return Response.json(
      {
        ok: false,
        error:
          "That document has no readable text. Scanned PDFs need OCR before uploading.",
      },
      { status: 422 },
    );
  }

  const truncated = text.length > MAX_AGENT_ATTACHMENT_TEXT;
  const clipped = truncated ? text.slice(0, MAX_AGENT_ATTACHMENT_TEXT) : text;

  return Response.json({
    ok: true,
    attachment: {
      name: file.name.slice(0, 255),
      kind,
      size: file.size,
      chars: clipped.length,
      text: clipped,
      truncated,
    },
  });
}
