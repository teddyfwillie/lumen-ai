import Link from "next/link";
import { Sparkles } from "lucide-react";

import { cn } from "@/lib/utils";

export function Brand({
  className,
  href = "/",
}: {
  className?: string;
  href?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-2.5 font-semibold tracking-tight",
        className,
      )}
    >
      <span className="relative flex size-8 items-center justify-center overflow-hidden rounded-[10px] bg-gradient-to-br from-violet-500 via-indigo-500 to-sky-500 text-white shadow-sm ring-1 ring-black/5 transition-transform group-hover:scale-105">
        <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.55),transparent_55%)]" />
        <Sparkles className="relative size-4" strokeWidth={2.25} />
      </span>
      <span className="text-[15px]">Lumen AI</span>
    </Link>
  );
}
