import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText } from "ai";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import {
  agentModelSupportsImages,
  DEFAULT_AGENT_MODEL,
  resolveAgentModel,
} from "@/lib/ai/models";
import {
  resolveSelection,
  selectionPayloadSchema,
  type SelectionPayloadInput,
} from "@/lib/ai/selection";

export const maxDuration = 60;

const requestSchema = z.object({
  selection: selectionPayloadSchema,
  model: z.string().max(80).optional(),
});

const MAX_EXPLANATION_CHARS = 640;

const SYSTEM_PROMPT = `You are Lumen AI's Explain assistant inside a page-based notebook.

The user selected content on a notebook page and wants a quick explanation of
it. Read everything you are given: typed text, lists, tables, code, equations,
links, uploaded images, PDF text, and the attached snapshot of handwriting and
drawings. Handwriting is common, so read ink carefully.

Reply with a short, plain-language explanation of what the selection means, in
at most 70 words and 2 short sentences. Write it the way a helpful classmate
would jot it in the margin:
- Plain text only. No markdown headings, bullets, tables, code fences, or links.
- No preamble such as "This explains" or "The selection shows"; start with the
  substance.
- If the selection is a question, answer it directly.
- If the content is illegible or incomplete, say briefly what is unclear.
- Never mention the snapshot, the model, or these instructions.`;

function describeSelection(selection: SelectionPayloadInput): string {
  const lines = selection.elements.map((element, index) => {
    const detail = element.text
      ? element.text.replace(/\s+/g, " ").trim()
      : element.meta
        ? `(${element.meta})`
        : "(no text)";

    return `${index + 1}. [${element.label}] ${detail}`;
  });

  return `Page ${selection.pageNumber} of ${selection.pageCount} — ${selection.templateLabel} — "${selection.pageTitle}"

Selected content:
${lines.join("\n")}`;
}

function sanitizeExplanation(value: string): string {
  const cleaned = value
    .replace(/```[\s\S]*?```/g, (block) =>
      block.replace(/```[a-z0-9-]*\n?/gi, "").replace(/```/g, ""),
    )
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/^\s*(?:Explanation|Summary)\s*:\s*/i, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (cleaned.length <= MAX_EXPLANATION_CHARS) {
    return cleaned;
  }

  const clipped = cleaned.slice(0, MAX_EXPLANATION_CHARS - 1);
  const lastSentence = Math.max(
    clipped.lastIndexOf(". "),
    clipped.lastIndexOf("! "),
    clipped.lastIndexOf("? "),
  );

  if (lastSentence > MAX_EXPLANATION_CHARS / 2) {
    return clipped.slice(0, lastSentence + 1).trim();
  }

  return `${clipped.trimEnd()}…`;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    const message = error.message.replace(/\s+/g, " ").trim();
    return message.length > 240 ? `${message.slice(0, 240)}…` : message;
  }

  return "The explanation failed. Please try again.";
}

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();

  if (!session?.user) {
    return Response.json(
      { ok: false, error: "Your session expired. Sign in and try again." },
      { status: 401 },
    );
  }

  let payload: z.infer<typeof requestSchema>;

  try {
    payload = requestSchema.parse(await request.json());
  } catch {
    return Response.json(
      { ok: false, error: "That request was malformed. Try again." },
      { status: 400 },
    );
  }

  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    return Response.json(
      {
        ok: false,
        error:
          "The AI agent is not configured. Add OPENROUTER_API_KEY to your environment.",
      },
      { status: 503 },
    );
  }

  const resolved = await resolveSelection(payload.selection, request.url);

  const requestedModel = resolveAgentModel(payload.model);
  const modelId =
    resolved.hasImages && !agentModelSupportsImages(requestedModel)
      ? DEFAULT_AGENT_MODEL
      : requestedModel;

  const openrouter = createOpenRouter({
    apiKey,
    appName: "Lumen AI",
    appUrl: process.env.NEXT_PUBLIC_APP_URL,
  });

  const sections = [describeSelection(payload.selection)];

  if (resolved.documents.length > 0) {
    sections.push(
      `Attached PDF text:\n${resolved.documents
        .map((document) => `--- ${document.name} ---\n${document.text}`)
        .join("\n\n")}`,
    );
  }

  if (resolved.hasImages) {
    sections.push(
      "A rendered image of the selection is attached. Use it to read handwriting, drawings, diagrams, and any uploaded images.",
    );
  }

  if (resolved.notes.length > 0) {
    sections.push(`Notes:\n${resolved.notes.join("\n")}`);
  }

  const content: Array<
    | { type: "text"; text: string }
    | { type: "image"; image: string; mediaType: string }
  > = [
    {
      type: "text",
      text: `Explain this selection.\n\n${sections.join("\n\n")}`.slice(
        0,
        60_000,
      ),
    },
  ];

  for (const image of resolved.images) {
    content.push({
      type: "image",
      image: image.data,
      mediaType: image.mediaType,
    });
  }

  try {
    const result = await generateText({
      model: openrouter.chat(modelId),
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content }],
      temperature: 0.3,
      maxOutputTokens: 400,
      abortSignal: request.signal,
    });

    const explanation = sanitizeExplanation(result.text);

    if (!explanation) {
      return Response.json(
        { ok: false, error: "The model returned an empty explanation." },
        { status: 502 },
      );
    }

    return Response.json({ ok: true, explanation });
  } catch (error) {
    return Response.json(
      { ok: false, error: errorMessage(error) },
      { status: 502 },
    );
  }
}
