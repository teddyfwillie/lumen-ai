"use server";

import { ensureUserProfile } from "@/lib/auth/session";

/**
 * Called after a successful sign-up / sign-in so the application's `users`
 * row exists before the user reaches the app. The session is read on the
 * server; no client-supplied identity is trusted.
 */
export async function syncCurrentUser() {
  const user = await ensureUserProfile();

  if (!user) {
    return { ok: false as const, error: "Not authenticated" };
  }

  return { ok: true as const, user };
}
