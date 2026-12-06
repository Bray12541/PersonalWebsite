# Personal

A self-hosted, single-owner personal homepage. A green-on-black terminal profile —
neon mono type, code rain and a live system HUD — with a real admin dashboard,
PostgreSQL persistence and server-side sessions.

Built for one person. There is no registration, no multi-tenant profiles and no
placeholder authentication.

## Stack

- **Next.js 15** (App Router, React 19, Server Actions)
- **PostgreSQL** through **Prisma 6**
- **Tailwind CSS 4** with a small in-house component layer
- **zod** for every mutation boundary
- **scrypt** + database-backed sessions for owner authentication

## Features

- Public profile at `/`: a green terminal theme with code rain, scanlines and a
  terminal-window hero (avatar, name and live host CPU/GPU/RAM gauges), About Me with
  interests, Currently Listening, My Setup, a Photo Gallery with fullscreen
  native-popover photo viewing, and a Currently Playing card
- Photo gallery management: add images by URL, edit captions and alt text, reorder,
  hide/show and delete. The first four visible photos appear in the public gallery
- Existing guestbook entries remain available in the admin and are not rendered
  publicly; there is no public guestbook submission endpoint. The first gaming row
  feeds the public Currently Playing card, and the setup/interests fields are editable
- Owner-only admin dashboard at `/admin` with overview statistics, profile strength
  checklist, recent links and quick actions
- Profile editing with a live terminal preview, now-playing track, interests, setup
  details, setup image, fallback usage, current-game cover, music/gaming lists, a
  terminal-green accent preset, background picker and glow toggle
- Live host telemetry: CPU and memory come from Node; NVIDIA GPUs use `nvidia-smi`,
  with Windows GPU Engine counters as a fallback. On hosts where GPU load cannot be
  read, the GPU gauge shows “Unavailable” while CPU and memory stay live. After two
  failed samples the gauges show the owner's saved fallback values, labelled Offline.
- Social links kept in the admin: add, edit, reorder, pause/resume and delete, with
  per-link click tracking through `/go/<id>`
- Account security: password change, session listing and "sign out other sessions"
- Optional Discord sync: "Connect Discord" imports your avatar and banner through the
  OAuth2 `identify` scope
- Optional live Spotify: "Connect Spotify" makes the listening panel show what you are
  playing, with artwork and a progress bar, falling back to your saved track
- Validation on the server, inline field errors, pending states on every mutation,
  route-level loading skeletons and error boundaries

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

`db:seed` is idempotent: it never overwrites an existing owner, profile, links or
gallery. If `OWNER_PASSWORD` is unset it generates a password and prints it once.
Store it in a password manager and change it from **Admin → Account** afterwards.

For a brand-new database during development you can also use:

```bash
bun run db:migrate        # creates and applies a migration
```

## Hosting it yourself

Run the app on the computer that will serve it. It is a normal long-running Node
process plus PostgreSQL; nothing needs to be hosted by a third party.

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
A public A record publishes your home IP. Section 4 avoids the home IP.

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

`deploy/start-site.ps1` starts the embedded development PostgreSQL in
`.data/test-pg` (when present and not already running) and then `next start` on
`127.0.0.1:3000`, logging to `%LOCALAPPDATA%\Personal`. Run it from a Task Scheduler
task (program `powershell.exe`, arguments
`-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File <repo>\deploy\start-site.ps1`,
trigger **At log on**, no execution time limit). PostgreSQL refuses to run as SYSTEM,
so run the task as your own account. Alternatively, start each piece separately:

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

### 4. Without port forwarding (Cloudflare Tunnel)

Use this instead of section 3 if you cannot or do not want to forward ports (for
example the router's WAN address is private/`100.64.0.0/10`, or the ISP blocks
inbound 80/443). `cloudflared` on this PC makes an outbound connection to Cloudflare,
and visitors reach the app through it. It is free, works on your own domain and hides
your home IP. You do not need port forwards, the firewall rule, Caddy or the Namecheap
DDNS updater.

The trade-off: Cloudflare terminates HTTPS, so it sees the traffic, including the
admin login.

1. Create a free Cloudflare account and **Add a domain** (`example.com`, Free plan).
   Cloudflare shows two nameservers.
2. Namecheap → **Domain List → Manage → Nameservers → Custom DNS**, enter the two
   Cloudflare nameservers and save. The domain stays registered at Namecheap; only
   DNS moves. Wait until Cloudflare marks the domain **Active** (minutes to hours).
3. In Cloudflare **DNS → Records**, delete any imported `A` record that points at your
   home IP for the hostname you will use, so the IP is not published.
