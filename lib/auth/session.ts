import { db, users } from "@/lib/db";
import { auth } from "@/lib/auth/server";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  role: string;
  createdAt: Date;
};

/**
 * Mirror the Neon Auth session user into `public.users`.
 *
 * Called right after sign-up and whenever the authenticated app shell renders.
 * This keeps new email/password and Google accounts in `public.users`, and
 * refreshes mutable profile fields (name, email, avatar). Identity comes from
 * the server-side session, never from the client.
 */
export async function ensureUserProfile(): Promise<SessionUser | null> {
  const { data: session } = await auth.getSession();
  const sessionUser = session?.user;

  if (!sessionUser) {
    return null;
  }

  const profile = {
    name: sessionUser.name,
    email: sessionUser.email,
    emailVerified: sessionUser.emailVerified,
    image: sessionUser.image ?? null,
  };

  const [row] = await db
    .insert(users)
    .values({
      id: sessionUser.id,
      ...profile,
    })
    .onConflictDoUpdate({
      target: users.id,
      set: {
        ...profile,
        updatedAt: new Date(),
      },
    })
    .returning();

  return row ?? null;
}
