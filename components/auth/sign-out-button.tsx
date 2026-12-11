"use client";

import { LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useSignOut } from "@/hooks/use-sign-out";

export function SignOutButton() {
  const { isPending, signOut } = useSignOut();

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={signOut}
      disabled={isPending}
      className="gap-1.5 text-muted-foreground"
    >
      {isPending ? <Spinner /> : <LogOut className="size-3.5" />}
      Sign out
    </Button>
  );
}
