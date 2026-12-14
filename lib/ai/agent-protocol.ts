/**
 * Wire format shared by the agent route and the chat panel.
 *
 * The route streams newline-delimited SSE events. Keeping the event union in
 * one place makes the client parser exhaustive and the server writer typed.
 */

import type { SelectionPayload } from "@/lib/notebooks/selection";

export type AgentMode = "chat" | "write";

export type AgentToolName =
  | "add_element"
  | "add_diagram"
  | "update_element"
  | "create_page";

export type AgentToolCall = {
  id: string;
  name: string;
  input: unknown;
};

export type AgentStreamEvent =
  | { type: "text"; text: string }
  | { type: "tool-start"; id: string; name: string }
  | {
      type: "tool-call";
      id: string;
      name: string;
      input: unknown;
    }
  | { type: "error"; message: string }
  | { type: "done"; finishReason?: string };

export type AgentContextPayload = {
  pageId: string | null;
  pageNumber: number;
  pageCount: number;
  template: string;
  templateLabel: string;
  summary: string;
  elementDigest: string;
  notebookTitle: string;
};

export type AgentAttachmentPayload = {
  name: string;
  kind: string;
  text: string;
  /** Structured notebook selection attached from the AI Cursor. */
  selection?: SelectionPayload;
};

export type AgentChatMessage = {
  role: "user" | "assistant";
  content: string;
};