4. Cloudflare **Zero Trust → Networks → Tunnels → Create a tunnel → Cloudflared**.
   Name it, choose **Windows**, and run the `cloudflared service install <token>`
   command it shows from an elevated PowerShell (install `cloudflared` first with
   `winget install --id Cloudflare.cloudflared` if it is missing). The token is a
   secret; do not commit it. The service starts at boot.
5. In the tunnel, add a **Public hostname**: subdomain empty (or `www`/`profile`),
   domain `example.com`, service type **HTTP**, URL `127.0.0.1:3000`. Cloudflare
   creates the DNS record.
6. Set `APP_URL="https://example.com"` in `.env` and restart the Next.js server.

The app stays bound to `127.0.0.1:3000`. `cloudflared` forwards the visitor's address
in `X-Forwarded-For`, so login rate limiting still sees real client IPs. To add a
login in front of `/admin`, create a Cloudflare Access application for
`example.com/admin*` (free for small use). If you also run Caddy from section 3, stop
it; it is not needed.

Other options: ngrok supports your own domain only on a paid plan, and Tailscale
Funnel (free) publishes at a `*.ts.net` hostname rather than your domain.

## Environment

| Variable         | Required | Purpose                                                        |
| ---------------- | -------- | -------------------------------------------------------------- |
| `DATABASE_URL`   | yes      | PostgreSQL connection string used by Prisma and the app        |
| `APP_URL`        | no       | Public origin for metadata/Open Graph (`http://localhost:3000`) |
| `OWNER_EMAIL`    | seed     | Email for the owner account created by `db:seed`               |
| `OWNER_PASSWORD` | no       | Password for the seed; generated and printed when omitted      |
| `DISCORD_CLIENT_ID`     | no | Discord OAuth app id for "Connect Discord"          |
| `DISCORD_CLIENT_SECRET` | no | Discord OAuth app secret for "Connect Discord"      |
| `SPOTIFY_CLIENT_ID`     | no | Spotify app id for "Connect Spotify"                |
| `SPOTIFY_CLIENT_SECRET` | no | Spotify app secret for "Connect Spotify"            |
| `GUESTBOOK_WEBHOOK_URL` | no | Discord webhook for new guestbook message alerts    |
| `UPLOAD_DIR`            | no | Folder for uploaded gallery photos (`./uploads`)    |
| `VIDEO_DIR`             | no | Folder for Movies & more videos (`./uploads/videos`) |
| `VISITOR_SALT`          | no | Secret for hashing visitor IPs (likes, weekly visitors); derived from other secrets if unset |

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

## Spotify now playing

