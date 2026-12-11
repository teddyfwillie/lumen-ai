"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { authClient } from "@/lib/auth/client";

/**
 * Shared sign-out flow for the header menu and the legacy auth button.
 * Sends the user back to the sign-in screen and clears cached server data.
 */
export function useSignOut() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  const signOut = useCallback(async () => {
    setIsPending(true);
    const { error } = await authClient.signOut();

    if (error) {
      toast.error(error.message || "Could not sign out. Try again.");
      setIsPending(false);
      return;
    }

    router.replace("/sign-in");
    router.refresh();
  }, [router]);

  return { isPending, signOut };
}
