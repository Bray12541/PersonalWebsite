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

Install Bun from [bun.sh](https://bun.sh) for the install and build commands (the app
also runs on Node 20+). Then:

```bash
bun install
bun run build
bun run start -- -H 127.0.0.1 -p 3000
```

Open `http://localhost:3000` (the `127.0.0.1` above is only the listen address). Keep
that terminal open for a foreground run. For unattended startup use **Start at boot**
in section 3; do not point a Windows task at the Bun bundled inside Freebuff.
PostgreSQL should also start automatically (as a Windows service, or with Docker's
restart policy).

`APP_URL` must be the URL you actually open. `.env.example` uses
`http://localhost:3000`; if you open `http://127.0.0.1:3000` instead, set `APP_URL` to
that exact URL. Binding to `127.0.0.1` keeps the site on this computer: it avoids a
Windows Firewall prompt and does not expose the admin port to your network.

### 3. A domain at Namecheap (direct HTTPS)

This serves the app straight from this PC, using Namecheap for DNS and Caddy for
HTTPS. It needs a public IPv4 address, access to the router, and two forwarded ports.
A public A record publishes your home IP, and the public profile shows live machine
telemetry. Section 4 avoids the home IP but still publishes the telemetry.

First confirm the router's WAN/internet address. If it matches your public IPv4 and is
not in `100.64.0.0/10` or a private range, port forwarding will work. If it does not
match, use section 4 instead.

#### DNS

1. Namecheap → **Domain List → Manage → Advanced DNS**. Delete any parking URL
   redirect on `@` and the `www` CNAME to `parkingpage.namecheap.com` for the
   hostname you plan to use.
2. Add an **A + Dynamic DNS Record** (or a plain **A Record** if your IP is static):
   host `profile`, `www`, or `@` for the bare domain, value your public IPv4, TTL
   Automatic (or 1 min while testing). Enter the host and domain exactly as Namecheap
   lists them; its API is case-sensitive. Keep the domain on Namecheap BasicDNS; do
   not change nameservers. Use one hostname: if you want both the apex and `www`, make
   one canonical and redirect the other.
3. If the ISP changes the public IP, enable **Dynamic DNS** in the same Advanced DNS
   tab and copy its password. Save the password alone in a local file such as
   `C:\Caddy\namecheap-ddns.secret` (never in this repository), then test the updater:

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy\update-namecheap-ddns.ps1 `
  -HostName profile -Domain example.com -PasswordFile C:\Caddy\namecheap-ddns.secret
```

   For the bare domain use `-HostName "@"`; quote it so PowerShell does not treat `@`
   as splatting. Restrict the password file to your account in PowerShell:

```powershell
icacls C:\Caddy\namecheap-ddns.secret /inheritance:r /grant:r "$env:USERNAME:(R)"
```

   Schedule the updater every 15 minutes in Task Scheduler. It only calls Namecheap
   when the public IPv4 changes.

#### Router and firewall

1. Give this PC a DHCP reservation for its LAN address in the router.
2. Forward external TCP **80** and **443** to that LAN address, ports 80 and 443. Do
   not forward 3000; only Caddy should be public.
3. Allow inbound TCP 80/443 in Windows Firewall for Caddy when prompted, or run this
   from an elevated PowerShell:

```powershell
New-NetFirewallRule -DisplayName "Caddy HTTP/HTTPS" -Direction Inbound -Protocol TCP -LocalPort 80,443 -Action Allow
```

#### Caddy

1. Download the Windows amd64 `caddy.exe` from
   [caddyserver.com/download](https://caddyserver.com/download) and put it at
   `C:\Caddy\caddy.exe`.
2. Copy `deploy/Caddyfile.example` to `C:\Caddy\Caddyfile` and replace
   `profile.example.com` with the hostname from the A record.
3. Start it:

```powershell
C:\Caddy\caddy.exe run --config C:\Caddy\Caddyfile
```

   Caddy obtains a Let's Encrypt certificate and redirects HTTP to HTTPS. Check the
   output on the first run for certificate errors.
4. To start it automatically, create a Windows service from an elevated PowerShell:

```powershell
sc.exe create caddy start= auto binPath= "C:\Caddy\caddy.exe run --config C:\Caddy\Caddyfile"
sc.exe failure caddy reset= 86400 actions= restart/5000/restart/5000/restart/5000
sc.exe start caddy
```

   Caddy writes access logs to `C:\Caddy\access.log`. The service starts at boot; no
   logon is required.

#### App

1. Set `APP_URL="https://profile.example.com"` in `.env` and restart the Next.js
   server. Set the Discord redirect to
   `https://profile.example.com/admin/discord/callback`.
2. Keep PostgreSQL, Next.js and Caddy running, and set Windows **Power & sleep** to
   **Never** while plugged in. See **Start at boot** below for unattended startup.
3. Test from a phone with Wi-Fi off. If DNS resolves but HTTPS fails, check the router
   WAN IP, both port forwards, Windows Firewall and the Caddy output. Let's Encrypt
   needs port 80 or 443 reachable; Caddy normally serves over 443. If only port 80 is
   blocked, it can still issue the certificate over 443, but HTTP visitors cannot be
   redirected—open `https://` directly.

#### Start at boot

- PostgreSQL as a Windows service, or Docker with `--restart unless-stopped`.
- Next.js with Task Scheduler → **At startup** → **Run whether user is logged on or
  not** (enter your Windows password when prompted). Program:
  `C:\Program Files\nodejs\node.exe` (or the path from `where.exe node`); arguments:
  `node_modules\next\dist\bin\next start -H 127.0.0.1 -p 3000`; start in: this
  repository. Install Node 20+ from [nodejs.org](https://nodejs.org) if
  `where.exe node` finds nothing.
- Caddy as the Windows service above.

Caddy can start before Next.js; it returns 502 until the app is listening. Do not use
the Bun bundled inside Freebuff for a scheduled task: its path changes with the app.

Sessions are host-scoped. Use one canonical hostname in `APP_URL` and open that exact
hostname; `www` and the bare domain are different origins.

Only ports 80/443 are public; the admin still requires the owner password. Use a strong
password, keep Windows and the app updated, and if you do not need remote admin,
restrict `/admin` to your LAN or a VPN at the router or in Caddy.

### 4. If port forwarding is not available

If the router's WAN address is private/`100.64.0.0/10`, or the ISP blocks inbound
80/443, a direct setup cannot work. Options:

- A tunnel provider that allows your own domain, such as ngrok's paid Pay-as-you-go
  plan. Add the CNAME it gives you at Namecheap, then run
  `ngrok http --url=https://profile.example.com 3000`. Custom domains are not on
  ngrok's free plan.
- Tailscale Funnel (free) publishes the app at a `*.ts.net` hostname, not your own
  domain. It is useful for a private test URL, but not for `APP_URL` on your domain.
- Ask the ISP for a public IPv4 address, or use inbound IPv6 if the router supports
  it. Either way you still need firewall rules and HTTPS.

A tunnel on your own domain is a paid service; direct port forwarding is the free
option and is what section 3 sets up.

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
to show. On a home PC, the Namecheap + Caddy setup in **Hosting it yourself → 3** uses Caddy
as that reverse proxy and keeps the app on your own network.
