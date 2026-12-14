import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { stepCountIs, streamText } from "ai";
import { z } from "zod";

import { auth } from "@/lib/auth/server";
import { agentTools } from "@/lib/ai/agent-tools";
import type { AgentStreamEvent } from "@/lib/ai/agent-protocol";
import { wantsNotebookDiagram } from "@/lib/ai/intent";
import { resolveAgentModel } from "@/lib/ai/models";
import { buildAgentSystemPrompt } from "@/lib/ai/prompt";

export const maxDuration = 60;

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(20_000),
});

const contextSchema = z.object({
  pageId: z.string().max(80).nullable(),
  pageNumber: z.number().int().min(0).max(10_000),
  pageCount: z.number().int().min(1).max(10_000),
  template: z.string().max(60),
  templateLabel: z.string().max(80),
  summary: z.string().max(8_000),
  elementDigest: z.string().max(16_000),
  notebookTitle: z.string().max(200),
});

const attachmentSchema = z.object({
  name: z.string().max(255),
  kind: z.string().max(20),
  text: z.string().max(160_000),
});

const requestSchema = z.object({
  messages: z.array(messageSchema).min(1).max(24),
  mode: z.enum(["chat", "write"]).default("chat"),
  model: z.string().max(80).optional(),
  context: contextSchema,
  attachment: attachmentSchema.optional(),
});

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    const message = error.message.replace(/\s+/g, " ").trim();
    return message.length > 240 ? `${message.slice(0, 240)}…` : message;
  }

  return "The agent request failed. Please try again.";
}

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();

  if (!session?.user) {
    return Response.json(
      { error: "Your session expired. Sign in and try again." },
      { status: 401 },
    );
  }

  let payload: z.infer<typeof requestSchema>;

  try {
    payload = requestSchema.parse(await request.json());
  } catch {
    return Response.json(
      { error: "That request was malformed. Try again." },
      { status: 400 },
    );
  }

  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    return Response.json(
      {
        error:
          "The AI agent is not configured. Add OPENROUTER_API_KEY to your environment.",
      },
      { status: 503 },
    );
  }

  const modelId = resolveAgentModel(payload.model);
  const openrouter = createOpenRouter({
    apiKey,
    appName: "Lumen AI",
    appUrl: process.env.NEXT_PUBLIC_APP_URL,
  });

  // Requests to draw a diagram always get write tools, even if the client
  // sent chat mode. This keeps the route correct for any API caller.
  const lastUserText =
    [...payload.messages].reverse().find((message) => message.role === "user")
      ?.content ?? "";
  const mode =
    payload.mode === "chat" && wantsNotebookDiagram(lastUserText)
      ? "write"
      : payload.mode;

  const system = buildAgentSystemPrompt({
    context: payload.context,
    mode,
    attachment: payload.attachment,
  });

  function createStream() {
    try {
      return {
        ok: true as const,
        result: streamText({
          model: openrouter.chat(modelId),
          system,
          messages: payload.messages,
          tools: mode === "write" ? agentTools : undefined,
          // One tool round plus a short closing message. Tool results are
          // acknowledged by the server; the real edits are staged client-side.
          stopWhen: mode === "write" ? stepCountIs(2) : undefined,
          temperature: 0.4,
          maxOutputTokens: 4_000,
          abortSignal: request.signal,
        }),
      };
    } catch (error) {
      return { ok: false as const, error: errorMessage(error) };
    }
  }

  const created = createStream();

  if (!created.ok) {
    return Response.json({ error: created.error }, { status: 502 });
  }

  const result = created.result;

  const encoder = new TextEncoder();
  let closed = false;
  let finishReason: string | undefined;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      function send(event: AgentStreamEvent) {
        if (closed) {
          return;
        }

        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      }

      try {
        for await (const part of result.stream) {
          if (request.signal.aborted) {
            break;
          }

          switch (part.type) {
            case "text-delta":
              if (part.text) {
                send({ type: "text", text: part.text });
              }
              break;

            case "tool-input-start":
              send({
                type: "tool-start",
                id: part.id,
                name: part.toolName,
              });
              break;

            case "tool-call":
              send({
                type: "tool-call",
                id: part.toolCallId,
                name: part.toolName,
                input: part.input,
              });
              break;

            case "error":
              send({ type: "error", message: errorMessage(part.error) });
              break;

            case "finish":
              finishReason = part.finishReason;
              break;

            default:
              break;
          }
        }

        send({ type: "done", finishReason });
      } catch (error) {
        if (!request.signal.aborted) {
          send({ type: "error", message: errorMessage(error) });
          send({ type: "done" });
        }
      } finally {
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
