"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth/client";

export function SignOutButton() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleSignOut() {
    setIsPending(true);
    const { error } = await authClient.signOut();

    if (error) {
      toast.error(error.message || "Could not sign out. Try again.");
      setIsPending(false);
      return;
    }

    router.replace("/sign-in");
    router.refresh();
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={handleSignOut}
      disabled={isPending}
      className="gap-1.5 text-muted-foreground"
    >
      {isPending ? <Spinner /> : <LogOut className="size-3.5" />}
      Sign out
    </Button>
  );
}
