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
- The website has no admin pages and no owner login. The owner edits everything
  in the Personal Control app (`deploy/control/`), which calls `/api/control`
  and `/api/control/admin` (`lib/admin-ops.ts`: validate with zod, write to the
  first profile, then `revalidatePath` the public routes). Both are guarded by
  `controlAuthorized()` (`lib/control.ts`). Spotify and Discord are connected
  through `/admin/<service>/start?ticket=…` (one-time ticket from the app,
  `lib/connect-ticket.ts`); the callbacks keep their `/admin/...` paths because
  the OAuth apps are registered with them.
- Server Actions live next to their route in `actions.ts` with `"use server"` at
  the top, and are all public by design: `signGuestbookAction` in `app/actions.ts` (public by design;
  honeypot, rate limits and a no-links rule) and `moderateGuestbookEntryAction` in
  `app/guestbook/moderate/[id]/actions.ts`, which is authorised by the per-entry
  token from the owner's Discord alert (`lib/guestbook-moderation.ts`, stored
  hashed) and only changes that one entry. `likeAction` in `app/actions.ts` is
  also public: one like per visitor per published video or guestbook entry,
  rate limited, with visitors stored only as salted hashes (`lib/visitor.ts`).
  `suggestMovieAction` (public) takes Movies & more suggestions with the
  guestbook's protections; repeating an open title becomes a +1 for it.
  The password-locked Sis Movies tab was removed. `Video.sisOnly` and
  `Profile.sisPasswordHash` remain only for old backups: nothing sets them, and
  every public video query must keep its `sisOnly: false` filter so restored
  private videos stay hidden. The app's Visitors tab also shows the watch log (Who's watching):
  per-viewer IP, country, device, which video and where they stopped, fed by
  the `/movies/watching` heartbeat and kept in `lib/watching.ts`
  (`.data/watch-log.json`, 7 days); public code still only gets counts.
  `lib/online.ts` keeps the site-wide "here now" count the same way: open
  tabs heartbeat `/api/online`, visitors are salted hashes held in memory
  for 45 seconds, and only the number is ever returned.
- `lib/platforms.ts` is client-safe (labels/placeholders). `lib/social.ts` holds
  Simple Icons paths and is server-only; pass icon paths to client components as
  props instead of importing them.
- `lib/theme.ts` is client-safe appearance metadata.
- `lib/uploads.ts` is server-only and the only code that touches `UPLOAD_DIR`.
  Uploads are sniffed by magic bytes (JPEG/PNG/WebP/GIF images or MP3 audio,
  never SVG), get random
  names, and are served by `app/uploads/[name]/route.ts`.
