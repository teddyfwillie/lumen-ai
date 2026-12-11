"use client";

import { createAuthClient } from "@neon/auth/next";

/**
 * Browser client for Neon Auth. No arguments: requests are proxied through
 * the same-origin `/api/auth/[...path]` route handler.
 */
export const authClient = createAuthClient();
