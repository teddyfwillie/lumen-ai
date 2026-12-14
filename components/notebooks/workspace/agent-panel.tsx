"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  AiSparklesIcon,
  ArrowDown01Icon,
  ArrowUp02Icon,
  Attachment01Icon,
  BubbleChatIcon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  Delete02Icon,
  FileAttachmentIcon,
  Flowchart01Icon,
  FunctionIcon,
  Idea01Icon,
  ListViewIcon,
  Loading03Icon,
  MagicWand01Icon,
  PencilEdit02Icon,
  Quiz01Icon,
  RefreshIcon,
  SearchList01Icon,
  SourceCodeIcon,
  SquareStopIcon,
  Table01Icon,
  TextFontIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  previewChangeCount,
  type NotebookDoc,
} from "@/hooks/use-notebook-doc";
import type {
  AgentAttachmentPayload,
  AgentMode,
  AgentStreamEvent,
} from "@/lib/ai/agent-protocol";
import {
  AGENT_ATTACHMENT_ACCEPT,
  MAX_AGENT_ATTACHMENT_BYTES,
  attachmentKindLabel,
  isSupportedAgentAttachment,
} from "@/lib/ai/attachments";
import { wantsNotebookDiagram } from "@/lib/ai/intent";
import { AGENT_MODELS, DEFAULT_AGENT_MODEL } from "@/lib/ai/models";
import {
  type AgentSuggestion,
  type AgentSuggestionIcon,
} from "@/lib/notebooks/agent-context";
import {
  selectionSummary,
  type AgentSelectionAttachment,
} from "@/lib/notebooks/selection";
import { createPageToolSchema } from "@/lib/notebooks/elements";
import { cn } from "@/lib/utils";

export type AgentPendingSelection = {
  token: number;
  attachment: AgentSelectionAttachment;
};

type AgentPanelProps = {
  open: boolean;
  notebookTitle: string;
  doc: NotebookDoc;
  onClose: () => void;
  /** Selection handed over by the AI Cursor; consumed once per token. */
  pendingSelection?: AgentPendingSelection | null;
  onPendingSelectionConsumed?: (token: number) => void;
};

type MessageChanges = {
  adds: number;
  updates: number;
  pages: number;
  diagrams: number;
};

type AgentChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "streaming" | "done" | "error";
  changes?: MessageChanges;
  stopped?: boolean;
  /** Live tool status, e.g. "Drawing your diagram…". */
  activity?: string;
};

type AttachmentState = AgentAttachmentPayload & {
  size: number;
  chars: number;
  truncated: boolean;
};

type SelectionState = {
  text: string;
  top: number;
  left: number;
};

const SUGGESTION_ICONS: Record<AgentSuggestionIcon, IconSvgElement> = {
  summary: SearchList01Icon,
  notes: TextFontIcon,
  diagram: Flowchart01Icon,
  code: SourceCodeIcon,
  table: Table01Icon,
  equation: FunctionIcon,
  quiz: Quiz01Icon,
  brainstorm: Idea01Icon,
  list: ListViewIcon,
};

