import { Brand } from "@/components/auth/brand";
import { AuthShowcase } from "@/components/auth/auth-showcase";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="relative flex flex-col gap-6 p-6 md:p-10">
        <div className="flex items-center justify-between">
          <Brand />
          <p className="hidden text-xs text-muted-foreground sm:block">
            AI notebooks for people who think for a living
          </p>
        </div>

        <main className="flex flex-1 items-center justify-center py-6">
          <div className="w-full max-w-sm">{children}</div>
        </main>

        <p className="text-center text-xs text-muted-foreground/70">
          © Lumen AI. All rights reserved.
        </p>
      </div>

      <AuthShowcase />
    </div>
  );
}
