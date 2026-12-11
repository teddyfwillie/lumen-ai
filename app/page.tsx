import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, Sparkles } from "lucide-react";

import { Brand } from "@/components/auth/brand";
import { buttonVariants } from "@/components/ui/button";
import { auth } from "@/lib/auth/server";
import { cn } from "@/lib/utils";

export const instant = false;

export default async function Home() {
  await connection();
  const { data: session } = await auth.getSession();
  const signedIn = Boolean(session?.user);

  return (
    <div className="relative flex min-h-svh flex-col overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_-10%,rgba(124,58,237,0.14),transparent_70%)]" />

      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <Brand />
        <nav className="flex items-center gap-2">
          {signedIn ? (
            <Link href="/notebooks" className={buttonVariants({ size: "sm" })}>
              Open notebooks
              <ArrowRight className="size-4" />
            </Link>
          ) : (
            <>
              <Link
                href="/sign-in"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                Sign in
              </Link>
              <Link href="/sign-up" className={buttonVariants({ size: "sm" })}>
                Get started
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 pb-24 text-center sm:px-6">
        <span className="mb-6 inline-flex items-center gap-1.5 rounded-full border bg-background/70 px-3 py-1 text-xs text-muted-foreground shadow-sm backdrop-blur">
          <Sparkles className="size-3.5 text-violet-500" />
          Notes that think with you
        </span>

        <h1 className="max-w-2xl text-4xl leading-[1.08] font-semibold tracking-tight text-balance sm:text-6xl">
          Your ideas deserve a{" "}
          <span className="bg-gradient-to-r from-violet-600 via-indigo-500 to-sky-500 bg-clip-text text-transparent">
            second brain
          </span>
          .
        </h1>

        <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          Lumen AI turns scattered notes into connected thinking. Capture
          research, ask questions, and draft — all in one calm workspace.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href={signedIn ? "/notebooks" : "/sign-up"}
            className={cn(buttonVariants({ size: "lg" }), "h-11 gap-2 px-5")}
          >
            {signedIn ? "Open your notebooks" : "Start writing for free"}
            <ArrowRight className="size-4" />
          </Link>
          {!signedIn ? (
            <Link
              href="/sign-in"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-11 px-5",
              )}
            >
              I already have an account
            </Link>
          ) : null}
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          Email &amp; password or Google · secured by Neon Auth
        </p>
      </main>
    </div>
  );
}