function newMessageId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `msg-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
}

function subscribeNoop() {
  return () => {};
}

function readTarget(input: unknown): "current" | "new" {
  if (
    input &&
    typeof input === "object" &&
    "target" in input &&
    (input as { target?: unknown }).target === "new"
  ) {
    return "new";
  }

  return "current";
}

function changesLabel(changes: MessageChanges): string {
  const parts: string[] = [];

  if (changes.diagrams > 0) {
    parts.push(
      `${changes.diagrams} diagram${changes.diagrams === 1 ? "" : "s"}`,
    );
  }

  if (changes.adds > 0) {
    parts.push(`${changes.adds} element${changes.adds === 1 ? "" : "s"}`);
  }

  if (changes.updates > 0) {
    parts.push(`${changes.updates} update${changes.updates === 1 ? "" : "s"}`);
  }

  if (changes.pages > 0) {
    parts.push(`${changes.pages} new page${changes.pages === 1 ? "" : "s"}`);
  }

  return parts.join(" · ");
}

const TOOL_ACTIVITY: Record<string, string> = {
  add_diagram: "Drawing your diagram on the page…",
  add_element: "Writing to the page…",
  update_element: "Updating the page…",
  create_page: "Creating a new page…",
};

function extractSsePayloads(chunk: string): string[] {
  return chunk
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);
}

/**
 * Chat, document questions, and write-mode notebook edits.
 *
 * The panel owns the conversation and the stream parser; every notebook edit
 * is delegated to `useNotebookDoc`, which stages it as a single undoable
 * preview that the user keeps or discards on the page.
 */
export function AgentPanel({
  open,
  notebookTitle,
  doc,
  onClose,
  pendingSelection,
  onPendingSelectionConsumed,
}: AgentPanelProps) {
  const [messages, setMessages] = useState<AgentChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<AgentMode>("chat");
  const [model, setModel] = useState(DEFAULT_AGENT_MODEL);
  const [isStreaming, setIsStreaming] = useState(false);
  const [attachment, setAttachment] = useState<AttachmentState | null>(null);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const newPageIdRef = useRef<string | null>(null);
  const toolCountsRef = useRef<MessageChanges>({
    adds: 0,
    updates: 0,
    pages: 0,
    diagrams: 0,
  });
  const firstToolErrorRef = useRef<string | null>(null);
  const consumedSelectionRef = useRef<number | null>(null);

  const selectedModel =
    AGENT_MODELS.find((item) => item.id === model) ?? AGENT_MODELS[0];
  const suggestions = doc.context.suggestions.slice(0, 4);
  const summaryLines = doc.context.summary
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  useEffect(() => {
    if (!open) {
      return;
    }

    const timer = window.setTimeout(() => {
      setSelection(null);
      textareaRef.current?.focus();
    }, 180);

    stickToBottomRef.current = true;
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !pendingSelection) {
      return;
    }

    if (consumedSelectionRef.current === pendingSelection.token) {
      return;
    }

    consumedSelectionRef.current = pendingSelection.token;
    const incoming = pendingSelection.attachment;

    setAttachment({
      name: incoming.name,
      kind: "selection",
      text: incoming.text,
      selection: incoming.selection,
      size: 0,
      chars: incoming.text.length,
      truncated: false,
    });
    setMode("chat");
    onPendingSelectionConsumed?.(pendingSelection.token);

    const timer = window.setTimeout(() => textareaRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [onPendingSelectionConsumed, open, pendingSelection]);

  useEffect(() => {
    if (!open || !stickToBottomRef.current) {
      return;
    }

    endRef.current?.scrollIntoView({
      behavior: isStreaming ? "auto" : "smooth",
      block: "end",
    });
  }, [messages, isStreaming, open]);

  useEffect(() => {
    if (!selection) {
      return;
    }

    function handleSelectionChange() {
      const current = window.getSelection();

      if (!current || current.isCollapsed || !current.toString().trim()) {
        setSelection(null);
      }
    }

    document.addEventListener("selectionchange", handleSelectionChange);
    return () =>
      document.removeEventListener("selectionchange", handleSelectionChange);
  }, [selection]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const noteToolError = useCallback((message: string) => {
    if (!firstToolErrorRef.current) {
      firstToolErrorRef.current = message;
    }
  }, []);

  const handleEvent = useCallback(
    async (event: AgentStreamEvent, assistantId: string, runMode: AgentMode) => {
      if (event.type === "text") {
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantId
              ? { ...message, content: message.content + event.text }
              : message,
          ),
        );
        return;
      }

      if (event.type === "error") {
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantId
              ? {
                  ...message,
                  status: "error",
                  content: message.content || event.message,
                  activity: undefined,
                }
              : message,
          ),
        );
        return;
      }

      if (event.type === "tool-start") {
        if (runMode === "write") {
          setMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? {
                    ...message,
                    activity:
                      TOOL_ACTIVITY[event.name] ?? "Updating the page…",
                  }
                : message,
            ),
          );
        }
        return;
      }

      if (event.type !== "tool-call" || runMode !== "write") {
        return;
      }

      if (event.name === "create_page") {
        if (newPageIdRef.current || doc.hasPreviewNow()) {
          noteToolError(
            "The agent tried to create more than one page in a single run.",
          );
          return;
        }

        const parsed = createPageToolSchema.safeParse(event.input);

        if (!parsed.success) {
          noteToolError("The agent sent an invalid page request.");
          return;
        }

        const result = await doc.createPage(
          parsed.data.template ?? doc.context.template,
        );

        if (!result.ok) {
          noteToolError(result.error);
          return;
        }

        newPageIdRef.current = result.pageId;
        toolCountsRef.current.pages += 1;

        const title = parsed.data.title?.trim();

        if (title) {
          const titleResult = await doc.stageAddElement(
            {
              type: "text",
              text: title.slice(0, 200),
              headingLevel: 1,
              target: "current",
            },
            result.pageId,
          );

          if (titleResult.ok) {
            toolCountsRef.current.adds += 1;
          } else {
            noteToolError(titleResult.error);
          }
        }

        return;
      }

      if (event.name === "add_element") {
        const target = readTarget(event.input);
        const pageId = target === "new" ? newPageIdRef.current : null;

        if (target === "new" && !pageId) {
          noteToolError(
            "The agent tried to fill a page before creating it. Ask it to try again.",
          );
          return;
        }

        const result = await doc.stageAddElement(event.input, pageId);

        if (result.ok) {
          toolCountsRef.current.adds += result.added;
        } else {
          noteToolError(result.error);
        }

        return;
      }

      if (event.name === "add_diagram") {
        const target = readTarget(event.input);
        const pageId = target === "new" ? newPageIdRef.current : null;

        if (target === "new" && !pageId) {
          noteToolError(
            "The agent tried to draw on a page before creating it. Ask it to try again.",
          );
          return;
        }

        const result = await doc.stageDiagram(event.input, pageId);

        if (result.ok) {
          toolCountsRef.current.diagrams += 1;
        } else {
          noteToolError(result.error);
        }

        return;
      }

      if (event.name === "update_element") {
        const target = readTarget(event.input);
        const pageId = target === "new" ? newPageIdRef.current : null;

        if (target === "new" && !pageId) {
          noteToolError(
            "The agent tried to update a page before creating it. Ask it to try again.",
          );
          return;
        }

        const result = doc.stageUpdateElement(event.input, pageId);

        if (result.ok) {
          toolCountsRef.current.updates += 1;
        } else {
          noteToolError(result.error);
        }
      }
    },
    [doc, noteToolError],
  );

  const sendMessage = useCallback(
    async (rawPrompt?: string) => {
      const text = (rawPrompt ?? input).trim();

      if (!text || isStreaming || attachmentBusy) {
        return;
      }

      if (text.length > 20_000) {
        toast.error("That message is too long. Keep it under 20,000 characters.");
        return;
      }

      // Diagram requests always run in write mode. Otherwise the model only
      // has chat tools and answers with text instead of drawing on the page.
      const runMode: AgentMode =
        mode === "chat" && wantsNotebookDiagram(text) ? "write" : mode;

      if (runMode === "write" && doc.hasPreviewNow()) {
        toast.error("Keep or discard the current preview first.", {
          description:
            "Each agent run is one undo step, so resolve this preview before starting another.",
        });
        return;
      }

      const fresh = doc.getFreshContext();

      if (!fresh.pageId) {
        toast.error("Open a page before asking the agent.");
        return;
      }

      const userMessage: AgentChatMessage = {
        id: newMessageId(),
        role: "user",
        content: text,
        status: "done",
      };
      const assistantId = newMessageId();
      const assistantMessage: AgentChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        status: "streaming",
      };
      const history = [...messages, userMessage]
        .filter(
          (message) =>
            message.status !== "error" && message.content.trim().length > 0,
        )
        .slice(-20)
        .map((message) => ({
          role: message.role,
          content: message.content,
        }));

      while (history.length > 0 && history[0].role !== "user") {
        history.shift();
      }

      setMessages((current) => [...current, userMessage, assistantMessage]);
      setInput("");
      setSelection(null);
      stickToBottomRef.current = true;
      setIsStreaming(true);
      newPageIdRef.current = null;
      toolCountsRef.current = {
        adds: 0,
        updates: 0,
        pages: 0,
        diagrams: 0,
      };
      firstToolErrorRef.current = null;

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const response = await fetch("/api/agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            messages: history,
            mode: runMode,
            model,
            context: {
              ...fresh,
              notebookTitle,
            },
            attachment: attachment
              ? {
                  name: attachment.name,
                  kind: attachment.kind,
                  text: attachment.text,
                  selection: attachment.selection,
                }
              : undefined,
          }),
        });

        if (!response.ok) {
          let message = "The agent request failed. Please try again.";

          try {
            const payload = (await response.json()) as { error?: string };

            if (payload.error) {
              message = payload.error;
            }
          } catch {
            // Keep the fallback message.
          }

          throw new Error(message);
        }

        if (!response.body) {
          throw new Error("The agent returned an empty response.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        async function consume(flush: boolean) {
          const chunks = buffer.split("\n\n");

          if (flush) {
            buffer = "";
          } else {
            buffer = chunks.pop() ?? "";
          }

          for (const chunk of chunks) {
            for (const payload of extractSsePayloads(chunk)) {
              let event: AgentStreamEvent;

              try {
                event = JSON.parse(payload) as AgentStreamEvent;
              } catch {
                continue;
              }

              await handleEvent(event, assistantId, runMode);
            }
          }
        }

        while (true) {
          const { value, done } = await reader.read();

          if (done) {
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          await consume(false);
        }

        buffer += decoder.decode();
        await consume(true);

        const counts = toolCountsRef.current;
        const hasChanges =
          counts.adds > 0 ||
          counts.updates > 0 ||
          counts.pages > 0 ||
          counts.diagrams > 0;

        setMessages((current) =>
          current.map((message) => {
            if (message.id !== assistantId) {
              return message;
            }

            if (message.status === "error") {
              return message;
            }

            const fallback = hasChanges
              ? "I staged the changes on the page. Review the outlined elements, then keep or discard them."
              : "I couldn't produce a response. Try rephrasing your question.";

            return {
              ...message,
              status: "done",
              content: message.content.trim() || fallback,
              changes: hasChanges ? { ...counts } : undefined,
              activity: undefined,
            };
          }),
        );
      } catch (error) {
        if (controller.signal.aborted) {
          const stoppedCounts = toolCountsRef.current;
          const stoppedHasChanges =
            stoppedCounts.adds > 0 ||
            stoppedCounts.updates > 0 ||
            stoppedCounts.pages > 0 ||
            stoppedCounts.diagrams > 0;

          setMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? {
                    ...message,
                    status: "done",
                    stopped: true,
                    content: message.content.trim() || "Stopped.",
                    changes: stoppedHasChanges
                      ? { ...stoppedCounts }
                      : message.changes,
                    activity: undefined,
                  }
                : message,
            ),
          );
        } else {
          const message =
            error instanceof Error && error.message
              ? error.message
              : "The agent request failed. Please try again.";

          setMessages((current) =>
            current.map((item) =>
              item.id === assistantId
                ? {
                    ...item,
                    status: "error",
                    content: item.content.trim() || message,
                    activity: undefined,
                  }
                : item,
            ),
          );
        }
      } finally {
        setIsStreaming(false);
        abortRef.current = null;

        if (firstToolErrorRef.current) {
          toast.error(firstToolErrorRef.current);
          firstToolErrorRef.current = null;
        }
      }
    },
    [
      attachment,
      attachmentBusy,
      doc,
      handleEvent,
      input,
      isStreaming,
      messages,
      mode,
      model,
      notebookTitle,
    ],
  );

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) {
      return;
    }

    if (event.nativeEvent.isComposing) {
      return;
    }

    event.preventDefault();
    void sendMessage();
  }

  function stopStreaming() {
    abortRef.current?.abort();
  }

  function resetChat() {
    if (isStreaming) {
      abortRef.current?.abort();
    }

    setMessages([]);
    setInput("");
    setSelection(null);
    stickToBottomRef.current = true;
    doc.refreshContext();
    textareaRef.current?.focus();
  }

  function keepChanges() {
    const result = doc.keepPreview();

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    toast.success(
      `${result.count} change${result.count === 1 ? "" : "s"} added to the notebook`,
      {
        description:
          result.skipped > 0
            ? `${result.skipped} item${result.skipped === 1 ? "" : "s"} didn't fit and ${result.skipped === 1 ? "was" : "were"} skipped.`
            : "You can undo this as a single step.",
      },
    );
  }

  async function discardChanges() {
    await doc.discardPreview();
    toast.success("Agent preview discarded");
  }

  async function addReplyToNotebook(message: AgentChatMessage) {
    const result = await doc.stageMarkdown(message.content);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    toast.success(
      result.truncated
        ? "Added what fit (notebook page limit reached)"
        : "Added to preview",
      {
        description: "Review the outlined elements on the page, then keep or discard.",
        action: {
          label: "Keep",
          onClick: keepChanges,
        },
      },
    );
  }

  function copyReply(message: AgentChatMessage) {
    void navigator.clipboard
      .writeText(message.content)
      .then(() => toast.success("Reply copied", { duration: 1_400 }))
      .catch(() => toast.error("Couldn't copy the reply"));
  }

  async function addSelection(asSticky: boolean) {
    if (!selection) {
      return;
    }

    const selected = selection;
    const result = await doc.stageSelection(selected.text, asSticky);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    toast.success(asSticky ? "Selection added as a sticky" : "Selection added", {
      description: "Review the preview on the page, then keep or discard.",
      action: { label: "Keep", onClick: keepChanges },
    });
    clearSelection();
  }

  function askFollowUp() {
    if (!selection) {
      return;
    }

    const quote = selection.text.replace(/\s+/g, " ").trim().slice(0, 600);

    setInput(`About this excerpt:\n“${quote}”\n\n`);
    clearSelection();
    textareaRef.current?.focus();

    window.requestAnimationFrame(() => {
      const textarea = textareaRef.current;

      if (textarea) {
        const end = textarea.value.length;
        textarea.setSelectionRange(end, end);
      }
    });
  }

  function clearSelection() {
    setSelection(null);
    window.getSelection()?.removeAllRanges();
  }

  function captureSelection(
    event: React.MouseEvent<HTMLDivElement> | React.KeyboardEvent<HTMLDivElement>,
  ) {
    const container = event.currentTarget;
    const current = window.getSelection();

    if (!current || current.isCollapsed) {
      setSelection(null);
      return;
    }

    const text = current.toString().replace(/\s+/g, " ").trim();

    if (text.length < 2) {
      setSelection(null);
      return;
    }

    const anchor = current.anchorNode;

    if (!anchor || !container.contains(anchor)) {
      setSelection(null);
      return;
    }

    const range = current.getRangeAt(0);
    const rect = range.getBoundingClientRect();

    if (rect.width === 0 && rect.height === 0) {
      setSelection(null);
      return;
    }

    setSelection({
      text: text.slice(0, 4_000),
      top: Math.min(rect.bottom + 8, window.innerHeight - 150),
      left: Math.min(Math.max(8, rect.left), window.innerWidth - 248),
    });
  }

  async function uploadAttachment(file: File) {
    if (!isSupportedAgentAttachment(file)) {
      toast.error("Attach a PDF, DOCX, TXT, or Markdown file up to 5 MB.");
      return;
    }

    setAttachmentBusy(true);

    try {
      const data = new FormData();
      data.set("file", file);

      const response = await fetch("/api/agent/attachments", {
        method: "POST",
        body: data,
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        attachment?: AttachmentState;
      };

      if (!response.ok || !payload.ok || !payload.attachment) {
        throw new Error(payload.error ?? "We couldn't read that document.");
      }

      setAttachment(payload.attachment);
      toast.success("Document attached", {
        description: `${payload.attachment.name} · ${payload.attachment.chars.toLocaleString()} characters${payload.attachment.truncated ? " (trimmed)" : ""}`,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "We couldn't read that document.",
      );
    } finally {
      setAttachmentBusy(false);
    }
  }

  return (
    <aside
      aria-label="AI agent"
      aria-hidden={!open}
      inert={mounted ? !open : undefined}
      className={cn(
        "flex h-full min-h-0 w-full flex-col bg-background",
        !open && "pointer-events-none",
      )}
    >
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border/70 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-[0_10px_24px_-14px_rgba(124,58,237,0.9)]">
            <HugeiconsIcon icon={AiSparklesIcon} size={17} strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold tracking-tight">AI Agent</p>
            <p className="truncate text-[10px] text-muted-foreground">
              {doc.context.title}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <IconButton
            label="Start a new chat"
            icon={RefreshIcon}
            onClick={resetChat}
            disabled={messages.length === 0 && !isStreaming}
          />
          <IconButton label="Close agent" icon={Cancel01Icon} onClick={onClose} />
        </div>
      </div>

      <div
        ref={scrollRef}
        onScroll={() => {
          setSelection(null);

          const element = scrollRef.current;

          if (element) {
            stickToBottomRef.current =
              element.scrollHeight - element.scrollTop - element.clientHeight <
              96;
          }
        }}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-4 [scrollbar-color:#d6d3d1_transparent] [scrollbar-width:thin]"
      >
        {messages.length === 0 ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border/70 bg-gradient-to-br from-violet-50/80 via-background to-background p-3.5 shadow-sm dark:from-violet-950/20">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[9px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
                  Current page
                </span>
                <button
                  type="button"
                  onClick={doc.refreshContext}
                  aria-label="Refresh page context"
                  title="Refresh page context"
                  className="flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                >
                  <HugeiconsIcon icon={RefreshIcon} size={12} strokeWidth={1.9} />
                </button>
              </div>
              <p className="mt-1 text-[13px] font-semibold text-foreground">
                {doc.context.title}
              </p>
              <div className="mt-1.5 space-y-0.5">
                {summaryLines.map((line, index) => (
                  <p
                    key={`${index}-${line.slice(0, 12)}`}
                    className="line-clamp-2 text-[10.5px] leading-relaxed text-muted-foreground"
                  >
                    {line}
                  </p>
                ))}
              </div>
            </div>

            <div>
              <p className="px-0.5 text-[9px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
                Suggested
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {suggestions.map((suggestion) => (
                  <SuggestionChip
                    key={suggestion.id}
                    suggestion={suggestion}
                    disabled={isStreaming}
                    onClick={() => void sendMessage(suggestion.prompt)}
                  />
                ))}
              </div>
            </div>

            {mode === "write" ? (
              <div className="flex items-start gap-2 rounded-xl border border-violet-200/80 bg-violet-50/60 p-2.5 text-[10.5px] leading-relaxed text-violet-900 dark:border-violet-400/20 dark:bg-violet-950/20 dark:text-violet-200">
                <HugeiconsIcon
                  icon={MagicWand01Icon}
                  size={14}
                  strokeWidth={1.8}
                  className="mt-0.5 shrink-0"
                />
                <p>
                  Write mode edits the page directly. Every run appears as an
                  outlined preview, and keeping it counts as one undo step.
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {messages.map((message) =>
              message.role === "user" ? (
                <UserMessage key={message.id} message={message} />
              ) : (
                <AssistantMessage
                  key={message.id}
                  message={message}
                  onAddToNotebook={() => addReplyToNotebook(message)}
                  onCopy={() => copyReply(message)}
                  onCaptureSelection={captureSelection}
                />
              ),
            )}
          </div>
        )}

        <div ref={endRef} className="h-1" />
      </div>

      <div className="shrink-0 border-t border-border/70 bg-background/95 p-2.5 backdrop-blur">
        {doc.preview ? (
          <div className="mb-1.5 flex items-center gap-2 rounded-xl border border-violet-300/70 bg-violet-50/70 p-2 dark:border-violet-400/25 dark:bg-violet-950/25">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-violet-600/10 text-violet-700 dark:text-violet-300">
              <HugeiconsIcon
                icon={MagicWand01Icon}
                size={14}
                strokeWidth={1.9}
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold text-violet-900 dark:text-violet-200">
                {previewChangeCount(doc.preview)} changes
                ready
              </p>
              <p className="truncate text-[9.5px] text-violet-700/70 dark:text-violet-300/70">
                Review the outlined elements on the page.
              </p>
            </div>
            <button
              type="button"
              onClick={discardChanges}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-[10px] font-medium text-violet-700/80 transition-colors hover:bg-white/70 hover:text-violet-900 dark:hover:bg-white/10 dark:hover:text-violet-100"
            >
              <HugeiconsIcon icon={Delete02Icon} size={11} strokeWidth={1.9} />
              Discard
            </button>
            <button
              type="button"
              onClick={keepChanges}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-violet-600 px-2.5 text-[10px] font-semibold text-white shadow-sm transition-colors hover:bg-violet-700"
            >
              <HugeiconsIcon
                icon={CheckmarkCircle02Icon}
                size={11}
                strokeWidth={2}
              />
              Keep
            </button>
          </div>
        ) : null}

        {attachment ? (
          <div className="mb-1.5 flex items-center gap-2 rounded-xl border border-border/70 bg-muted/30 p-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300">
              <HugeiconsIcon
                icon={
                  attachment.kind === "selection"
                    ? AiSparklesIcon
                    : FileAttachmentIcon
                }
                size={16}
                strokeWidth={1.7}
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-medium text-foreground">
                {attachment.name}
              </p>
              <p className="truncate text-[9.5px] text-muted-foreground">
                {attachment.kind === "selection"
                  ? `${attachmentKindLabel(attachment.kind)}${
                      attachment.selection
                        ? ` · ${selectionSummary(attachment.selection)}`
                        : ""
                    }`
                  : `${attachmentKindLabel(attachment.kind)} · ${attachment.chars.toLocaleString()} chars${attachment.truncated ? " · trimmed" : ""}`}
              </p>
            </div>
            <IconButton
              label="Remove attachment"
              icon={Delete02Icon}
              onClick={() => setAttachment(null)}
            />
          </div>
        ) : null}

        <div className="rounded-2xl border border-border/80 bg-background shadow-xs transition-[border-color,box-shadow] focus-within:border-violet-300/80 focus-within:ring-2 focus-within:ring-violet-500/10">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            rows={1}
            maxLength={20_000}
            placeholder={
              attachment?.kind === "selection"
                ? "Ask about the selected content…"
                : attachment
                  ? "Ask a question about the document or this page…"
                  : mode === "write"
                    ? "Describe what to add or change on this page…"
                    : "Ask about this page, or paste a link…"
            }
            aria-label="Message the AI agent"
            className="max-h-40 min-h-[46px] w-full resize-none bg-transparent px-3 pt-2.5 pb-1 text-[12.5px] leading-relaxed break-words outline-none placeholder:text-muted-foreground/70"
          />

          <div className="flex items-center justify-between gap-1 px-1.5 pb-1.5">
            <div className="flex items-center gap-0.5">
              <IconButton
                label="Attach a document"
                icon={Attachment01Icon}
                onClick={() => fileInputRef.current?.click()}
                disabled={attachmentBusy || isStreaming}
              />
              {attachmentBusy ? (
                <span className="inline-flex items-center gap-1 text-[9.5px] text-muted-foreground">
                  <HugeiconsIcon
                    icon={Loading03Icon}
                    size={11}
                    strokeWidth={2}
                    className="animate-spin"
                  />
                  Reading…
                </span>
              ) : null}
            </div>

            {isStreaming ? (
              <button
                type="button"
                onClick={stopStreaming}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-slate-900 px-2.5 text-[10.5px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
              >
                <HugeiconsIcon icon={SquareStopIcon} size={12} strokeWidth={2} />
                Stop
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void sendMessage()}
                disabled={!input.trim() || attachmentBusy}
                aria-label="Send message"
                className="flex size-8 items-center justify-center rounded-full bg-violet-600 text-white shadow-sm transition-all hover:bg-violet-700 disabled:pointer-events-none disabled:opacity-40"
              >
                <HugeiconsIcon icon={ArrowUp02Icon} size={16} strokeWidth={2.2} />
              </button>
            )}
          </div>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-1 px-0.5">
          <div
            role="group"
            aria-label="Agent mode"
            className="flex items-center rounded-full border border-border/80 bg-muted/40 p-0.5"
          >
            <ModeButton
              active={mode === "chat"}
              icon={BubbleChatIcon}
              label="Chat"
              title="Reply in chat"
              onClick={() => setMode("chat")}
            />
            <ModeButton
              active={mode === "write"}
              icon={PencilEdit02Icon}
              label="Write"
              title="Write to notebook"
              onClick={() => setMode("write")}
            />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  aria-label="Choose agent model"
                  className="inline-flex h-7 max-w-[146px] items-center gap-1 rounded-full px-2 text-[10px] font-medium text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                />
              }
            >
              <span className="truncate">{selectedModel.label}</span>
              <HugeiconsIcon
                icon={ArrowDown01Icon}
                size={11}
                strokeWidth={2}
                className="shrink-0"
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" sideOffset={6} className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Model</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {AGENT_MODELS.map((item) => (
                  <DropdownMenuItem
                    key={item.id}
                    onClick={() => setModel(item.id)}
                    className="gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-medium">
                        {item.label}
                      </p>
                      <p className="truncate text-[9.5px] text-muted-foreground">
                        {item.hint}
                      </p>
                    </div>
                    {item.id === model ? (
                      <HugeiconsIcon
                        icon={Tick02Icon}
                        size={12}
                        strokeWidth={2.2}
                        className="shrink-0 text-violet-600"
                      />
                    ) : null}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <p className="mt-1 text-center text-[9px] text-muted-foreground/60">
          Enter to send · Shift+Enter for a new line · AI can make mistakes.
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={AGENT_ATTACHMENT_ACCEPT}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";

          if (file) {
            if (file.size > MAX_AGENT_ATTACHMENT_BYTES) {
              toast.error("Documents must be 5 MB or smaller.");
              return;
            }

            void uploadAttachment(file);
          }
        }}
      />

      {open && selection && typeof document !== "undefined"
        ? createPortal(
            <div
              style={{ top: selection.top, left: selection.left }}
              className="fixed z-[100] w-60 overflow-hidden rounded-xl border border-border/80 bg-popover p-1 text-popover-foreground shadow-xl ring-1 ring-black/5 dark:ring-white/10"
              onMouseDown={(event) => event.preventDefault()}
            >
              <p className="truncate px-2 py-1.5 text-[9px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                {selection.text.slice(0, 60)}
              </p>
              <SelectionAction
                icon={TextFontIcon}
                label="Add selection"
                onClick={() => addSelection(false)}
              />
              <SelectionAction
                icon={MagicWand01Icon}
                label="Add as sticky"
                onClick={() => addSelection(true)}
              />
              <SelectionAction
                icon={BubbleChatIcon}
                label="Ask follow-up"
                onClick={askFollowUp}
              />
            </div>,
            document.body,
          )
        : null}
    </aside>
  );
}

