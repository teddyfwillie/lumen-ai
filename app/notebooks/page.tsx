import { redirect } from "next/navigation";
import { connection } from "next/server";

import { NotebooksView } from "@/components/notebooks/notebooks-view";
import { ensureUserProfile } from "@/lib/auth/session";
import { listNotebooks } from "@/lib/notebooks-data";

export const instant = false;

export const metadata = {
  title: "Notebooks · Lumen AI",
};

export default async function NotebooksPage() {
  await connection();
  // The proxy gates this route, and this call also guarantees the
  // `public.users` row exists after any sign-up method (including Google).
  const user = await ensureUserProfile();

  if (!user) {
    redirect("/sign-in");
  }

  const notebooks = await listNotebooks(user.id);

  return (
    <NotebooksView
      user={{
        name: user.name,
        email: user.email,
        image: user.image,
      }}
      notebooks={notebooks}
    />
  );
}
