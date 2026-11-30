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
- `lib/platforms.ts` is client-safe (labels/placeholders). `lib/social.ts` holds
  Simple Icons paths and is server-only; pass icon paths to client components as
  props instead of importing them.
- `lib/theme.ts` is client-safe appearance metadata.
- Keep `lib/validation.ts` free of React and icon imports — it is shared by forms.

## Authentication rules

Never fake a session. Never trust a cookie without looking up the session row.
`getSession()` is cached per request; `requireOwner()` redirects to `/admin/login`.
Every admin page and every mutation needs its own guard even though the layout also
guards. Session tokens are stored hashed; the raw token only exists in the cookie.
Passwords use scrypt via `lib/auth/password.ts`. Do not log credentials.

## UI conventions

- Dark, premium, restrained: near-black surfaces (`#050508`), 1px white opacity
  borders, glass panels, violet/indigo accents, Sora for display type and Inter for
  body.
- Use `components/ui/button.tsx` (`buttonVariants` for links), `Field`,
  `SubmitButton` and `FormMessage`. Every mutation shows a pending state and inline
  server errors.
- Public profile must stay a server component. The copy button, view beacon, live
  system monitor and photo-dialog focus guard are the only client components.
- The public page is a personal dashboard, not a developer portfolio or business
  landing page. It renders a fixed Personal sidebar, a neon hero, About Me, Currently
  Listening, My Setup, Photo Gallery and Currently Playing. The first gaming row feeds
  Currently Playing; guestbook entries stay admin-only.
- Respect `prefers-reduced-motion`.
- Do not add sound, autoplay media or heavy animation libraries without need.

## Adding public content

A public field is complete only when it is editable in the admin. Update the profile
schema, validation, `updateProfileAction`, the profile form (and preview if visual),
and the public `ProfileCard` rendering in the same change.