function UserMessage({ message }: { message: AgentChatMessage }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[86%] rounded-2xl rounded-br-md bg-violet-600 px-3 py-2 text-[12.5px] leading-relaxed break-words whitespace-pre-wrap text-white shadow-sm select-text">
        {message.content}
      </div>
    </div>
  );
}

function AssistantMessage({
  message,
  onAddToNotebook,
  onCopy,
  onCaptureSelection,
}: {
  message: AgentChatMessage;
  onAddToNotebook: () => void;
  onCopy: () => void;
  onCaptureSelection: (
    event: React.MouseEvent<HTMLDivElement> | React.KeyboardEvent<HTMLDivElement>,
  ) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center gap-1.5 px-0.5 text-[9.5px] font-medium text-muted-foreground">
        <HugeiconsIcon
          icon={AiSparklesIcon}
          size={11}
          strokeWidth={1.9}
          className="text-violet-500"
        />
        Agent
        {message.status === "streaming" ? " · thinking" : null}
        {message.stopped ? " · stopped" : null}
      </div>

      <div
        data-agent-reply
        onMouseUp={onCaptureSelection}
        onKeyUp={onCaptureSelection}
        className={cn(
          "min-w-0 rounded-2xl rounded-tl-md border border-border/70 bg-card/60 px-3 py-2.5 text-[12.5px] leading-relaxed text-foreground shadow-xs",
          message.status === "error" && "border-destructive/25 bg-destructive/5",
        )}
      >
        {message.content ? (
          <div
            className={cn(
              "select-text",
              message.status === "error" && "text-destructive",
            )}
          >
            <Markdown content={message.content} />
          </div>
        ) : (
          <TypingDots />
        )}

        {message.status === "streaming" && message.content ? (
          <span className="ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 animate-pulse rounded-full bg-violet-500" />
        ) : null}

        {message.activity ? (
          <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2 py-1 text-[10px] font-medium text-violet-700 dark:bg-violet-950/30 dark:text-violet-300">
            <HugeiconsIcon
              icon={Loading03Icon}
              size={11}
              strokeWidth={2}
              className="animate-spin"
            />
            {message.activity}
          </div>
        ) : null}
      </div>

      {message.changes ? (
        <div className="flex items-center gap-1 rounded-lg border border-violet-200/70 bg-violet-50/60 px-2.5 py-1.5 text-[9.5px] font-medium text-violet-800 dark:border-violet-400/20 dark:bg-violet-950/20 dark:text-violet-200">
          <HugeiconsIcon
            icon={MagicWand01Icon}
            size={11}
            strokeWidth={1.9}
            className="shrink-0"
          />
          <span className="truncate">{changesLabel(message.changes)}</span>
          <span className="ml-auto shrink-0 text-violet-700/60 dark:text-violet-300/60">
            previewed
          </span>
        </div>
      ) : null}

      {message.status === "done" && message.content ? (
        <div className="flex flex-wrap items-center gap-0.5 px-0.5">
          <ReplyAction
            icon={MagicWand01Icon}
            label="Add to notebook"
            onClick={onAddToNotebook}
          />
          <ReplyAction icon={Copy01Icon} label="Copy" onClick={onCopy} />
        </div>
      ) : null}
    </div>
  );
}

