// Remote control for Personal Control.
//
// On the PC that runs the site, the app can turn on the hub (Hub.cs): a small
// server on 127.0.0.1 that friends' copies of the app reach through the
// Cloudflare Tunnel (control.<domain> -> localhost:3100) with an access key.
// It forwards their site requests to /api/control and runs a fixed list of PC
// jobs (HandlePcOp). On a PC without the site folder the app runs in remote
// mode and sends everything through the hub instead.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace PersonalControl
{
    /// Where a remote copy of the app connects: the hub address and its key,
    /// plus an optional Cloudflare Access service token. Secrets are encrypted
    /// for this Windows user (DPAPI).
    class RemoteConfig
    {
        public string HubUrl, Key, AccessId, AccessSecret;

        static string File_ { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Personal", "remote.json"); } }

        static string Protect(string value)
        {
            if (string.IsNullOrEmpty(value)) return null;
            return Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(value), null, DataProtectionScope.CurrentUser));
        }

        static string Unprotect(string value)
        {
            if (string.IsNullOrEmpty(value)) return null;
            try { return Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(value), null, DataProtectionScope.CurrentUser)); }
            catch { return null; }
        }

        public static RemoteConfig Load()
        {
            try
            {
                if (!File.Exists(File_)) return null;
                var data = Json.Parse(File.ReadAllText(File_));
                var config = new RemoteConfig
                {
                    HubUrl = Json.Str(data, "hubUrl"),
                    Key = Unprotect(Json.Str(data, "key")),
                    AccessId = Json.Str(data, "accessId"),
                    AccessSecret = Unprotect(Json.Str(data, "accessSecret")),
                };
                return string.IsNullOrEmpty(config.HubUrl) || string.IsNullOrEmpty(config.Key) ? null : config;
            }
            catch { return null; }
        }

        public void Save()
        {
            Directory.CreateDirectory(Path.GetDirectoryName(File_));
            File.WriteAllText(File_, Json.Write(new Dictionary<string, object>
            {
                { "hubUrl", HubUrl }, { "key", Protect(Key) }, { "accessId", AccessId }, { "accessSecret", Protect(AccessSecret) },
            }));
        }

        public static void Delete()
        {
            try { if (File.Exists(File_)) File.Delete(File_); } catch { }
        }

        public void Apply(HttpWebRequest request)
        {
            request.Headers["X-Personal-Key"] = Key;
            if (!string.IsNullOrEmpty(AccessId) && !string.IsNullOrEmpty(AccessSecret))
            {
                request.Headers["CF-Access-Client-Id"] = AccessId;
                request.Headers["CF-Access-Client-Secret"] = AccessSecret;
            }
        }

        /// "control.example.com" → "https://control.example.com", or null if unusable.
        public static string NormalizeUrl(string text)
        {
            text = (text ?? "").Trim().TrimEnd('/');
            if (text.Length == 0) return null;
            if (!Regex.IsMatch(text, "^https?://", RegexOptions.IgnoreCase)) text = "https://" + text;
            Uri uri;
            if (!Uri.TryCreate(text, UriKind.Absolute, out uri)) return null;
            bool local = uri.Host == "localhost" || uri.Host == "127.0.0.1";
            if (uri.Scheme != "https" && !local) return null; // keys never travel unencrypted
            return uri.GetLeftPart(UriPartial.Authority);
        }
    }

    /// Asks for the hub address and access key, and tests them.
    static class ConnectDialog
    {
        public static RemoteConfig Ask(RemoteConfig current)
        {
            using (var form = new Form
            {
                Text = "Connect to your site", FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false,
                StartPosition = FormStartPosition.CenterScreen, ClientSize = new Size(520, 330), BackColor = Ui.Back, ForeColor = Ui.Text, Font = Ui.Body,
            })
            {
                Func<string, int, Label> label = delegate (string text, int y)
                {
                    var l = new Label { Text = text, Location = new Point(20, y), AutoSize = true, ForeColor = Ui.Muted, Font = Ui.Small };
                    form.Controls.Add(l);
                    return l;
                };
                Func<int, bool, TextBox> box = delegate (int y, bool secret)
                {
                    var b = new TextBox { Location = new Point(20, y), Size = new Size(480, 26), BackColor = Ui.Panel, ForeColor = Ui.Text, BorderStyle = BorderStyle.FixedSingle, UseSystemPasswordChar = secret };
                    form.Controls.Add(b);
                    return b;
                };

                form.Controls.Add(new Label { Text = "Personal Control (remote)", Font = Ui.Title, AutoSize = true, Location = new Point(18, 12) });
                label("Hub address (from the site's owner), like control.example.com", 58);
                var url = box(76, false);
                label("Access key", 110);
                var key = box(128, true);
                label("Cloudflare Access service token, only if the owner gave you one (optional)", 162);
                var accessId = box(180, false);
                var accessSecret = box(214, true);
                new ToolTip().SetToolTip(accessId, "Client ID");
                new ToolTip().SetToolTip(accessSecret, "Client secret");
                var status = label("", 250);
                status.MaximumSize = new Size(480, 0);

                if (current != null)
                {
                    url.Text = current.HubUrl;
                    key.Text = current.Key;
                    accessId.Text = current.AccessId ?? "";
                    accessSecret.Text = current.AccessSecret ?? "";
                }

                RemoteConfig result = null;
                var connect = new Button { Text = "Connect", Location = new Point(390, 284), Size = new Size(110, 32), FlatStyle = FlatStyle.Flat, BackColor = Ui.VioletDark };
                connect.FlatAppearance.BorderColor = Ui.Violet;
                var cancel = new Button { Text = "Cancel", Location = new Point(272, 284), Size = new Size(110, 32), FlatStyle = FlatStyle.Flat, BackColor = Ui.Panel, DialogResult = DialogResult.Cancel };
                cancel.FlatAppearance.BorderColor = Ui.Line;
                form.Controls.Add(connect);
                form.Controls.Add(cancel);
                form.CancelButton = cancel;
                form.AcceptButton = connect;

                connect.Click += delegate
                {
                    var hub = RemoteConfig.NormalizeUrl(url.Text);
                    if (hub == null) { status.ForeColor = Ui.Red; status.Text = "Use the https:// address the owner gave you."; return; }
                    if (key.Text.Trim().Length < 20) { status.ForeColor = Ui.Red; status.Text = "Paste the whole access key (it starts with pck_)."; return; }
                    var config = new RemoteConfig { HubUrl = hub, Key = key.Text.Trim(), AccessId = accessId.Text.Trim(), AccessSecret = accessSecret.Text.Trim() };
                    status.ForeColor = Ui.Muted;
                    status.Text = "Connecting…";
                    form.Refresh();
                    var api = new ControlApi(new SiteInfo(), config);
                    var text = api.Call("POST", "/hello", Encoding.UTF8.GetBytes("{}"), "application/json", 20000);
                    var hello = text == null ? null : Json.Parse(text);
                    if (hello == null || !Json.Bool(hello, "ok"))
                    {
                        status.ForeColor = Ui.Red;
                        status.Text = "Couldn't connect: " + (api.LastError ?? "unexpected answer") + ".";
                        return;
                    }
                    config.Save();
                    result = config;
                    form.DialogResult = DialogResult.OK;
                };

                return form.ShowDialog() == DialogResult.OK ? result : null;
            }
        }
    }

    partial class MainForm
    {
        const string TunnelTask = "Personal tunnel restart";
        static readonly string[] LogNames = { "next.err.log", "next.log", "start-site.log", "pg.err.log", "events.csv", "update-site.log" };

        KeyStore keys;
        ActivityLog activity;
        HubServer hub;
        readonly Throttle throttle = new Throttle();
        readonly List<KeyValuePair<long, string>> hostLog = new List<KeyValuePair<long, string>>();
        long hostLogSeq, remoteLogSeq;
        Dictionary<string, object> lastStatusData;
        bool hostBusy;

        // ============================================================ helpers

        static Dictionary<string, object> Ok(string message)
        {
            var result = new Dictionary<string, object> { { "ok", true } };
            if (message != null) result["message"] = message;
            return result;
        }

        static Dictionary<string, object> Fail(string error)
        {
            return new Dictionary<string, object> { { "ok", false }, { "error", error } };
        }

        /// Runs a PC job: here when this PC runs the site, else on the site's PC through the hub.
        void Pc(string op, Dictionary<string, object> data, Action<Dictionary<string, object>> onOk)
        {
            var payload = data != null ? new Dictionary<string, object>(data) : new Dictionary<string, object>();
            payload["op"] = op;
            ThreadPool.QueueUserWorkItem(delegate
            {
                Dictionary<string, object> result = null;
                string error = null;
                if (remote) { result = api.Hub(payload, 60000); error = api.LastError; }
                else
                {
                    try { result = HandlePcOp(op, payload, "this PC"); }
                    catch (Exception failure) { error = failure.Message; }
                }
                BeginInvoke(new Action(delegate
                {
                    if (result == null || !Json.Bool(result, "ok"))
                    {
                        Log("That didn't work: " + ((result != null ? Json.Str(result, "error") : error) ?? "no answer"));
                        return;
                    }
                    var message = Json.Str(result, "message");
                    if (message != null) Log(message);
                    if (onOk != null) onOk(result);
                }));
            });
        }

        void OpenSite(string path)
        {
            var root = site.PublicUrl ?? (remote ? null : "http://localhost:" + site.WebPort);
            if (root == null) { Log("The site's address isn't known yet."); return; }
            if (path.StartsWith("http://") || path.StartsWith("https://")) Open(path);
            else Open(root + (path.StartsWith("/") || path.Length == 0 ? path : "/" + path));
        }

        void RememberLog(string line)
        {
            lock (hostLog)
            {
                hostLog.Add(new KeyValuePair<long, string>(++hostLogSeq, line));
                if (hostLog.Count > 500) hostLog.RemoveRange(0, hostLog.Count - 400);
            }
        }

        /// Free space where the site and its videos live.
        Dictionary<string, object> DiskReport()
        {
            var roots = new[] { site.Repo, site.VideoDir }.Where(p => p != null)
                .Select(p => { try { return Path.GetPathRoot(Path.GetFullPath(p)); } catch { return null; } })
                .Where(r => r != null).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
            var parts = new List<string>();
            bool low = false;
            foreach (var root in roots)
            {
                try
                {
                    var drive = new DriveInfo(root);
                    double free = drive.AvailableFreeSpace / 1024.0 / 1024 / 1024;
                    parts.Add(root.TrimEnd('\\') + " " + free.ToString("0") + " GB free of " + (drive.TotalSize / 1024.0 / 1024 / 1024).ToString("0"));
                    if (free < 10) low = true;
                }
                catch { }
            }
            return new Dictionary<string, object>
            {
                { "ok", true }, { "low", low },
                { "text", "Disk: " + string.Join("   ·   ", parts.ToArray()) + (low ? "   ·   LOW: under 10 GB" : "") },
            };
        }

        void ShowDisk(Dictionary<string, object> report)
        {
            diskText.Text = Json.Str(report, "text") ?? "";
            diskText.ForeColor = Json.Bool(report, "low") ? Ui.Red : Ui.Muted;
        }

        void CheckDisksAnywhere()
        {
            if (!remote) { CheckDisks(false); Log(diskText.Text); return; }
            Pc("disks", null, delegate (Dictionary<string, object> report) { ShowDisk(report); Log(diskText.Text); });
        }

        /// Uptime bars and summary from this PC's history files.
        Dictionary<string, object> UptimeReport()
        {
            var slots = new int[96];
            for (int i = 0; i < slots.Length; i++) slots[i] = -1;
            var start = DateTime.Now.AddHours(-24);
            int upMinutes = 0, minutes = 0;
            try
            {
                if (File.Exists(UptimeFile))
                {
                    foreach (var line in File.ReadAllLines(UptimeFile).Reverse().Take(1500))
                    {
                        var parts = line.Split(',');
                        DateTime when;
                        if (parts.Length != 2 || !DateTime.TryParseExact(parts[0], "yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out when) || when < start) continue;
                        int slot = Math.Min(95, (int)((when - start).TotalMinutes / 15));
                        int up = parts[1] == "1" ? 1 : 0;
                        slots[slot] = slots[slot] == -1 ? up : slots[slot] == up ? up : 2;
                        minutes++;
                        upMinutes += up;
                    }
                }
            }
            catch { }

            var events = ReadEvents(TimeSpan.FromDays(7));
            int crashes = events.Count(e => e[1] == "crash"), restarts = events.Count(e => e[1] == "restart" || e[1] == "start");
            var lastCrash = events.LastOrDefault(e => e[1] == "crash");
            var text = (minutes > 0 ? "Up " + (100.0 * upMinutes / minutes).ToString("0.0") + "% of the last 24 h" : "Recording uptime while this app runs") +
                "   ·   7 days: " + restarts + " starts/restarts, " + crashes + " crashes" +
                (lastCrash != null ? "   ·   Last crash " + lastCrash[0].Substring(5, 11) + ": " + lastCrash[2] : "");
            return new Dictionary<string, object> { { "slots", slots }, { "text", text } };
        }

        void ApplyUptime(Dictionary<string, object> report)
        {
            if (report == null) return;
            var slots = Json.Arr(report, "slots").Select(s => Convert.ToInt32(s, CultureInfo.InvariantCulture)).ToArray();
            if (slots.Length == 96) { uptimeChart.Slots = slots; uptimeChart.Invalidate(); }
            uptimeText.Text = Json.Str(report, "text") ?? "";
            uptimeText.MaximumSize = new Size(ContentWidth - 24, 18);
            uptimeText.AutoEllipsis = true;
        }

        /// Log text: from this PC, or from the site's PC in remote mode.
        string GetLog(string name, bool onlyErrors, int lines)
        {
            if (!remote) return ReadLog(name, onlyErrors, lines);
            var result = api.Hub(new Dictionary<string, object> { { "op", "logs" }, { "name", name }, { "onlyErrors", onlyErrors }, { "lines", lines } }, 30000);
            return result != null && Json.Bool(result, "ok") ? Json.Str(result, "text") ?? "" : "(couldn't read the log: " + api.LastError + ")";
        }

        static List<Dictionary<string, object>> RunningApps()
        {
            var skip = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                "explorer", "personalcontrol", "applicationframehost", "systemsettings", "textinputhost", "shellexperiencehost",
                "searchhost", "startmenuexperiencehost", "lockapp", "claude",
            };
            var choices = new List<Dictionary<string, object>>();
            foreach (var process in Process.GetProcesses())
            {
                try
                {
                    if (process.MainWindowHandle == IntPtr.Zero || skip.Contains(process.ProcessName)) continue;
                    var title = process.MainWindowTitle;
                    if (string.IsNullOrWhiteSpace(title)) continue;
                    string description = null;
                    try { description = process.MainModule.FileVersionInfo.FileDescription; } catch { }
                    var exe = (process.ProcessName + ".exe").ToLowerInvariant();
                    if (choices.Any(c => (string)c["exe"] == exe)) continue;
                    var clean = (string.IsNullOrWhiteSpace(description) ? title : description).Replace("|", "/").Trim();
                    choices.Add(new Dictionary<string, object> { { "exe", exe }, { "title", clean.Length > 80 ? clean.Substring(0, 80) : clean } });
                }
                catch { }
                finally { process.Dispose(); }
            }
            return choices.OrderBy(c => (string)c["exe"]).ToList();
        }

        bool TunnelTaskExists()
        {
            return SiteInfo.Run("schtasks.exe", "/Query /TN \"" + TunnelTask + "\"", null, 10000).Contains(TunnelTask);
        }

        /// One-time, with administrator permission: a task that restarts the
        /// tunnel service, so later restarts (also from friends' apps) need no prompt.
        void AllowRemoteTunnelRestart()
        {
            var user = (Environment.UserDomainName + "\\" + Environment.UserName).Replace("'", "''");
            var script =
                "$a = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '-NoProfile -WindowStyle Hidden -Command Restart-Service -Name Cloudflared -Force'; " +
                "$p = New-ScheduledTaskPrincipal -UserId '" + user + "' -LogonType Interactive -RunLevel Highest; " +
                "$s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 2); " +
                "Register-ScheduledTask -TaskName '" + TunnelTask + "' -Action $a -Principal $p -Settings $s -Force | Out-Null";
            try
            {
                var process = Process.Start(new ProcessStartInfo("powershell.exe", "-NoProfile -EncodedCommand " + Convert.ToBase64String(Encoding.Unicode.GetBytes(script)))
                {
                    UseShellExecute = true, Verb = "runas", WindowStyle = ProcessWindowStyle.Hidden,
                });
                ThreadPool.QueueUserWorkItem(delegate
                {
                    if (process != null) { process.WaitForExit(60000); process.Dispose(); }
                    Log(TunnelTaskExists() ? "Tunnel restarts no longer need administrator permission (also from friends' apps)." : "Couldn't set up tunnel restarts.");
                });
            }
            catch (System.ComponentModel.Win32Exception) { Log("Cancelled."); }
        }

        // ================================================================ hub

        void StartHub()
        {
            if (hub == null) hub = new HubServer(HandleHub);
            if (settings.Flag("hubEnabled", false))
            {
                int port = settings.Int("hubPort", 3100);
                if (hub.Start(port)) Log("Hub is on: 127.0.0.1:" + port + " (friends' apps connect through the tunnel).");
                else Log("The hub couldn't start on port " + port + ": " + hub.LastError);
            }
            else hub.Stop();
            ShowHubState();
        }

        void ShowHubState()
        {
            if (hubState == null || hub == null) return;
            if (InvokeRequired) { BeginInvoke(new Action(ShowHubState)); return; }
            hubState.Text = hub.Running ? "On, listening on 127.0.0.1:" + hub.Port : settings.Flag("hubEnabled", false) ? "Couldn't start: " + hub.LastError : "Off";
            hubState.ForeColor = hub.Running ? Ui.Green : Ui.Muted;
        }

        HubResponse HandleHub(HubRequest request)
        {
            if (!request.Path.StartsWith("/hub/")) return HubResponse.Error(404, "Not found");
            var client = request.Client;
            if (throttle.Blocked(client)) return HubResponse.Error(429, "Too many wrong keys. Try again in 15 minutes.");
            var actor = keys.Check(request.Header("x-personal-key"));
            if (actor == null)
            {
                throttle.Miss(client);
                return HubResponse.Error(401, "That access key isn't valid (it may have been revoked).");
            }

            if (request.Path == "/hub/hello")
            {
                activity.Add(actor, "connected from " + client);
                Log(actor + " connected.");
                return HubResponse.Json(200, new Dictionary<string, object> { { "ok", true }, { "name", actor }, { "site", site.PublicUrl } });
            }

            if (request.Path == "/hub/pc" && request.Method == "POST")
            {
                var payload = Json.Parse(Encoding.UTF8.GetString(request.Body)) ?? new Dictionary<string, object>();
                Dictionary<string, object> result;
                try { result = HandlePcOp(Json.Str(payload, "op") ?? "", payload, actor); }
                catch (Exception error) { result = Fail(error.Message); }
                return HubResponse.Json(Json.Bool(result, "ok") ? 200 : 400, result);
            }

            if (request.Path.StartsWith("/hub/api/control")) return Forward(request, actor);
            return HubResponse.Error(404, "Not found");
        }

        /// Passes a request on to the site's /api/control routes with this PC's key.
        HubResponse Forward(HubRequest request, string actor)
        {
            var path = request.Path.Substring(4);
            if (path.Contains("..") || path.Contains("//") || path.Contains("\\") || !(path == "/api/control" || path.StartsWith("/api/control/")))
                return HubResponse.Error(404, "Not found");
            if (request.Query.IndexOfAny(new[] { '\r', '\n', ' ' }) >= 0) return HubResponse.Error(400, "Bad query");

            if (request.Method == "POST") NoteSiteChange(actor, path, request.Body);

            try
            {
                var http = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + site.WebPort + path + request.Query);
                http.Method = request.Method;
                http.Proxy = null;
                http.Timeout = 300000;
                http.ReadWriteTimeout = 300000;
                http.AllowAutoRedirect = false;
                http.UserAgent = "PersonalControl-hub/2.0";
                http.Headers["Authorization"] = "Bearer " + api.Token();
                if (request.Method != "GET" && request.Method != "HEAD")
                {
                    http.ContentType = request.Header("content-type") ?? "application/json";
                    http.ContentLength = request.Body.Length;
                    using (var stream = http.GetRequestStream()) stream.Write(request.Body, 0, request.Body.Length);
                }
                HttpWebResponse response;
                try { response = (HttpWebResponse)http.GetResponse(); }
                catch (WebException error)
                {
                    response = error.Response as HttpWebResponse;
                    if (response == null) return HubResponse.Error(502, "The site on the host PC isn't answering.");
                }
                using (response)
                using (var stream = response.GetResponseStream())
                using (var memory = new MemoryStream())
                {
                    stream.CopyTo(memory);
                    return new HubResponse { Status = (int)response.StatusCode, ContentType = response.ContentType ?? "application/json", Body = memory.ToArray() };
                }
            }
            catch (Exception error) { return HubResponse.Error(502, "The site on the host PC isn't answering: " + error.Message); }
        }

        /// Writes what a friend changed to the activity log (reads aren't logged).
        void NoteSiteChange(string actor, string path, byte[] body)
        {
            string what;
            if (path.StartsWith("/api/control/upload")) what = path.EndsWith("/finish") ? "finished a video upload" : "started a video upload";
            else
            {
                var payload = body.Length < 100000 ? Json.Parse(Encoding.UTF8.GetString(body)) : null;
                var action = Json.Str(payload, "action") ?? (body.Length >= 100000 ? "upload" : "?");
                if (action == "snapshot" || action == "design.get") return;
                what = "site: " + action;
                var id = Json.Str(payload, "id");
                if (id != null) what += " " + id;
            }
            activity.Add(actor, what);
        }

        /// The fixed jobs other PCs can run here. Nothing runs typed commands.
        Dictionary<string, object> HandlePcOp(string op, Dictionary<string, object> data, string actor)
        {
            switch (op)
            {
                case "status": return StatusReport(data);
                case "start": return Job(actor, "start the site", "Starting the site", StartSite);
                case "stop": return Job(actor, "stop the site", "Stopping the site", StopSite);
                case "restart": return Job(actor, "restart the site", "Restarting the site", delegate { StopSite(); StartSite(); });
                case "rebuild": return Job(actor, "rebuild the site", "Rebuilding", RebuildSteps);
                case "update": return Job(actor, "update the site from GitHub", "Updating from git", UpdateSteps);

                case "tunnel.restart":
                    if (!TunnelTaskExists()) return Fail("Tunnel restarts from other PCs aren't allowed yet. On the site's PC: Access tab → Allow remote tunnel restarts.");
                    activity.Add(actor, "restart the tunnel");
                    AddEvent("tunnel", "restart by " + actor);
                    Log(actor + " restarted the tunnel.");
                    SiteInfo.Run("schtasks.exe", "/Run /TN \"" + TunnelTask + "\"", null, 15000);
                    lastPublicCheck = DateTime.MinValue;
                    return Ok("Restarting the tunnel. The public site drops for a few seconds.");

                case "disks": return DiskReport();

                case "logs":
                {
                    var name = Json.Str(data, "name");
                    if (!LogNames.Contains(name)) return Fail("Unknown log");
                    int lines = (int)Math.Max(10, Math.Min(2000, Json.Num(data, "lines")));
                    var result = Ok(null);
                    result["text"] = ReadLog(name, Json.Bool(data, "onlyErrors"), lines);
                    return result;
                }

                case "apps":
                {
                    var result = Ok(null);
                    result["apps"] = RunningApps();
                    return result;
                }

                case "backup.now":
                    if (backingUp) return Fail("A backup is already running.");
                    activity.Add(actor, "back up");
                    ThreadPool.QueueUserWorkItem(delegate { MakeBackup(); });
                    return Ok("Backing up on the site's PC…");

                case "backup.list":
                {
                    var result = Ok(null);
                    result["backups"] = BackupFiles().Select(f => new Dictionary<string, object>
                    {
                        { "name", f.Name }, { "size", f.Length }, { "when", f.LastWriteTime.ToString("yyyy-MM-dd HH:mm") },
                    }).ToArray();
                    return result;
                }

                case "backup.restore":
                {
                    var name = Json.Str(data, "name") ?? "";
                    if (!Regex.IsMatch(name, @"^personal-backup-[\w-]+\.zip$")) return Fail("Pick one of the saved backups.");
                    var file = Path.Combine(BackupDir, name);
                    if (!File.Exists(file)) return Fail("That backup isn't there any more.");
                    return Job(actor, "restore " + name, "Restoring " + name, delegate { RestoreFile(file); });
                }

                case "keys.list":
                {
                    var result = Ok(null);
                    result["keys"] = keys.List();
                    return result;
                }

                case "keys.create":
                {
                    var name = (Json.Str(data, "name") ?? "").Trim();
                    if (name.Length == 0 || name.Length > 40 || name.IndexOfAny(new[] { '|', '\r', '\n' }) >= 0) return Fail("Name the key (up to 40 characters).");
                    var key = keys.Create(name);
                    activity.Add(actor, "created an access key for " + name);
                    var result = Ok(null);
                    result["key"] = key;
                    return result;
                }

                case "keys.revoke":
                {
                    var id = Json.Str(data, "id") ?? "";
                    var entry = keys.List().FirstOrDefault(k => Json.Str(k, "id") == id);
                    if (entry == null || !keys.Revoke(id)) return Fail("That key isn't there any more.");
                    activity.Add(actor, "revoked the access key for " + Json.Str(entry, "name"));
                    return Ok("Revoked the key for " + Json.Str(entry, "name") + ".");
                }

                case "activity":
                {
                    var result = Ok(null);
                    result["items"] = activity.Recent(200);
                    return result;
                }

                default: return Fail("Unknown job: " + op);
            }
        }

        Dictionary<string, object> Job(string actor, string what, string label, Action work)
        {
            if (busy) return Fail("The site's PC is busy with something else; try again in a minute.");
            activity.Add(actor, what);
            if (actor != "this PC") Log(actor + " asked to " + what + ".");
            RunInBackground(label, work);
            return Ok(null);
        }

        Dictionary<string, object> StatusReport(Dictionary<string, object> data)
        {
            var result = lastStatusData != null ? new Dictionary<string, object>(lastStatusData) : new Dictionary<string, object>();
            result["ok"] = true;
            result["busy"] = busy;
            result["publicUrl"] = site.PublicUrl;
            result["uptime"] = UptimeReport();
            result["disk"] = DiskReport();
            long since = Json.Num(data, "since");
            lock (hostLog)
            {
                var lines = hostLog.Where(l => l.Key > since).Select(l => l.Value).ToList();
                int keep = since == 0 ? 30 : 200;
                result["log"] = lines.Skip(Math.Max(0, lines.Count - keep)).ToArray();
                result["logSeq"] = hostLogSeq;
            }
            return result;
        }

        /// Remote mode: status of the site's PC, every 5 seconds.
        void RemoteStatus()
        {
            var payload = new Dictionary<string, object> { { "op", "status" }, { "since", remoteLogSeq } };
            ThreadPool.QueueUserWorkItem(delegate
            {
                var result = api.Hub(payload, 20000);
                var error = api.LastError;
                BeginInvoke(new Action(delegate
                {
                    checking = false;
                    if (result == null || !Json.Bool(result, "ok"))
                    {
                        headline.Text = "Can't reach the site's PC: " + (error ?? "no answer") + ".";
                        headline.ForeColor = Ui.Red;
                        foreach (var key in dots.Keys.ToList()) SetRow(key, Ui.Muted, "—");
                        tray.Icon = TrayIcon(Ui.Red);
                        webUp = false;
                        return;
                    }
                    long seq = Json.Num(result, "logSeq");
                    if (seq < remoteLogSeq) remoteLogSeq = 0; // the app on the site's PC restarted
                    foreach (var line in Json.Arr(result, "log")) AppendLog("site PC  " + Convert.ToString(line));
                    remoteLogSeq = seq;

                    var url = Json.Str(result, "publicUrl");
                    if (url != null) site.PublicUrl = url;
                    publicStatus = (int)(result.ContainsKey("publicStatus") ? Json.Num(result, "publicStatus") : -1);
                    bool working = Json.Bool(result, "busy");
                    if (working != hostBusy) { hostBusy = working; SetBusy(working); }
                    ApplyUptime(Json.Obj(result, "uptime"));
                    ShowDisk(Json.Obj(result, "disk"));
                    ShowStatus(Json.Bool(result, "web"), (int)Json.Num(result, "webStatus"), Json.Bool(result, "db"), Json.Str(result, "tunnel") ?? "Unknown");
                }));
            });
        }

        // ============================================================= Access

        CheckBox hubEnabled;
        NumericUpDown hubPort;
        Label hubState, accessWho;
        ListView keyList, activityList;
        TextBox keyName;

        void BuildAccessPage(Panel page)
        {
            int y;
            if (remote)
            {
                var connection = AddCard(page, 20, 0, ContentWidth, 92, "Connection");
                accessWho = AddLabel(connection, "Connected to " + api.Remote.HubUrl, 12, 32, Ui.Text, Ui.Body);
                AddSmallButton(connection, "Change connection…", 12, 58, 150, delegate
                {
                    var config = ConnectDialog.Ask(api.Remote);
                    if (config == null) return;
                    api.Remote = config;
                    accessWho.Text = "Connected to " + config.HubUrl;
                    Log("Connected to " + config.HubUrl + ".");
                });
                AddSmallButton(connection, "Forget this connection and quit", 170, 58, 220, delegate
                {
                    if (!Confirm("Forget the address and key on this PC? You'll need the key again to reconnect.", "Forget connection")) return;
                    RemoteConfig.Delete();
                    reallyExit = true;
                    Close();
                });
                y = 104;
            }
            else
            {
                var hubCard = AddCard(page, 20, 0, ContentWidth, 156, "Remote access: friends run this app on their own PC");
                hubEnabled = AddCheck(hubCard, "Turn on the hub", 12, 32, delegate
                {
                    settings.Set("hubEnabled", hubEnabled.Checked);
                    settings.Set("hubPort", (int)hubPort.Value);
                    StartHub();
                });
                AddLabel(hubCard, "Port", 160, 34, Ui.Muted, Ui.Small);
                hubPort = new NumericUpDown { Location = new Point(192, 30), Size = new Size(70, 24), Minimum = 1024, Maximum = 65535, BackColor = Ui.Back, ForeColor = Ui.Text, BorderStyle = BorderStyle.FixedSingle };
                hubCard.Controls.Add(hubPort);
                hubState = AddLabel(hubCard, "Off", 280, 34, Ui.Muted, Ui.Small);
                var help = AddLabel(hubCard,
                    "1. Cloudflare → Zero Trust → Networks → Tunnels → your tunnel → Public Hostname → add control." + (site.PublicHost ?? "yourdomain") +
                    " → HTTP localhost:" + settings.Int("hubPort", 3100) + ".\n2. Create an access key below for each friend and send them PersonalControl.exe.\n" +
                    "3. On their PC the app asks for https://control." + (site.PublicHost ?? "yourdomain") + " and the key. They can do everything this app can.",
                    12, 62, Ui.Muted, Ui.Small);
                help.MaximumSize = new Size(ContentWidth - 24, 0);
                AddSmallButton(hubCard, "Show the app file", 12, 120, 140, delegate { Process.Start("explorer.exe", "/select,\"" + ExePath + "\""); });
                AddSmallButton(hubCard, "Allow remote tunnel restarts", 160, 120, 200, delegate { AllowRemoteTunnelRestart(); });
                settingUp = true;
                hubEnabled.Checked = settings.Flag("hubEnabled", false);
                hubPort.Value = Math.Max(1024, Math.Min(65535, settings.Int("hubPort", 3100)));
                settingUp = false;
                hubPort.ValueChanged += delegate
                {
                    settings.Set("hubPort", (int)hubPort.Value);
                    if (hubEnabled.Checked) StartHub();
                };
                y = 168;
            }

            var keyCard = AddCard(page, 20, y, ContentWidth, 230, "Access keys (anyone with a key can do everything this app can)");
            keyList = AddList(keyCard, 12, 32, ContentWidth - 24, 150, "Name:220", "Created:220", "Last used:220");
            keyName = AddText(keyCard, 12, 192, 240, "Who it's for, e.g. Jake");
            keyName.MaxLength = 40;
            AddSmallButton(keyCard, "Create key", 260, 192, 100, delegate { CreateKey(); });
            AddSmallButton(keyCard, "Revoke", 368, 192, 90, delegate { RevokeKey(); });
            y += 242;

            var log = AddCard(page, 20, y, ContentWidth, 620 - y, "What people did through the hub");
            activityList = AddList(log, 12, 32, ContentWidth - 24, 620 - y - 44, "When:150", "Who:130", "What:430");
        }

        void LoadAccess()
        {
            ShowHubState();
            Action<object[]> showKeys = delegate (object[] list)
            {
                FillList(keyList, list.OfType<Dictionary<string, object>>().Select(k => Row(Json.Str(k, "id"),
                    Json.Str(k, "name"), When(Json.Str(k, "created")), Json.Str(k, "lastUsed") != null ? When(Json.Str(k, "lastUsed")) : "never")));
            };
            Action<object[]> showActivity = delegate (object[] list)
            {
                FillList(activityList, list.OfType<Dictionary<string, object>>().Select(a => Row(null, Json.Str(a, "when"), Json.Str(a, "who"), Json.Str(a, "what"))));
            };
            if (!remote)
            {
                showKeys(keys.List().Cast<object>().ToArray());
                showActivity(activity.Recent(200).Cast<object>().ToArray());
                return;
            }
            Pc("keys.list", null, delegate (Dictionary<string, object> r) { showKeys(Json.Arr(r, "keys")); });
            Pc("activity", null, delegate (Dictionary<string, object> r) { showActivity(Json.Arr(r, "items")); });
        }

        void CreateKey()
        {
            var name = keyName.Text.Trim();
            if (name.Length == 0) { MessageBox.Show(this, "Type who the key is for first.", "Access keys"); return; }
            Pc("keys.create", new Dictionary<string, object> { { "name", name } }, delegate (Dictionary<string, object> result)
            {
                var key = Json.Str(result, "key");
                keyName.Text = "";
                LoadAccess();
                try { Clipboard.SetText(key); } catch { }
                MessageBox.Show(this,
                    "Access key for " + name + " (copied to the clipboard):\n\n" + key +
                    "\n\nIt's only shown now. Send it privately; anyone with it can control the site. Revoke it here any time.",
                    "Access key created", MessageBoxButtons.OK, MessageBoxIcon.Information);
            });
        }

        void RevokeKey()
        {
            var id = SelectedId(keyList);
            if (id == null) { MessageBox.Show(this, "Select a key first.", "Access keys"); return; }
            var name = keyList.SelectedItems[0].Text;
            if (!Confirm("Revoke the key for " + name + "? Their app stops working right away.", "Revoke key")) return;
            Pc("keys.revoke", new Dictionary<string, object> { { "id", id } }, delegate { LoadAccess(); });
        }
    }
}
