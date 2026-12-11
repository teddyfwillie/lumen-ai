This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Authentication and database

Lumen AI uses **Neon Postgres**, **Drizzle ORM**, and **Neon Auth** (Managed
Better Auth) for email/password and Google sign-in.

- `neon.ts` declares `auth: true`; `neon deploy` provisions Auth and writes
  `DATABASE_URL`, `NEON_AUTH_BASE_URL`, and `NEON_AUTH_JWKS_URL` to `.env.local`.
- `NEON_AUTH_COOKIE_SECRET` is an app secret (32+ chars). Generate it with
  `openssl rand -base64 32`.
- `public.users` mirrors the Neon Auth profile. It is kept in sync from the
  server-side session by `ensureUserProfile()` in `lib/auth/session.ts`.

```bash
npm run db:generate   # create a migration from lib/db/schema.ts
npm run db:migrate    # apply migrations (uses the direct, non-pooled URL)
npm run db:studio     # inspect data in Drizzle Studio
```

Auth routes:

| Route | Purpose |
| --- | --- |
| `/sign-in` | Email/password and Google sign-in |
| `/sign-up` | Registration with the same providers |
| `/notebooks` | Protected app shell (proxy redirects signed-out users) |
| `/api/auth/[...path]` | Neon Auth proxy handler |

To allow production OAuth redirects, add your deployed origin:

```bash
neon neon-auth domain add https://your-app.example.com
```

Google uses Neon's shared development credentials by default. Add your own
Google OAuth client in the Neon Console before going to production.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