const markdownComponents: Components = {
  p: ({ children }) => (
    <p className="my-1.5 leading-relaxed first:mt-0 last:mb-0">{children}</p>
  ),
  h1: ({ children }) => (
    <h1 className="mt-3 mb-1.5 text-[15px] font-semibold tracking-tight first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-2.5 mb-1 text-[13.5px] font-semibold tracking-tight first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-2 mb-1 text-[12.5px] font-semibold tracking-tight first:mt-0">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="mt-2 mb-1 text-[12px] font-semibold first:mt-0">
      {children}
    </h4>
  ),
  ul: ({ children }) => (
    <ul className="my-1.5 list-disc space-y-0.5 pl-4 marker:text-muted-foreground/70">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-1.5 list-decimal space-y-0.5 pl-4 marker:text-muted-foreground/70">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-0.5 break-words">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold text-foreground">{children}</strong>
  ),
  em: ({ children }) => <em className="italic">{children}</em>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="font-medium text-violet-600 underline underline-offset-2 hover:text-violet-700 dark:text-violet-300"
    >
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2 border-l-2 border-violet-300 pl-2.5 text-muted-foreground italic">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-3 border-border/70" />,
  pre: ({ children }) => (
    <pre className="my-2 max-w-full overflow-x-auto rounded-lg bg-[#0f172a] p-2.5 font-mono text-[10.5px] leading-relaxed text-slate-200">
      {children}
    </pre>
  ),
  code: ({ className, children }) => {
    const block =
      Boolean(className?.includes("language-")) ||
      String(children).includes("\n");

    if (block) {
      return <code className="font-mono">{children}</code>;
    }

    return (
      <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10.5px] text-foreground">
        {children}
      </code>
    );
  },
  table: ({ children }) => (
    <div className="my-2 max-w-full overflow-x-auto rounded-lg border border-border/70">
      <table className="w-full border-collapse text-left text-[10.5px]">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="bg-muted/60">{children}</thead>
  ),
  th: ({ children }) => (
    <th className="border-r border-b border-border/70 px-2 py-1 font-semibold text-foreground last:border-r-0">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-r border-b border-border/70 px-2 py-1 align-top text-muted-foreground last:border-r-0">
      {children}
    </td>
  ),
  img: ({ src, alt }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={typeof src === "string" ? src : undefined}
      alt={alt ?? ""}
      className="my-2 max-h-60 rounded-lg object-contain"
    />
  ),
};

