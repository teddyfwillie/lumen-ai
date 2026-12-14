import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";

import { NotebookWorkspace } from "@/components/notebooks/workspace/notebook-workspace";
import { ensureUserProfile } from "@/lib/auth/session";
import { listPageElements } from "@/lib/notebook-elements-data";
import { ensureNotebookPages, getNotebookForUser } from "@/lib/notebook-pages";
import { toNotebookSummary } from "@/lib/notebooks-data";

export const instant = false;

export const metadata = {
  title: "Notebook · Lumen AI",
};

const notebookIdSchema = z.string().uuid();

export default async function NotebookWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();

  const user = await ensureUserProfile();

  if (!user) {
    redirect("/sign-in");
  }

  const { id } = await params;
  const parsedId = notebookIdSchema.safeParse(id);

  if (!parsedId.success) {
    notFound();
  }

  const notebook = await getNotebookForUser(user.id, parsedId.data);

  if (!notebook) {
    notFound();
  }

  const pages = await ensureNotebookPages(notebook);
  const elements = await listPageElements(pages.map((page) => page.id));

  return (
    <NotebookWorkspace
      notebook={toNotebookSummary(notebook)}
      pages={pages}
      initialElements={elements}
    />
  );
}
