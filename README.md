# Personal

A self-hosted, single-owner personal profile site. Premium dark presentation with a
real admin dashboard, PostgreSQL persistence and server-side sessions.

Built for one person. There is no registration, no multi-tenant profiles and no
placeholder authentication.

## Stack

- **Next.js 15** (App Router, React 19, Server Actions)
- **PostgreSQL** through **Prisma 6**
- **Tailwind CSS 4** with a small in-house component layer
- **zod** for every mutation boundary
- **scrypt** + database-backed sessions for owner authentication

## Features

- Public profile at `/` with avatar, banner, headline, bio, status, location, social
  links, accent colour, background treatment, glow and view counter
- **Live machine telemetry** below the profile: CPU, RAM and GPU utilisation sampled
  from the host, with processor, graphics, memory and OS specs
- Owner-only admin dashboard at `/admin` with overview statistics, profile strength
  checklist, recent links and quick actions
- Profile editing with a live preview, colour presets, background picker and
  visibility toggles
- Social link management: add, edit, reorder, hide/show and delete, with per-link
  click tracking through `/go/<id>`
- Account security: password change, session listing and "sign out other sessions"
- Optional Discord sync: "Connect Discord" imports your avatar and banner through the
  OAuth2 `identify` scope
- Validation on the server, inline field errors, pending states on every mutation,
  route-level loading skeletons and error boundaries

## System telemetry

The public profile shows the machine that serves it. No agent or extra service is
needed: `lib/system.ts` samples `os.cpus()` for CPU load, `os.freemem()` for memory
and the GPU driver for graphics load.

- **CPU** — sampled between two `os.cpus()` readings by the server, so it reflects
  the whole machine, not just the Node process.
- **RAM** — used vs. total physical memory.
- **GPU** — `nvidia-smi` when available, with a Windows GPU-engine performance
  counter as a fallback. Memory and temperature are shown when the driver reports
  them.
- **Specs** — detected once on Windows through CIM (`Win32_Processor`,
  `Win32_VideoController`, `Win32_OperatingSystem`, `Win32_PhysicalMemory`,
  `Win32_BaseBoard`) and cached for the life of the server process.

`GET /api/system` returns the current sample with `Cache-Control: no-store`; the
panel polls it every 2.5 seconds while the tab is visible. The value is read-only and
scoped to this machine — it never exposes process lists, filenames or credentials.
On non-Windows hosts the standard Node APIs provide CPU, memory and OS details; GPU
telemetry is shown only when `nvidia-smi` exists.

## Getting started

Requirements: Node 20+ or Bun, and PostgreSQL 14+.

```bash
bun install
cp .env.example .env      # set DATABASE_URL (and OWNER_* for seeding)
bun run db:deploy         # apply migrations
bun run db:seed           # create the owner + initial profile
bun run dev
```

Open `http://localhost:3000` for the profile and `http://localhost:3000/admin` to
sign in.

`db:seed` is idempotent: it never overwrites an existing owner, profile or links. If
`OWNER_PASSWORD` is unset it generates a password and prints it once. Store it in a
password manager and change it from **Admin → Account** afterwards.

For a brand-new database during development you can also use:

```bash
bun run db:migrate        # creates and applies a migration
```

## Environment

| Variable         | Required | Purpose                                                        |
| ---------------- | -------- | -------------------------------------------------------------- |
| `DATABASE_URL`   | yes      | PostgreSQL connection string used by Prisma and the app        |
| `APP_URL`        | no       | Public origin for metadata/Open Graph (`http://localhost:3000`) |
| `OWNER_EMAIL`    | seed     | Email for the owner account created by `db:seed`               |
| `OWNER_PASSWORD` | no       | Password for the seed; generated and printed when omitted      |
| `DISCORD_CLIENT_ID`     | no | Discord OAuth app id for "Connect Discord"          |
| `DISCORD_CLIENT_SECRET` | no | Discord OAuth app secret for "Connect Discord"      |

## Discord avatar and banner