function Markdown({ content }: { content: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
      {content}
    </ReactMarkdown>
  );
}

function TypingDots() {
  return (
    <span className="flex items-center gap-1 py-0.5" aria-label="Thinking">
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className="size-1.5 animate-pulse rounded-full bg-violet-400/80"
          style={{ animationDelay: `${index * 160}ms` }}
        />
      ))}
    </span>
  );
}

function SuggestionChip({
  suggestion,
  disabled,
  onClick,
}: {
  suggestion: AgentSuggestion;
  disabled: boolean;
  onClick: () => void;
}) {
  const icon = SUGGESTION_ICONS[suggestion.icon] ?? AiSparklesIcon;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border/80 bg-background px-2.5 py-1.5 text-left text-[10.5px] font-medium text-foreground shadow-xs transition-colors outline-none hover:border-violet-300 hover:bg-violet-50/60 focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50 dark:hover:bg-violet-950/20"
    >
      <HugeiconsIcon
        icon={icon}
        size={12}
        strokeWidth={1.8}
        className="shrink-0 text-violet-500"
      />
      <span className="truncate">{suggestion.label}</span>
    </button>
  );
}

function ModeButton({
  active,
  icon,
  label,
  title,
  onClick,
}: {
  active: boolean;
  icon: IconSvgElement;
  label: string;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full px-1.5 text-[9.5px] font-semibold transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        active
          ? "bg-background text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      <HugeiconsIcon icon={icon} size={11} strokeWidth={2} />
      {label}
    </button>
  );
}

function ReplyAction({
  icon,
  label,
  onClick,
}: {
  icon: IconSvgElement;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-6 items-center gap-1 rounded-full px-1.5 text-[9.5px] font-medium text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <HugeiconsIcon icon={icon} size={11} strokeWidth={1.9} />
      {label}
    </button>
  );
}

function SelectionAction({
  icon,
  label,
  onClick,
}: {
  icon: IconSvgElement;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium transition-colors hover:bg-muted"
    >
      <HugeiconsIcon
        icon={icon}
        size={13}
        strokeWidth={1.8}
        className="text-violet-500"
      />
      {label}
    </button>
  );
}

function IconButton({
  label,
  icon,
  onClick,
  disabled,
}: {
  label: string;
  icon: IconSvgElement;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40"
    >
      <HugeiconsIcon icon={icon} size={14} strokeWidth={1.8} />
    </button>
  );
}
