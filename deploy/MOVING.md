# Moving the site to another PC (movies stay here)

After the move:

- **Host PC** (your friend's): runs the website and its database at `braybray.xyz`,
  and updates itself from GitHub every 5 minutes.
- **Movie PC** (yours): keeps the movie files in `D:\PersonalVideos` and runs the movie
  server at `media.braybray.xyz`. It also reports your CPU/GPU/RAM, games, open apps,
  idle time and Spotify to the site, so the live hero still shows *your* PC.

Plan about 30–45 minutes. The site is down for a few minutes during step 5.

## 1. On your PC: back up and start the movie server

1. Personal Control → **Backups → Back up now**. The zip lands in
   `%LOCALAPPDATA%\Personal\backups`. Copy the newest one to a USB stick.
2. Copy the site's `.env` file (in the site folder) to the same USB stick.
   It holds your keys: don't send it over Discord or email.
3. In PowerShell, in the site folder:

   ```powershell
   powershell -ExecutionPolicy Bypass -File deploy\media\install-media.ps1
   ```

   It starts the movie server and prints a **MEDIA_SECRET**. Write it down; the host PC
   asks for it. (Until step 5 the movie server can't reach the new site yet. That's expected.)

## 2. Cloudflare: a tunnel for the host PC

In the Cloudflare dashboard → **Zero Trust → Networks → Tunnels**:

1. **Create a tunnel** → Cloudflared → name it `host-pc` → Save.
2. Choose **Windows** and copy the install command (`cloudflared.exe service install …`).
   Keep it for step 3. Don't add a public hostname yet; click through.

On your **existing** tunnel (the one on your PC) → **Public Hostname → Add a public hostname**:

- Subdomain `media`, domain `braybray.xyz`, Service **HTTP** `localhost:3200` → Save.

## 3. On the host PC

1. Copy the backup zip and `.env` from the USB stick to the host PC: put `.env` in `C:\PersonalSite`
   (create the folder).
2. Open PowerShell and run:

   ```powershell
   irm https://raw.githubusercontent.com/Bray12541/PersonalWebsite/main/deploy/setup-host.ps1 -OutFile setup-host.ps1
   ```

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\setup-host.ps1
   ```

   It installs Node, Git, Bun and cloudflared, downloads the site, asks for the
   MEDIA_SECRET, builds everything and adds the startup + auto-update tasks.
   If it stops and asks you to open a new window, do that and run it again.
3. Open an **administrator** PowerShell and paste the tunnel install command from step 2.

## 4. Restore your data on the host PC

Personal Control (on the host PC's desktop) → **Backups → Restore from backup…** → pick
the zip. That brings back your profile, links, guestbook, games, likes, the movie list and
your photos and music.

## 5. Switch over

1. Cloudflare → Tunnels → **your old tunnel** → Public Hostname: delete the `braybray.xyz`
   entry (keep `media`).
2. Tunnel **host-pc** → Public Hostname → add `braybray.xyz` (no subdomain) →
   **HTTP** `localhost:3000` → Save. Add `www` too if you used it before.
3. On your PC, stop running the old site here:

   ```powershell
   powershell -ExecutionPolicy Bypass -File deploy\media\install-media.ps1 -RetireSite
   ```

4. Open `https://braybray.xyz`. Check that a movie plays, the gauges move and your
   games/apps show up.

## Day to day

- **Edit content**: `https://braybray.xyz/admin`, from any PC.
- **Add a movie**: drop it into `D:\PersonalVideos\inbox` (or `inbox\sis` for Sis Movies).
  It's converted and shows up by itself; rename it in the admin.
- **Update the site's code**: push to `main` on GitHub. The host PC pulls, rebuilds and
  restarts within ~5 minutes. If a build fails it stays on the last working version.
  Log: `%LOCALAPPDATA%\Personal\update-site.log` on the host PC.
- **Your PC off**: the site keeps working; movies don't play and the gauges go blank
  until it's back.
- **Host PC must stay on and logged in** (the site starts at login).