- `lib/videos.ts` is server-only and the only code that touches `VIDEO_DIR`
  (Movies & more). Videos arrive from the app in 16 MB chunks through
  `app/api/control/upload/` (Cloudflare caps one request at 100 MB), guarded
  like the rest of `/api/control`. ffmpeg then keeps, remuxes or transcodes each file to a
  browser-playable MP4/WebM in one background queue, shared through `globalThis`
  (up to two full conversions and two lighter jobs at once); `instrumentation.ts`
  resumes conversions a restart interrupted. `/movies` and `/movies/[id]` are
  public and only serve videos that are visible and ready (Range streaming).
  While a video plays, `VideoPlayer` sends a heartbeat to `/movies/watching`;
  public code only gets live counts per video and one total (45-second window).
  The Watch tab groups videos by category (`lib/movie-categories.ts`, filtered
  with `?category=`): `Video.category` is the owner's choice in the app's Movies
  tab, and unset videos are sorted by title. Episodes titled
  "Series · S01E02 · Name" are grouped by series and season
  (`lib/episode-groups.ts`).
  Watch parties (`lib/watch-party.ts`, `/party/start/[videoId]`,
  `/party/[code]`, public `/api/party`): friends watch one public movie in
  sync. Rooms live in memory only, end a minute after everyone leaves, and use
  random codes; guests pick a nickname (guestbook filter, no links), never an
  account. The host drives play, pause and seek (optionally anyone may pause),
  can pass the remote or remove a guest, and starts with a 3-2-1 countdown;
  guests can ask everyone to "wait for me" (rate limited). There is no chat
  and no reactions, on purpose. Owner-side: the app's Live tab lists rooms
  from the snapshot, ends them (`party.close`) and turns parties off
  (`partiesOff` in control settings).
  `/movies?tab=suggestions` lists visitor suggestions (`MovieSuggestion`:
  open / added / declined, managed in the app's Suggestions tab).
- Split hosting (`deploy/MOVING.md`): with `MEDIA_URL` and `MEDIA_SECRET` set,
  the site runs on a host PC while the movie files stay on the owner's PC,
  which runs `deploy/media/media-server.mjs` (plain Node, no packages). The
  site never stores or streams video then: `lib/media.ts` signs 12-hour links
  to the movie server after the usual checks, and sends it signed commands
  (delete, cancel, retry, app icon). The movie server converts files dropped
  into `VIDEO_DIR\inbox` and reports to the
  signed `/api/media` route, which also takes its PC report every 3 s
  (`lib/pc-report.ts`, memory only). `lib/system.ts`, `lib/processes.ts`,
  `lib/presence.ts`, Spotify's desktop fallback and app icons read that report
  instead of the host's own Windows session. The host updates itself from
  GitHub with `deploy/update-site.ps1` (rolls back a failed build).
- `lib/weather.ts` is server-only: the weather card (`WeatherCard`, under the
  guestbook) reads Open-Meteo (no key) for the town set in the app's Customize
  tab (`weather.set`, stored privately in control settings), caches it for 15
  minutes and passes on only the state, never the town or coordinates.
- `lib/spotify.ts` is server-only. It owns the Spotify refresh token and the shared,
  briefly cached now-playing state. Never select `spotifyRefreshToken` outside it,
  the OAuth callback and the disconnect action; public code only sees
  `spotifyConnectedAt`.
- `lib/processes.ts` is server-only and the one place that lists the host's
  running programs (one shared PowerShell snapshot). `lib/game-activity.ts`
  and `lib/app-activity.ts` match it against the owner's lists and only pass
  on what matched. The hero's `$ tasklist` panel (`/api/apps`, icons from
  `/api/apps/icon/[name]`) shows only apps on the approved `trackedApps`
  list (`lib/tracked-apps.ts`, edited in the app's Profile tab): never window
  titles, paths or any other process. An empty list hides the panel.
  Anti-cheat hides some games' paths (Rust): those are listed by executable
  name with a null `path`, only while a window is open, and
  `matchCatalogGame` accepts a bare name only if it belongs to one game.
- `lib/control.ts` (server-only) guards `/api/control`, the private API for the
  Personal Control app (`deploy/control/`): loopback only, no Cloudflare
  headers, and the key in `.data/control-token`. Friends' copies of the app
  never reach it directly: the app on the site's PC can run a hub
  (`deploy/control/Hub.cs`, `Remote.cs`; 127.0.0.1:3100, published as
  `control.<domain>` through the tunnel) that checks per-person access keys
  (stored hashed, revocable, every change logged), forwards their requests to
  `/api/control` and runs a fixed list of PC jobs. Never add a job that runs
  typed commands or arbitrary files.
  The app's Customize tab edits the public page's look and layout
  (`Profile.design`, parsed by the client-safe `lib/site-design.ts`: tagline,
  top announcement, banner tint, effects off, hidden sections and up to 12
  custom panels rendered by `CustomPanels`) and the main profile fields,
  through the `design.get`, `design.update` and `profile.update` actions.
  It also owns
  `.data/control-settings.json` (maintenance mode, pause games, pause live
  Spotify, custom status, pause video queue, watch parties off, the weather town), which `lib/presence.ts`,
  `lib/game-activity.ts`, `lib/spotify.ts`, `lib/videos.ts` and the public
  pages read. `lib/control-data.ts` holds its reads, backup and restore.
- Keep `lib/validation.ts` free of React and icon imports — it is shared by forms.

## Authentication rules

There is no web login. Every owner-only route or mutation must check
`controlAuthorized()` first; don't add pages that edit content on the public
site. Hub access keys and the control key are secrets: never log them.

## UI conventions

- The public site has two themes, picked in the app's Customize tab
  (`Profile.design.theme`, `lib/site-design.ts`). **Bunny** (the default) is a
  dark blue night sky: Nunito type, stars, a moon and a hopping bunny, rounded
  glass cards, bunny ears on the avatar and friendly headings ("🐰 About me").
  **Hacker** is the original green-on-black terminal: JetBrains Mono, code rain,
  scanlines, a CRT sweep and `$ about_me`-style prompts. The shell carries
  `data-theme`; bunny styles are the "Bunny theme" block at the end of
  `app/globals.css`, scoped to `.dashboard-shell:not([data-theme="hacker"])`.
  Wording that differs goes through `ThemeText` / `SoftText`
  (`components/public/ThemeText.tsx`), which render both and let CSS pick.
  The owner's tools live in the Personal Control app, not on the site.
- Use `components/ui/button.tsx` (`buttonVariants` for links) and `SubmitButton`.
  Every mutation shows a pending state and inline server errors.
- Public profile must stay a server component. The view beacon, live system
  monitor, live Spotify now-playing card, live game card, guestbook form,
  background music player, boot screen, like buttons (`LikeButton`), the
  open-apps panel (`TaskList`), the Movies player (`VideoPlayer`, which
  remembers each visitor's position in localStorage only), the
  Movies suggestion form (`SuggestionForm`), the watch party room
  (`PartyRoom`), the live "watching now" badges
  (`WatchingNow`), the "here now" count in the top bar (`OnlineNow`) and the
  effects layer (`TerminalFx`) are the only client components.
- `TerminalFx` owns the interactive decoration: cursor spotlight, panel tilt,
  decoding headings, click ripples, the hidden terminal (typing `help`,
  `matrix`, `hack`, `sudo` or `whoami`, the backtick key, or any
  `[data-open-terminal]` button; its commands like `ls`, `cat about.txt`,
  `np`, `games`, `log` and `links` read `/api/terminal`, which returns only
  what the public page already shows), the Konami "breach" and the 60-second idle
  screensaver. It only touches text nodes it can restore and backs off from
  any node React changes. `BackgroundMusic` drives the beat visuals (`--beat`
  on `<html>`, code-rain speed, the hero's `[data-visualizer]` canvas) through
  a Web Audio analyser, connected only once the audio context is running.
- The boot screen (`BootScreen`, `lib/boot.ts`) shows once per tab session: an
  inline script sets `html[data-boot]` before paint, page entrance animations stay
  paused until it lifts, and its "press any key" doubles as the interaction the
  background music needs. Without JavaScript it never appears.
- The public page is a personal dashboard, not a developer portfolio or business
  landing page. It renders a terminal hero (avatar, name, live gauges), About Me,
  Currently Listening, Guestbook, My Setup, Currently Playing and Recently Played,
  with a server-rendered live ticker (`LiveTicker`) between hero and panels.
  The hero has no handle, headline, tags or copy-link chrome; its only status
  is the presence badge (`lib/presence.ts`: Windows idle time, rounded to 5
  minutes, falling back to the last game session). About Me shows the visible
  social links (via `/go/[id]`; a bare Discord username is shown, not linked).
  When idle, the listening card falls back to the last Spotify track, then the
  first favourite, and the game card shows the last recorded game. The home
  page's link preview is `app/opengraph-image.tsx`, rendered live. Games are
  detected automatically (Discord's detectable list plus the owner's own list) and
  play sessions are stored in `GameSession` by a background sampler started from
  `instrumentation.ts`. Guestbook messages are published immediately; the owner
  hides or deletes them in the app. Below the one-screen dashboard sit the photo wall (`PhotoGallery`, popover
  lightbox, no JavaScript) and the status log (`StatusLog`, `Post` rows written
  in the app's Posts tab, also served as RSS at `/feed.xml`); each appears once it has
  content.
  The hero bar links to the public Movies & more page (`/movies`), and a
  Latest upload card appears once a video is ready. `/api/views` also records
  one hashed visitor per day in `Visit` for "visitors this week".
- `lib/spotify.ts` persists Spotify's rate-limit pause to a temp file so a
  restart never asks early (asking during a ban extends it). While the API is
  out of reach it reads the Spotify desktop app through the Windows media
  session (title, artist, album, play state, position; window title as a last
  resort) and looks the cover up in Apple's public iTunes search.
- Profile image fields that point at expiring Discord attachment links are
  copied into `UPLOAD_DIR` on save (`keepExpiringImage` in `lib/uploads.ts`).
- Respect `prefers-reduced-motion`.
- Do not add sound, autoplay media or heavy animation libraries without need.
  The one exception is the owner's background track (`backgroundTrackUrl`, an
  uploaded MP3 set in the app): it starts on the visitor's first interaction,
  fades in at low volume, and has a visible pause button remembered per device.
- Motion is pure CSS in `app/globals.css` ("Living dashboard" and the
  sections after it). Entrance animations use `backwards` fill so hover transforms keep
  working, and every new animation needs a reduced-motion override.

## Adding public content

A public field is complete only when it is editable in the Personal Control app.
Update the profile schema, validation, `lib/admin-ops.ts` (save and snapshot), the
app's Profile tab (`deploy/control/AdminPages.cs`) and the public `ProfileCard`
rendering in the same change.
