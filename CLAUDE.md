# Project instructions

**Personal** is a self-hosted, single-owner profile site. One person owns one
profile. Do not add registration, teams, multiple profiles or any multi-user
concept.

## Stack and commands

Next.js 15 App Router + React 19, TypeScript strict, Prisma 6 + PostgreSQL,
Tailwind CSS 4, zod. Run `bun run lint`, `bun run typecheck` and `bun run build`
before finishing a change. Database work: `bun run db:migrate`, `bun run db:seed`.

## Layering

- `prisma/schema.prisma` is the source of truth for data. Changing a persisted field
  means: schema → migration → `lib/validation.ts` → server action → form.
- `lib/profile.ts` and `lib/db.ts` are the only places that import the Prisma client
  for reads. They are server-only.
- Server Actions live next to their route in `actions.ts` with `"use server"` at the
  top. They must call `requireOwner()` from `lib/auth/session.ts` first, validate
  with zod, scope writes by `ownerId`, then `revalidatePath` the affected routes.
  The one exception is `signGuestbookAction` in `app/actions.ts`: it is public by
  design and relies on a honeypot, rate limits and a no-links rule instead.
- `lib/platforms.ts` is client-safe (labels/placeholders). `lib/social.ts` holds
  Simple Icons paths and is server-only; pass icon paths to client components as
  props instead of importing them.
- `lib/theme.ts` is client-safe appearance metadata.
- `lib/uploads.ts` is server-only and the only code that touches `UPLOAD_DIR`.
  Uploads are sniffed by magic bytes (JPEG/PNG/WebP/GIF, never SVG), get random
  names, and are served by `app/uploads/[name]/route.ts`.
- `lib/spotify.ts` is server-only. It owns the Spotify refresh token and the shared,
  briefly cached now-playing state. Never select `spotifyRefreshToken` outside it,
  the OAuth callback and the disconnect action; public code only sees
  `spotifyConnectedAt`.
- Keep `lib/validation.ts` free of React and icon imports — it is shared by forms.

## Authentication rules

Never fake a session. Never trust a cookie without looking up the session row.
`getSession()` is cached per request; `requireOwner()` redirects to `/admin/login`.
Every admin page and every mutation needs its own guard even though the layout also
guards. Session tokens are stored hashed; the raw token only exists in the cookie.
Passwords use scrypt via `lib/auth/password.ts`. Do not log credentials.

## UI conventions

- The public profile is a green-on-black terminal: mono type everywhere (JetBrains
  Mono), neon accent-driven lettering, code rain, scanlines and a CRT sweep, a
  window-frame hero (`$ whoami`, avatar, live gauges) and squared glass panels with
  `$ about_me`-style prompts. The admin keeps the restrained near-black/violet shell
  with Sora for display type and Inter for body.
- Use `components/ui/button.tsx` (`buttonVariants` for links), `Field`,
  `SubmitButton` and `FormMessage`. Every mutation shows a pending state and inline
  server errors.
- Public profile must stay a server component. The view beacon, live system
  monitor, live Spotify now-playing card, live game card and guestbook form are
  the only client components.
- The public page is a personal dashboard, not a developer portfolio or business
  landing page. It renders a terminal hero (avatar, name, live gauges), About Me,
  Currently Listening, Guestbook, My Setup, Currently Playing and Recently Played.
  The hero has no handle, headline, status, tags or copy-link chrome. Games are
  detected automatically (Discord's detectable list plus the owner's own list) and
  play sessions are stored in `GameSession` by a background sampler started from
  `instrumentation.ts`. Guestbook messages are published immediately; the owner
  hides or deletes them in the admin. The photo gallery is admin-only for now.
- Respect `prefers-reduced-motion`.
- Do not add sound, autoplay media or heavy animation libraries without need.

## Adding public content

A public field is complete only when it is editable in the admin. Update the profile
schema, validation, `updateProfileAction`, the profile form (and preview if visual),
and the public `ProfileCard` rendering in the same change.
