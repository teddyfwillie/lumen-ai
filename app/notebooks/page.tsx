import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowRight, NotebookText, Sparkles, WandSparkles } from "lucide-react";

import { Brand } from "@/components/auth/brand";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Button } from "@/components/ui/button";
import { ensureUserProfile } from "@/lib/auth/session";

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

  return (
    <div className="min-h-svh bg-muted/30">
      <header className="border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Brand href="/notebooks" />
          <div className="flex items-center gap-2">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-none">{user?.name}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {user?.email}
              </p>
            </div>
            <span className="flex size-8 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-sky-500 text-xs font-semibold text-white">
              {(user?.name ?? "U")
                .split(" ")
                .map((part) => part[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-1">
          <p className="flex items-center gap-1.5 text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">
            <Sparkles className="size-3.5 text-violet-500" />
            Your workspace
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Welcome, {user?.name.split(" ")[0] ?? "there"}.
          </h1>
          <p className="text-sm text-muted-foreground">
            Signed in securely with Neon Auth. Your profile lives in the
            application&apos;s users table.
          </p>
        </div>

        <section className="mt-8 rounded-2xl border bg-background p-8 shadow-sm">
          <div className="flex flex-col items-center justify-center gap-4 py-10 text-center">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-sky-500/15 text-violet-600 ring-1 ring-violet-500/15">
              <NotebookText className="size-7" />
            </span>
            <div className="space-y-1">
              <h2 className="text-lg font-semibold">Your first notebook</h2>
              <p className="mx-auto max-w-sm text-sm text-muted-foreground">
                Notebooks are where your notes, sources, and AI conversations
                converge. Creation lands in the next milestone.
              </p>
            </div>
            <Button size="lg" className="mt-2 gap-2" disabled>
              <WandSparkles className="size-4" />
              New notebook
              <ArrowRight className="size-4 opacity-60" />
            </Button>
          </div>
        </section>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            ["Account", user?.email ?? "—"],
            ["Email verified", user?.emailVerified ? "Yes" : "No"],
            ["Member since", user?.createdAt.toLocaleDateString() ?? "—"],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border bg-background px-4 py-3"
            >
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-1 truncate text-sm font-medium">{value}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
