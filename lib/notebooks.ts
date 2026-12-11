export type NotebookCover = "violet" | "ocean" | "sunset" | "forest" | "rose";

export type NotebookSummary = {
  id: string;
  title: string;
  category: string;
  sourceCount: number;
  updatedLabel: string;
  cover: NotebookCover;
};
