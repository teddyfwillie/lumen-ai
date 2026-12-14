/** Attachment limits shared by the upload UI and the parsing route. */

export const MAX_AGENT_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const MAX_AGENT_ATTACHMENT_TEXT = 140_000;
export const MAX_AGENT_PROMPT_DOCUMENT_TEXT = 60_000;

export const AGENT_ATTACHMENT_ACCEPT =
  ".pdf,.docx,.txt,.md,.markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown";

export type AgentAttachmentKind = "pdf" | "docx" | "text";

export function getAgentAttachmentKind(fileName: string): AgentAttachmentKind | null {
  const extension = fileName.split(".").pop()?.toLowerCase();

  switch (extension) {
    case "pdf":
      return "pdf";
    case "docx":
      return "docx";
    case "txt":
    case "md":
    case "markdown":
      return "text";
    default:
      return null;
  }
}

export function isSupportedAgentAttachment(file: {
  name: string;
  size: number;
}): boolean {
  return (
    file.size > 0 &&
    file.size <= MAX_AGENT_ATTACHMENT_BYTES &&
    getAgentAttachmentKind(file.name) !== null
  );
}

export function attachmentKindLabel(kind: string): string {
  switch (kind) {
    case "pdf":
      return "PDF";
    case "docx":
      return "Word document";
    case "text":
      return "Text document";
    case "selection":
      return "Notebook selection";
    default:
      return "Document";
  }
}