Create an app in the [Spotify developer dashboard](https://developer.spotify.com/dashboard)
with the **Web API** enabled, add `${APP_URL}/admin/spotify/callback` under **Redirect
URIs** (Spotify accepts https, or http only on `127.0.0.1`), copy the client id and
secret into `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET`, and restart. Then press
**Connect Spotify** in **Admin → Profile → Currently listening**.

The flow asks for `user-read-currently-playing` and `user-read-recently-played`. The
refresh token is stored on the profile row and only read by `lib/spotify.ts`; access
tokens live in memory. `/api/now-playing` serves one shared answer cached for five
seconds, and the public card polls it every 15 seconds while visible and advances the
progress bar locally. When nothing is playing it shows the last played track; when
Spotify is disconnected or unreachable it shows the saved track from the form.
**Disconnect** clears the token. Spotify apps in development mode only work for
accounts added under **User Management**, so add your own account there.

## Guestbook alerts in Discord

In Discord, open the channel's **Edit Channel → Integrations → Webhooks**, create a
webhook, copy its URL into `GUESTBOOK_WEBHOOK_URL` and restart the site. Every new
guestbook message is posted there with a **Hide or delete this message** link. The
link opens a confirm page on your site (Discord's link previews can't trigger
anything) and only works for that one message; its token is stored hashed. Anyone
you share the Discord channel with can use those links, so keep it private.

## Gallery uploads

**Admin → Gallery → Choose photos** opens the camera roll on a phone (or the file
picker on a computer) and takes several photos at once. The browser resizes each one
to at most 2560 px and re-encodes it, which also strips EXIF data such as GPS
location, before uploading it through a guarded server action. The server checks the
file's bytes (JPEG, PNG, WebP or GIF only, 8 MB max), stores it under a random name in
`UPLOAD_DIR` (default `./uploads`, git-ignored) and serves it from `/uploads/<name>`.
Deleting a photo removes its file. Back up `UPLOAD_DIR` together with the database.
Pasting a link still works through **Use a link**.

## Personal Control (Windows app)

`deploy\control\PersonalControl.exe` runs and watches the site from the tray.
Build it (no SDK needed) with `powershell -File deploy\control\build.ps1 -Shortcuts`,
which also adds Desktop and Start menu shortcuts. The exe and its icon are
git-ignored. Closing the window keeps it in the tray; exiting leaves the site
running. Ctrl+Alt+P shows or hides it.

- **Status:** website, database, tunnel and public URL; start, stop, restart,
  rebuild (applies migrations first) and update from git (fast-forward only);
  restart the tunnel (asks for admin) and check DNS (including a leftover
  hosts-file pin); 24-hour uptime bars, restarts, crashes with their last error
  line, and free disk space.
- **Visitors:** visitors today / this week / last 15 minutes, views, likes,
  guestbook counts, visitors by country (Cloudflare's `cf-ipcountry`, stored as
  a two-letter code on `Visit`) and today's recap.
- **Guestbook:** held messages with approve and delete.
- **Live:** what visitors see now; pause game detection, pause live Spotify, a
  custom status for a set time, maintenance mode with a message (public pages
  only), and adding a running app to the game list.
- **Movies:** the conversion queue with pause and cancel.
- **Backups:** one zip with every table (not login sessions) plus uploaded
  photos and music (not videos); nightly at 3 AM keeping the last 7; restore
  saves the current data first and signs you out.
- **Logs:** next.err.log and friends, errors-only filter, "Copy for Claude".
- **Settings:** notifications for new guestbook messages, traffic spikes and
  a daily recap; health alerts after 2 minutes down (optionally to a Discord
  webhook); watchdog and startup options.

The app reads site data from `/api/control`, which answers only requests made
on this PC straight to 127.0.0.1 (never through the tunnel) carrying the key in
`.data\control-token`. Its switches live in `.data\control-settings.json`.
App history and settings are in `%LOCALAPPDATA%\Personal` (`control.ini`,
`uptime.csv`, `events.csv`, `backups\`).

## Movies & more

**Admin → Movies** uploads video files of any kind (MP4, MKV, MOV, AVI, WebM…, up to
60 GB each). The browser sends each file in 16 MB pieces, so it fits under Cloudflare's
100 MB request limit and can retry a failed piece; keep the page open until the
upload finishes. The server then uses ffmpeg (must be on `PATH`) to make it playable in
any browser: compatible files are kept or remuxed, everything else is transcoded to
H.264/AAC MP4 (NVENC when an NVIDIA GPU is present). Conversion runs one video at a
time in the background and shows its progress in the admin. Ready, visible videos
appear at `/movies` with a poster frame and stream with seeking. Files live in
`VIDEO_DIR` (default `./uploads/videos`); back it up with the database. Only upload
videos you have the right to share publicly.

### Sis Movies

A password-locked tab between **watch** and **suggestions**. Set the password in
**Admin → Movies** (stored as an scrypt hash; changing it locks everyone out
again) and switch on **Sis Movies only** on a video to move it there. Visitors
who enter the password stay unlocked on that device for 30 days; locked videos
can't be listed, opened, streamed or liked without it.

## Log (status posts)

**Admin → Log** posts short updates. The newest five show in the `tail -f ~/log`
panel below the dashboard (with the photo wall), and all of them are in the RSS
feed at `/feed.xml`.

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
  api/system/route.ts          live host CPU, GPU and memory readings
  api/views/route.ts           view counter beacon
  go/[id]/route.ts             tracked outbound redirect
  admin/login/                 owner sign-in (outside the guarded layout)
  admin/(dashboard)/           guarded admin: overview, profile, links, gallery,
                               guestbook, account
  admin/discord/               OAuth start + callback
  admin/spotify/               Spotify OAuth start + callback
  uploads/[name]/route.ts      serves uploaded gallery photos from UPLOAD_DIR
  api/now-playing/route.ts     shared, cached Spotify playback state
components/
  public/                      personal page sections and brand icons
  admin/                       shell, editor, preview, link and gallery rows, forms
  ui/                          button, field, input, switch, copy primitives
lib/
  auth/                        password hashing, sessions, rate limiting
  db.ts                        Prisma singleton
  profile.ts                   server-side profile queries
  system.ts                    server-only host telemetry sampling
  platforms.ts / social.ts     platform metadata (split to keep icons server-side)
  theme.ts                     client-safe appearance metadata
  validation.ts                zod schemas for all mutations
prisma/
  schema.prisma                Owner, Session, Profile, SocialLink, GalleryPhoto,
                               GuestbookEntry
  seed.ts                      initial owner, profile and gallery content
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
- Guestbook entries are managed only behind `requireOwner()`; there is currently
  no public guestbook submission endpoint. Gallery and guestbook mutations are
  owner-scoped.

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
HTTPS origin so metadata and Open Graph URLs resolve. On a home PC, the Namecheap +
Caddy setup in **Hosting it yourself → 3** uses Caddy as that reverse proxy and keeps
the app on your own network; **Hosting it yourself → 4** uses Cloudflare Tunnel
instead and needs no port forwarding.