Create an application in the [Discord developer portal](https://discord.com/developers/applications),
add `${APP_URL}/admin/discord/callback` as a redirect URL under **OAuth2**, copy its
client id and secret into `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET`, and restart the
server. Then open **Admin → Profile** and press **Connect Discord**; while the credentials
are missing, that card shows the exact redirect URL to register instead.

Set `APP_URL` to the origin you actually open the admin on: sessions are host-scoped, so
connecting from a different host (for example `127.0.0.1` instead of `localhost`) lands
back signed out.

The app runs a standard authorization-code flow with the `identify` scope, reads your
avatar and banner hashes from `/users/@me`, and writes the resulting CDN urls into
`avatarUrl` and `bannerUrl`. Only those two urls are stored: the access token is used
once and discarded. The flow requires a signed-in owner session, and the state cookie
is `httpOnly` and scoped to `/admin/discord`.

If you only want the avatar, no Discord application is needed: paste the image url
into **Admin → Profile → Avatar URL** instead. Discord banners have no public url, so
those need the OAuth flow.

## Scripts

| Script               | Description                                  |
| -------------------- | -------------------------------------------- |
| `bun run dev`        | Development server                           |
| `bun run build`      | Prisma client generation + production build  |
| `bun run start`      | Serve the production build                   |
| `bun run lint`       | ESLint                                       |
| `bun run typecheck`  | `tsc --noEmit`                               |
| `bun run db:migrate` | Create/apply a migration in development      |
| `bun run db:deploy`  | Apply committed migrations (production)      |
| `bun run db:seed`    | Seed the owner + profile                     |
| `bun run db:studio`  | Prisma Studio                                |

## Structure

```
app/
  page.tsx                     public profile (dynamic, reads PostgreSQL)
  api/views/route.ts           view counter beacon
  api/system/route.ts          live CPU/RAM/GPU sample
  go/[id]/route.ts             tracked outbound redirect
  admin/login/                 owner sign-in (outside the guarded layout)
  admin/(dashboard)/           guarded admin: overview, profile, links, account
  admin/discord/               OAuth start + callback
components/
  public/                      profile card, background, telemetry, brand icons
  admin/                       shell, editor, preview, link rows, forms
  ui/                          button, field, input, switch, copy primitives
lib/
  auth/                        password hashing, sessions, rate limiting
  db.ts                        Prisma singleton
  profile.ts                   server-side profile queries
  platforms.ts / social.ts     platform metadata (split to keep icons server-side)
  theme.ts                     client-safe appearance metadata
  system.ts                    hardware detection and live utilisation sampling
  validation.ts                zod schemas for all mutations
prisma/
  schema.prisma                Owner, Session, Profile, SocialLink
  seed.ts                      initial owner + profile content
```

## Security model

- One `Owner` row. Login emails are matched exactly; there is no registration path.
- Passwords are hashed with scrypt (N=16384, r=8, p=1, 64-byte key) and verified with
  `timingSafeEqual`. Parameters are stored alongside each hash.
- Sessions are random 256-bit tokens in an `httpOnly`, `SameSite=Lax` cookie
  (`Secure` in production). Only a SHA-256 hash of the token is stored in PostgreSQL,
  so a database dump cannot be replayed as a login. Sessions expire after seven days.
- Every admin page and mutation calls `requireOwner()` on the server. Layout guards
  are not the only check. Links are always mutated with an owner-scoped `where`
  clause, so an ID from another deployment cannot be touched.
- Login is rate-limited per IP and per IP+email (6 attempts / 10 minutes) with a
  generic error that does not reveal whether the account exists. Missing accounts
  still pay the scrypt cost.
- Changing a password revokes every other session. Signing out deletes the session
  row.
- Security headers (`X-Frame-Options`, `nosniff`, referrer and permissions policies)
  are set in `next.config.ts`.
- All user input is validated with zod on the server, including URLs, hex colours and
  image sources. Accent colours are re-validated before being written into inline
  CSS.
- Telemetry is aggregate and read-only. It exposes no hostnames, usernames, process
  names or file paths.

## Design references

The interface is original, but the component vocabulary follows patterns from the
community UI libraries that inspired this build: shadcn/ui composition and `cn`
conventions, Aceternity UI spotlight/aurora gradients, Magic UI beam borders,
React Bits reveal motion, plus 21st.dev, Cult UI, Motion Primitives, Animate UI,
affectUI and libraries.dev for layout inspiration.

## Deployment

This is a long-running Node server, not a serverless target:

```bash
bun install --frozen-lockfile
bun run db:deploy
bun run build
bun run start
```

Put it behind a TLS-terminating reverse proxy (Caddy, nginx) and point
`DATABASE_URL` at a persistent PostgreSQL instance. `APP_URL` should be the public
HTTPS origin so metadata and Open Graph URLs resolve. The telemetry panel reports the
machine running this process, so deploy it on the host whose specs and usage you want
to show.
