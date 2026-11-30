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

## Hosting it yourself

Run the app on the computer whose specs you want the panel to show. It is a normal
long-running Node process plus PostgreSQL; nothing needs to be hosted by a third
party.

### 1. Database

Use a local PostgreSQL 14+ server, or Docker:

```bash
docker run --name personal-db \
  --restart unless-stopped \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=personal \
  -p 5432:5432 \
  -v personal-pg:/var/lib/postgresql/data \
  -d postgres:16
```

This creates a fresh database. If you already have a Personal database (for example
the embedded development one), point `DATABASE_URL` at that database instead, or dump
and restore it before running the migration:

```bash
pg_dump "postgresql://postgres:postgres@localhost:55432/personal" > personal.sql
psql "postgresql://postgres:postgres@localhost:5432/personal" < personal.sql
```

Set `DATABASE_URL` in `.env` to that database, then create the tables and owner:

```bash
bun run db:deploy
bun run db:seed
```

`db:seed` prints the generated owner password when `OWNER_PASSWORD` is unset. Save it
and change it from **Admin → Account**.

### 2. Build and run

Install Bun from [bun.sh](https://bun.sh) (the app also runs on Node 20+). Use that
installed copy for hosting, not the one bundled inside Freebuff: run `where bun` and
use the full path in Task Scheduler. Then:

```bash
bun install
bun run build
bun run start -- -H 127.0.0.1 -p 3000
```

Open `http://localhost:3000` (the `127.0.0.1` above is only the listen address). Keep
that terminal open, or create a Windows Task Scheduler task set to **At log on** with
the same command and **Start in** set to this folder. PostgreSQL should also start
automatically (as a Windows service, or with Docker's restart policy).

`APP_URL` must be the URL you actually open. `.env.example` uses
`http://localhost:3000`; if you open `http://127.0.0.1:3000` instead, set `APP_URL` to
that exact URL. Binding to `127.0.0.1` keeps the site on this computer: it avoids a
Windows Firewall prompt and does not expose the admin port to your network.

### 3. A public URL without renting a server

Keep the app running locally and put a tunnel in front of it:

```bash
cloudflared tunnel --url http://127.0.0.1:3000
```

Cloudflare prints an `https://…trycloudflare.com` URL. Set `APP_URL` to that exact URL,
restart the app, and add `${APP_URL}/admin/discord/callback` to the Discord app. The
quick tunnel URL changes each time it starts; use the named tunnel in section 4 for a
stable address. Your PC and the tunnel must stay running for the site and live
telemetry to work.

### 4. A domain registered at Namecheap

A Cloudflare Tunnel can serve your own hostname only when the domain is active in a
Cloudflare account. You keep the domain registered and renewed at Namecheap; you are
only changing its nameservers, so Cloudflare becomes the DNS provider.

1. In Cloudflare, choose **Add a site**, enter the domain and pick the Free plan.
   Cloudflare scans the current DNS records. If the domain already has email or other
   services, check that their MX/TXT records were imported before continuing. If
   DNSSEC is enabled at Namecheap, disable it there first: Cloudflare cannot activate
   the zone while the old DS record is still published.
2. Cloudflare gives you two nameservers, for example `ada.ns.cloudflare.com` and
   `bob.ns.cloudflare.com`. In Namecheap go to **Domain List → Manage → Nameservers**,
   choose **Custom DNS**, enter both nameservers and save. Wait until Cloudflare shows
   the zone as **Active**; this usually takes minutes, but can take up to 24 hours.
   From then on, manage records in Cloudflare, not in Namecheap's Advanced DNS.

> **HTTPS first:** in Cloudflare open **SSL/TLS → Overview** and leave the mode on
> **Automatic SSL/TLS** (or **Full** if you have an origin certificate); never set it
> to **Off**. Under **SSL/TLS → Edge Certificates**, enable **Always Use HTTPS** and
> wait until **Universal SSL** is Active. The production session cookie is `Secure`,
> so signing in over plain `http://` will look broken even though the profile loads.

3. New Namecheap domains often come with a URL-redirect record on `@` and a `www`
   CNAME to `parkingpage.namecheap.com`. If Cloudflare imported those, delete the
   parking records for the hostname you plan to use; otherwise the tunnel route and
   the old record will collide.
4. In Cloudflare go to **Networking → Tunnels → Create a tunnel**. If that menu is not
   present, use **Zero Trust → Networks → Tunnels** (Cloudflare may ask you to choose
   a team name first; the free plan is enough). Choose **Cloudflared**, name it
   `personal`. Download `cloudflared.exe` if the dashboard does not do it for you and
   put it in a permanent folder such as `C:\Cloudflared\bin`; install the service from
   there so Windows does not point at your Downloads folder. Follow the install
   command Cloudflare shows. For a tunnel that starts with Windows, run
   `cloudflared.exe service install <TOKEN>` from an elevated PowerShell. The token is
   a secret: do not put it in this repository or in `.env`.
5. Open the tunnel, choose **Routes → Add route → Published application**, and add a
   subdomain such as `profile` or `www` on your domain. Set the service URL to
   `http://127.0.0.1:3000`. Cloudflare creates the proxied DNS record for you. A
   subdomain is the least surprising first setup; if you also want the bare domain,
   add a second route and redirect one hostname to the other.
6. Set `APP_URL` to that exact HTTPS hostname, for example
   `APP_URL="https://profile.example.com"`, restart the app, and add
   `https://profile.example.com/admin/discord/callback` as a redirect URL in the
   Discord developer portal. Then open the HTTPS URL; the admin is at `/admin`.
7. Keep three things running: PostgreSQL, the Next.js server (Task Scheduler) and the
   `cloudflared` Windows service. Your PC must stay on; set Windows **Power & sleep**
   to **Never** while plugged in, or the tunnel and telemetry stop overnight.
   Cloudflare terminates TLS, so you do not need certificates, port forwarding or a
   firewall rule for port 3000.

If you add both the apex and `www`, choose one as the canonical `APP_URL` and redirect
the other to it in Cloudflare. Sessions and the Discord callback are host-scoped, so
opening the site on a different hostname than `APP_URL` will not share a login.

If login or admin forms report an `Invalid Server Actions request` after the tunnel
is live, add the public hostname to `next.config.ts` and rebuild:

```ts
experimental: {
  serverActions: { allowedOrigins: ["profile.example.com"] },
},
```

This should not normally be needed because Cloudflare Tunnel preserves the public
Host header, but it is the fix if a proxy rewrites it.

If you do not want to move the nameservers, a Cloudflare Tunnel cannot serve this
domain directly. The alternatives are a tunnelling provider that supports custom
domains, or port forwarding plus a DNS A record, which exposes your home IP and needs
its own TLS termination.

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

Set `APP_URL` to the exact origin you actually open the admin on. The redirect URL is
always built from `APP_URL` when it is set, so the card, the authorize request and the
token exchange all use the value registered in Discord. Sessions are host-scoped: if
the flow finishes on a different host (for example `127.0.0.1` instead of `localhost`),
the browser arrives without its admin cookie and you will be signed out. When `APP_URL`
is unset, the current request origin is used instead.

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
- Login is rate-limited per IP, per IP+email and per email (6 attempts / 10
  minutes), with a generic error that does not reveal whether the account exists.
  The email bucket still applies if forwarding headers are spoofed. Missing accounts
  still pay the scrypt cost. A successful login clears the buckets.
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
to show. On a home PC, the Cloudflare Tunnel in **Hosting it yourself → 4** replaces
the reverse proxy and avoids opening a port.
