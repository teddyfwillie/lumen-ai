-- Backfill application profiles for accounts that already exist in Neon Auth.
-- New sign-ups are mirrored by `ensureUserProfile()` right after auth succeeds
-- and again when the authenticated app shell renders, so every sign-in method
-- (email/password and Google) gets a `public.users` row.
--
-- Neon Auth owns the `neon_auth` schema, so this project cannot attach a
-- trigger to `neon_auth.user`; keep the sync in application code.

INSERT INTO public.users (
  id,
  name,
  email,
  email_verified,
  image,
  created_at,
  updated_at
)
SELECT
  u.id,
  u.name,
  u.email,
  u."emailVerified",
  u.image,
  u."createdAt",
  u."updatedAt"
FROM neon_auth."user" AS u
ON CONFLICT (id) DO NOTHING;
