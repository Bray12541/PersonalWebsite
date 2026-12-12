// Personal Control: a Windows app to run, watch and manage the self-hosted
// site. Built with the C# compiler that ships with Windows (.NET Framework 4,
// C# 5), so it needs no SDK: see build.ps1 next to it.
//
// Site data (stats, guestbook, what's showing, switches, backups) comes from
// the site's private /api/control route, which only answers this PC directly
// on 127.0.0.1 with the key in .data\control-token.

using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.ServiceProcess;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: System.Reflection.AssemblyTitle("Personal Control")]
[assembly: System.Reflection.AssemblyProduct("Personal Control")]
[assembly: System.Reflection.AssemblyVersion("2.0.0.0")]

namespace PersonalControl
{
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            bool created;
            // A --remote copy (connected to a hub) may run next to the normal one.
            bool forceRemote = Array.IndexOf(args, "--remote") >= 0;
            using (var mutex = new Mutex(true, forceRemote ? "PersonalControl.SingleInstance.Remote" : "PersonalControl.SingleInstance", out created))
            {
                if (!created)
                {
                    // Already running: ask that copy to show itself.
                    NativeMethods.PostMessage((IntPtr)NativeMethods.HWND_BROADCAST, NativeMethods.WM_SHOWME, IntPtr.Zero, IntPtr.Zero);
                    return;
                }

                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);

                bool tray = Array.IndexOf(args, "--tray") >= 0;
                string repo = forceRemote ? null : SiteInfo.FindRepo();
                if (repo == null)
                {
                    // Not on the site's PC: connect to its hub through the tunnel.
                    var config = RemoteConfig.Load();
                    if (config == null || Array.IndexOf(args, "--connect") >= 0)
                    {
                        config = ConnectDialog.Ask(config);
                        if (config == null) return;
                    }
                    Application.Run(new MainForm(new SiteInfo(), config, tray));
                    return;
                }

                Application.Run(new MainForm(new SiteInfo(repo), null, tray));
            }
        }
    }

    static class NativeMethods
    {
        public const int HWND_BROADCAST = 0xffff;
        public const int WM_HOTKEY = 0x0312;
        public const uint MOD_ALT = 0x1, MOD_CONTROL = 0x2, MOD_NOREPEAT = 0x4000;
        public static readonly int WM_SHOWME = RegisterWindowMessage("PersonalControl.ShowMe");

        [DllImport("user32")]
        public static extern bool PostMessage(IntPtr hwnd, int msg, IntPtr wparam, IntPtr lparam);

        [DllImport("user32")]
        public static extern int RegisterWindowMessage(string message);

        [DllImport("user32")]
        public static extern bool RegisterHotKey(IntPtr hwnd, int id, uint modifiers, uint key);

        [DllImport("user32")]
        public static extern bool UnregisterHotKey(IntPtr hwnd, int id);
    }

    // ------------------------------------------------------------------ JSON

    static class Json
    {
        static readonly JavaScriptSerializer serializer = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 256 };

        public static Dictionary<string, object> Parse(string text)
        {
            try { return serializer.DeserializeObject(text) as Dictionary<string, object>; }
            catch { return null; }
        }

        public static string Write(object value) { return serializer.Serialize(value); }

        static object Get(Dictionary<string, object> d, string key)
        {
            object value;
            return d != null && d.TryGetValue(key, out value) ? value : null;
        }

        public static Dictionary<string, object> Obj(Dictionary<string, object> d, string key) { return Get(d, key) as Dictionary<string, object>; }
        public static object[] Arr(Dictionary<string, object> d, string key) { return Get(d, key) as object[] ?? new object[0]; }
        public static string Str(Dictionary<string, object> d, string key) { var v = Get(d, key); return v == null ? null : Convert.ToString(v, CultureInfo.InvariantCulture); }
        public static bool Bool(Dictionary<string, object> d, string key) { var v = Get(d, key); return v is bool && (bool)v; }

        public static long Num(Dictionary<string, object> d, string key)
        {
            var v = Get(d, key);
            if (v == null) return 0;
            try { return Convert.ToInt64(v, CultureInfo.InvariantCulture); } catch { return 0; }
        }
    }

    // ------------------------------------------------------------- site info

    /// Everything the app knows about the site: paths, ports and commands.
    class SiteInfo
    {
        public const string TaskName = "Personal site";
        public readonly string Repo;
        public readonly string LogDir;
        public readonly int WebPort = 3000;
        public readonly int DbPort = 55432;
        public string PublicUrl;
        public readonly string VideoDir;
        public readonly string UploadDir;

        /// Remote mode: no site folder on this PC; the hub reports the address.
        public SiteInfo()
        {
            LogDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Personal");
            Directory.CreateDirectory(LogDir);
        }

        public SiteInfo(string repo)
        {
            Repo = repo;
            LogDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Personal");
            Directory.CreateDirectory(LogDir);

            var env = ReadEnv(Path.Combine(repo, ".env"));
            string appUrl;
            PublicUrl = env.TryGetValue("APP_URL", out appUrl) && appUrl.StartsWith("http") ? appUrl.TrimEnd('/') : null;

            string dbUrl;
            if (env.TryGetValue("DATABASE_URL", out dbUrl))
            {
                var match = Regex.Match(dbUrl, @"@[^:/]+:(\d+)/");
                int port;
                if (match.Success && int.TryParse(match.Groups[1].Value, out port)) DbPort = port;
            }

            UploadDir = FullPath(env, "UPLOAD_DIR", Path.Combine(repo, "uploads"));
            VideoDir = FullPath(env, "VIDEO_DIR", Path.Combine(repo, "uploads", "videos"));
        }

        string FullPath(Dictionary<string, string> env, string key, string fallback)
        {
            string value;
            if (!env.TryGetValue(key, out value) || value.Trim().Length == 0) return fallback;
            value = value.Trim().Replace('/', '\\');
            return Path.GetFullPath(Path.IsPathRooted(value) ? value : Path.Combine(Repo, value));
        }

        public string PublicHost
        {
            get
            {
                try { return PublicUrl == null ? null : new Uri(PublicUrl).Host; }
                catch { return null; }
            }
        }

        public static string FindRepo()
        {
            var dir = new DirectoryInfo(AppDomain.CurrentDomain.BaseDirectory);
            while (dir != null)
            {
                if (File.Exists(Path.Combine(dir.FullName, "package.json")) &&
                    File.Exists(Path.Combine(dir.FullName, "deploy", "start-site.ps1")))
                    return dir.FullName;
                dir = dir.Parent;
            }
            return null;
        }

        static Dictionary<string, string> ReadEnv(string file)
        {
            var values = new Dictionary<string, string>();
            if (!File.Exists(file)) return values;
            foreach (var raw in File.ReadAllLines(file))
            {
                var line = raw.Trim();
                if (line.Length == 0 || line.StartsWith("#")) continue;
                int eq = line.IndexOf('=');
                if (eq <= 0) continue;
                var value = line.Substring(eq + 1).Trim();
                if (value.Length >= 2 && (value[0] == '"' || value[0] == '\'') && value[value.Length - 1] == value[0])
                    value = value.Substring(1, value.Length - 2);
                values[line.Substring(0, eq).Trim()] = value;
            }
            return values;
        }

        public static bool IsListening(int port)
        {
            try
            {
                using (var client = new TcpClient())
                {
                    var result = client.BeginConnect("127.0.0.1", port, null, null);
                    bool ok = result.AsyncWaitHandle.WaitOne(800) && client.Connected;
                    if (ok) client.EndConnect(result);
                    return ok;
                }
            }
            catch { return false; }
        }

        /// HTTP status of a GET, or 0 when it could not connect.
        public static int HttpStatus(string url, int timeoutMs)
        {
            try
            {
                var request = (HttpWebRequest)WebRequest.Create(url);
                request.Method = "GET";
                request.Timeout = timeoutMs;
                request.ReadWriteTimeout = timeoutMs;
                request.AllowAutoRedirect = false;
                request.UserAgent = "PersonalControl/2.0";
                using (var response = (HttpWebResponse)request.GetResponse())
                    return (int)response.StatusCode;
            }
            catch (WebException error)
            {
                var response = error.Response as HttpWebResponse;
                return response != null ? (int)response.StatusCode : 0;
            }
            catch { return 0; }
        }

        public string TunnelState()
        {
            try
            {
                using (var service = new ServiceController("Cloudflared"))
                    return service.Status.ToString();
            }
            catch { return "Not installed"; }
        }

        /// Process ids listening on a TCP port, from netstat.
        public static List<int> ListeningPids(int port)
        {
            var pids = new List<int>();
            var output = Run("netstat.exe", "-ano -p tcp", null, 10000);
            foreach (var line in output.Split('\n'))
            {
                var parts = Regex.Split(line.Trim(), @"\s+");
                if (parts.Length < 5 || parts[3] != "LISTENING") continue;
                if (!parts[1].EndsWith(":" + port)) continue;
                int pid;
                if (int.TryParse(parts[4], out pid) && pid > 0 && !pids.Contains(pid)) pids.Add(pid);
            }
            return pids;
        }

        /// Run a command hidden and return its output (for quick queries).
        public static string Run(string file, string args, string workDir, int timeoutMs)
        {
            try
            {
                var info = new ProcessStartInfo(file, args)
                {
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true,
                    StandardOutputEncoding = Encoding.UTF8,
                };
                if (workDir != null) info.WorkingDirectory = workDir;
                using (var process = Process.Start(info))
                {
                    var output = process.StandardOutput.ReadToEndAsync();
                    var error = process.StandardError.ReadToEndAsync();
                    if (!process.WaitForExit(timeoutMs)) { try { process.Kill(); } catch { } }
                    return output.Result + error.Result;
                }
            }
            catch (Exception error) { return error.Message; }
        }

        public bool StartupTaskEnabled()
        {
            var xml = Run("schtasks.exe", "/Query /TN \"" + TaskName + "\" /XML", null, 10000);
            if (!xml.Contains("<Task")) return false;
            return !Regex.IsMatch(xml, @"<Settings>[\s\S]*?<Enabled>false</Enabled>");
        }

        public bool StartupTaskExists()
        {
            return Run("schtasks.exe", "/Query /TN \"" + TaskName + "\"", null, 10000).Contains(TaskName);
        }

        /// The last lines of a log file, even while the server has it open.
        public string Tail(string name, int lines)
        {
            var file = Path.Combine(LogDir, name);
            if (!File.Exists(file)) return "";
            try
            {
                using (var stream = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                {
                    long start = Math.Max(0, stream.Length - 400000);
                    stream.Seek(start, SeekOrigin.Begin);
                    using (var reader = new StreamReader(stream, Encoding.UTF8))
                    {
                        var all = reader.ReadToEnd().Replace("\r\n", "\n").Split('\n');
                        var cleaned = all.Select(l => Regex.Replace(l, @"\x1b\[[0-9;]*m", "")).ToArray();
                        return string.Join(Environment.NewLine, cleaned.Skip(Math.Max(0, cleaned.Length - lines)));
                    }
                }
            }
            catch (Exception error) { return "Couldn't read " + name + ": " + error.Message; }
        }
    }

    // ----------------------------------------------------------- control API

    /// Talks to the site's private /api/control routes: directly on this PC,
    /// or through the hub (Personal Control on the site's PC) in remote mode.
    class ControlApi
    {
        readonly SiteInfo site;
        public RemoteConfig Remote;
        string token;
        [ThreadStatic] static string lastError;
        public string LastError { get { return lastError; } set { lastError = value; } }

        public ControlApi(SiteInfo site, RemoteConfig remote) { this.site = site; Remote = remote; }

        public bool IsRemote { get { return Remote != null; } }

        public string Token()
        {
            if (token != null) return token;
            var file = Path.Combine(site.Repo, ".data", "control-token");
            if (!File.Exists(file) || File.ReadAllText(file).Trim().Length < 32)
            {
                // First run: create the shared key. The site reads the same file.
                var bytes = new byte[32];
                using (var rng = new RNGCryptoServiceProvider()) rng.GetBytes(bytes);
                Directory.CreateDirectory(Path.GetDirectoryName(file));
                File.WriteAllText(file, BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant());
            }
            token = File.ReadAllText(file).Trim();
            return token;
        }

        /// Body of the response, or null (with LastError set) on failure.
        /// path is the site path ("/api/control/..."), or "/pc" for PC jobs.
        public string Call(string method, string path, byte[] body, string contentType, int timeoutMs)
        {
            var remote = Remote;
            try
            {
                var url = remote == null ? "http://127.0.0.1:" + site.WebPort + path : remote.HubUrl + "/hub" + path;
                var request = (HttpWebRequest)WebRequest.Create(url);
                request.Method = method;
                if (remote == null) request.Proxy = null;
                request.Timeout = timeoutMs;
                request.ReadWriteTimeout = timeoutMs;
                request.UserAgent = "PersonalControl/2.0";
                request.AllowAutoRedirect = false;
                if (remote == null) request.Headers["Authorization"] = "Bearer " + Token();
                else remote.Apply(request);
                if (body != null)
                {
                    request.ContentType = contentType ?? "application/json";
                    request.ContentLength = body.Length;
                    request.AllowWriteStreamBuffering = false;
                    using (var stream = request.GetRequestStream()) stream.Write(body, 0, body.Length);
                }
                using (var response = (HttpWebResponse)request.GetResponse())
                {
                    if ((int)response.StatusCode >= 300)
                    {
                        LastError = remote != null
                            ? "Cloudflare Access asked for a sign-in. Add the service token under Access → Change connection."
                            : "Unexpected redirect from the site.";
                        return null;
                    }
                    using (var reader = new StreamReader(response.GetResponseStream(), Encoding.UTF8))
                    {
                        LastError = null;
                        return reader.ReadToEnd();
                    }
                }
            }
            catch (WebException error)
            {
                var response = error.Response as HttpWebResponse;
                if (response != null)
                {
                    int code = (int)response.StatusCode;
                    string text = "";
                    try { using (var reader = new StreamReader(response.GetResponseStream())) text = reader.ReadToEnd(); } catch { }
                    var parsed = Json.Parse(text);
                    var message = parsed != null ? Json.Str(parsed, "error") : null;
                    if (message != null) LastError = message;
                    else if (code == 404 && remote == null)
                    {
                        token = null; // re-read the key next time
                        LastError = "The site doesn't have the control API yet. Rebuild the site.";
                    }
                    else if (code == 403 && remote != null) LastError = "Cloudflare Access blocked the request. Check the service token under Access → Change connection.";
                    else if (remote != null && (code == 502 || code == 503 || code == 530)) LastError = "Can't reach the hub. Is Personal Control running on the site's PC with the hub on?";
                    else LastError = "HTTP " + code;
                }
                else LastError = error.Message;
                return null;
            }
            catch (Exception error) { LastError = error.Message; return null; }
        }

        Dictionary<string, object> PostJson(string path, Dictionary<string, object> payload, int timeoutMs)
        {
            var text = Call("POST", path, Encoding.UTF8.GetBytes(Json.Write(payload)), "application/json", timeoutMs);
            return text == null ? null : Json.Parse(text);
        }

        public string Request(string method, string body, int timeoutMs)
        {
            return Call(method, "/api/control", body == null ? null : Encoding.UTF8.GetBytes(body), "application/json", timeoutMs);
        }

        public Dictionary<string, object> Snapshot()
        {
            var text = Request("GET", null, 25000);
            return text == null ? null : Json.Parse(text);
        }

        public Dictionary<string, object> Post(Dictionary<string, object> payload) { return PostJson("/api/control", payload, 30000); }

        /// Profile, links, photos, posts, guestbook, movies, pages (/api/control/admin).
        public Dictionary<string, object> Admin(Dictionary<string, object> payload, int timeoutMs) { return PostJson("/api/control/admin", payload, timeoutMs); }

        /// A PC job on the site's PC, through the hub (remote mode only).
        public Dictionary<string, object> Hub(Dictionary<string, object> payload, int timeoutMs) { return PostJson("/pc", payload, timeoutMs); }
    }

    // -------------------------------------------------------------- settings

    /// control.ini: simple key=value settings for this app.
    class AppSettings
    {
        readonly string file;
        readonly Dictionary<string, string> values = new Dictionary<string, string>();

        public AppSettings(string file)
        {
            this.file = file;
            try
            {
                if (File.Exists(file))
                    foreach (var line in File.ReadAllLines(file))
                    {
                        int eq = line.IndexOf('=');
                        if (eq > 0) values[line.Substring(0, eq).Trim()] = line.Substring(eq + 1).Trim();
                    }
            }
            catch { }
        }

        public string Get(string key, string fallback)
        {
            string value;
            return values.TryGetValue(key, out value) ? value : fallback;
        }

        public bool Flag(string key, bool fallback)
        {
            var value = Get(key, null);
            return value == null ? fallback : value == "true";
        }

        public int Int(string key, int fallback)
        {
            int value;
            return int.TryParse(Get(key, ""), out value) ? value : fallback;
        }

        public void Set(string key, object value)
        {
            values[key] = value is bool ? ((bool)value ? "true" : "false") : Convert.ToString(value, CultureInfo.InvariantCulture);
            try { File.WriteAllLines(file, values.Select(pair => pair.Key + "=" + pair.Value).ToArray()); } catch { }
        }
    }

    // ---------------------------------------------------------------- charts

    /// 96 bars, one per 15 minutes of the last 24 hours.
    class UptimeChart : Control
    {
        public int[] Slots = new int[96]; // -1 no data, 0 down, 1 up, 2 mixed

        public UptimeChart()
        {
            DoubleBuffered = true;
            for (int i = 0; i < Slots.Length; i++) Slots[i] = -1;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            var g = e.Graphics;
            g.Clear(BackColor);
            float w = (float)Width / Slots.Length;
            for (int i = 0; i < Slots.Length; i++)
            {
                var color = Slots[i] == 1 ? Ui.Green : Slots[i] == 0 ? Ui.Red : Slots[i] == 2 ? Ui.Amber : Ui.Line;
                using (var brush = new SolidBrush(color)) g.FillRectangle(brush, i * w + 1, 0, Math.Max(1, w - 2), Height);
            }
        }
    }

    /// Ranked horizontal bars: label, bar, count.
    class BarList : Control
    {
        public List<KeyValuePair<string, long>> Items = new List<KeyValuePair<string, long>>();
        public string Empty = "No data yet.";

        public BarList() { DoubleBuffered = true; }

        protected override void OnPaint(PaintEventArgs e)
        {
            var g = e.Graphics;
            g.Clear(BackColor);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            if (Items.Count == 0)
            {
                TextRenderer.DrawText(g, Empty, Ui.Small, new Point(0, 4), Ui.Muted);
                return;
            }
            long max = Math.Max(1, Items.Max(i => i.Value));
            int row = 24, labelWidth = 170, countWidth = 50;
            int barArea = Width - labelWidth - countWidth;
            for (int i = 0; i < Items.Count && (i + 1) * row <= Height; i++)
            {
                int y = i * row;
                TextRenderer.DrawText(g, Items[i].Key, Ui.Body, new Rectangle(0, y, labelWidth - 8, row), Ui.Text, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis);
                int bar = (int)(barArea * Items[i].Value / (double)max);
                using (var brush = new SolidBrush(Ui.Violet)) g.FillRectangle(brush, labelWidth, y + 6, Math.Max(3, bar), row - 12);
                TextRenderer.DrawText(g, Items[i].Value.ToString(), Ui.Body, new Rectangle(Width - countWidth, y, countWidth, row), Ui.Muted, TextFormatFlags.Right | TextFormatFlags.VerticalCenter);
            }
        }
    }

    /// Admin palette and fonts: near-black with violet accents.
    static class Ui
    {
        public static readonly Color Back = Color.FromArgb(12, 11, 16);
        public static readonly Color Panel = Color.FromArgb(22, 20, 29);
        public static readonly Color Line = Color.FromArgb(40, 37, 52);
        public static readonly Color Text = Color.FromArgb(236, 234, 242);
        public static readonly Color Muted = Color.FromArgb(140, 136, 156);
        public static readonly Color Violet = Color.FromArgb(139, 92, 246);
        public static readonly Color VioletDark = Color.FromArgb(46, 33, 84);
        public static readonly Color Green = Color.FromArgb(52, 211, 153);
        public static readonly Color Amber = Color.FromArgb(251, 191, 36);
        public static readonly Color Red = Color.FromArgb(248, 113, 113);
        public static readonly Font Body = new Font("Segoe UI", 9.5f);
        public static readonly Font Small = new Font("Segoe UI", 8.25f);
        public static readonly Font Bold = new Font("Segoe UI Semibold", 10f);
        public static readonly Font Big = new Font("Segoe UI Semibold", 18f);
        public static readonly Font Title = new Font("Segoe UI Semibold", 16f);
        public static readonly Font Mono = new Font("Consolas", 8.75f);
    }

    // ------------------------------------------------------------- main form

    partial class MainForm : Form
    {
        const int ContentWidth = 740;
        const int HotkeyId = 1;

        readonly SiteInfo site;
        readonly ControlApi api;
        readonly AppSettings settings;
        readonly bool startInTray;
        readonly NotifyIcon tray;
        readonly Dictionary<string, Panel> pages = new Dictionary<string, Panel>();
        readonly Dictionary<string, Button> tabButtons = new Dictionary<string, Button>();
        readonly Dictionary<string, Label> dots = new Dictionary<string, Label>();
        readonly Dictionary<string, Label> values = new Dictionary<string, Label>();
        readonly Dictionary<string, Label> tiles = new Dictionary<string, Label>();
        readonly Dictionary<int, Icon> iconCache = new Dictionary<int, Icon>();
        readonly List<Button> actionButtons = new List<Button>();
        readonly System.Windows.Forms.Timer statusTimer, dataTimer, minuteTimer;

        Label headline, nowShowing, uptimeText, diskText, recapText, liveSpotify, liveGame, livePresence, customStatusNow, apiNotice;
        TextBox log, customStatusBox, maintenanceMessage, gameTitleBox, webhookBox, logView;
        CheckBox keepRunning, startWithWindows, appAtLogin, hotkeyCheck, pauseGames, hideSpotify, maintenance, pauseQueue,
            notifyGuestbook, notifyTraffic, notifyRecap, nightlyBackup, includeUploads, errorsOnly;
        ComboBox statusDuration, gamePicker, recapHour, logSource;
        NumericUpDown trafficThreshold;
        ListBox backupList;
        UptimeChart uptimeChart;
        BarList countryChart;

        volatile bool busy;           // a start/stop/rebuild/restore is running
        volatile bool userStopped;    // stopped on purpose: don't auto-restart or alert
        volatile bool backingUp;
        bool checking, fetching, reallyExit, settingUp;
        CheckBox partiesOn;
        ListBox partyList;
        Label partyNote;
        DateTime lastPublicCheck = DateTime.MinValue;
        int publicStatus = -1;
        bool? lastWebUp;
        bool webUp;
        int downChecks;
        DateTime? troubleSince;
        bool alertSent;
        string troubleReason;
        Dictionary<string, object> snapshot;
        string pendingBalloonTab;
        DateTime lastTrafficToast = DateTime.MinValue, lastDiskWarning = DateTime.MinValue;
        Color accent = Ui.Green;
        int minuteTicks;

        string ExePath { get { return Application.ExecutablePath; } }
        string BackupDir { get { return Path.Combine(site.LogDir, "backups"); } }
        string UptimeFile { get { return Path.Combine(site.LogDir, "uptime.csv"); } }
        string EventsFile { get { return Path.Combine(site.LogDir, "events.csv"); } }

        readonly bool remote;         // connected to another PC's hub

        public MainForm(SiteInfo site, RemoteConfig remoteConfig, bool startInTray)
        {
            this.site = site;
            this.startInTray = startInTray;
            remote = remoteConfig != null;
            api = new ControlApi(site, remoteConfig);
            settings = new AppSettings(Path.Combine(site.LogDir, remote ? "control-remote.ini" : "control.ini"));
            if (!remote)
            {
                keys = new KeyStore(Path.Combine(site.LogDir, "access-keys.json"));
                activity = new ActivityLog(Path.Combine(site.LogDir, "activity.log"));
            }

            Text = remote ? "Personal Control (remote)" : "Personal Control";
            BackColor = Ui.Back;
            ForeColor = Ui.Text;
            Font = Ui.Body;
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(950, 740);
            try { Icon = Icon.ExtractAssociatedIcon(ExePath); } catch { }

            // Header
            Controls.Add(new Label { Text = "Personal Control", Font = Ui.Title, ForeColor = Ui.Text, AutoSize = true, Location = new Point(20, 14) });
            headline = new Label { Text = "Checking…", ForeColor = Ui.Muted, AutoSize = true, Location = new Point(22, 48) };
            Controls.Add(headline);
            nowShowing = new Label { Text = "", ForeColor = Ui.Muted, Font = Ui.Small, AutoSize = false, AutoEllipsis = true, Size = new Size(910, 18), Location = new Point(22, 72) };
            Controls.Add(nowShowing);

            // Sidebar
            string[] tabs = { "Status", "Visitors", "Profile", "Links", "Photos", "Posts", "Guestbook", "Movies", "Suggestions", "Live", "Customize", "Backups", "Logs", "Access", "Settings" };
            int ty = 100;
            foreach (var name in tabs)
            {
                var tabName = name;
                var button = new Button
                {
                    Text = name, Location = new Point(14, ty), Size = new Size(146, 34), FlatStyle = FlatStyle.Flat,
                    BackColor = Ui.Panel, ForeColor = Ui.Muted, Cursor = Cursors.Hand, TabStop = false,
                    TextAlign = ContentAlignment.MiddleLeft, Padding = new Padding(8, 0, 0, 0),
                };
                button.FlatAppearance.BorderColor = Ui.Line;
                button.Click += delegate { SelectTab(tabName); };
                Controls.Add(button);
                tabButtons[name] = button;
                ty += 39;

                var page = new Panel { Location = new Point(170, 100), Size = new Size(780, 630), BackColor = Ui.Back, Visible = false };
                Controls.Add(page);
                pages[name] = page;
            }
            if (ty > 730) ClientSize = new Size(950, ty + 10);

            BuildStatusPage(pages["Status"]);
            BuildVisitorsPage(pages["Visitors"]);
            BuildProfilePage(pages["Profile"]);
            BuildLinksPage(pages["Links"]);
            BuildPhotosPage(pages["Photos"]);
            BuildPostsPage(pages["Posts"]);
            BuildGuestbookPage(pages["Guestbook"]);
            BuildMoviesPage(pages["Movies"]);
            BuildSuggestionsPage(pages["Suggestions"]);
            BuildLivePage(pages["Live"]);
            BuildCustomizePage(pages["Customize"]);
            BuildBackupsPage(pages["Backups"]);
            BuildLogsPage(pages["Logs"]);
            BuildAccessPage(pages["Access"]);
            BuildSettingsPage(pages["Settings"]);
            SelectTab("Status");

            // Tray icon
            var menu = new ContextMenuStrip();
            menu.Items.Add("Open Personal Control", null, delegate { ShowWindow(); });
            menu.Items.Add("Open site", null, delegate { OpenSite(""); });
            menu.Items.Add("Guestbook inbox", null, delegate { ShowWindow(); SelectTab("Guestbook"); });
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Start site", null, delegate { Pc("start", null, null); });
            menu.Items.Add("Stop site", null, delegate { Pc("stop", null, null); });
            menu.Items.Add("Restart site", null, delegate { Pc("restart", null, null); });
            menu.Items.Add("Back up now", null, delegate { Pc("backup.now", null, null); });
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Exit (site keeps running)", null, delegate { reallyExit = true; Close(); });
            tray = new NotifyIcon { Icon = TrayIcon(Ui.Amber), Text = "Personal Control", Visible = true, ContextMenuStrip = menu };
            tray.DoubleClick += delegate { ShowWindow(); };
            tray.BalloonTipClicked += delegate
            {
                ShowWindow();
                if (pendingBalloonTab != null) SelectTab(pendingBalloonTab);
            };

            LoadSettings();
            if (!remote) TrimHistory();

            statusTimer = new System.Windows.Forms.Timer { Interval = 5000 };
            statusTimer.Tick += delegate { CheckStatus(); };
            statusTimer.Start();
            dataTimer = new System.Windows.Forms.Timer { Interval = 15000 };
            dataTimer.Tick += delegate { RefreshData(); };
            dataTimer.Start();
            minuteTimer = new System.Windows.Forms.Timer { Interval = 60000 };
            minuteTimer.Tick += delegate { EveryMinute(); };
            minuteTimer.Start();

            if (remote) Log("Connected to " + remoteConfig.HubUrl + ".");
            else
            {
                Log("Site folder: " + site.Repo);
                StartHub();
            }
            CheckStatus();
            if (!remote)
            {
                UpdateUptimeView();
                CheckDisks(false);
            }
            RefreshBackupList();
        }

        // ============================================================ layout

        Label AddLabel(Control parent, string text, int x, int y, Color color, Font font)
        {
            var label = new Label { Text = text, ForeColor = color, Font = font ?? Ui.Body, AutoSize = true, Location = new Point(x, y), BackColor = Color.Transparent, UseMnemonic = false };
            parent.Controls.Add(label);
            return label;
        }

        Button AddButton(Control parent, string text, int x, int y, int w, EventHandler onClick, bool primary)
        {
            var button = new Button
            {
                Text = text, Location = new Point(x, y), Size = new Size(w, 32), FlatStyle = FlatStyle.Flat,
                BackColor = primary ? Ui.VioletDark : Ui.Panel, ForeColor = Ui.Text, Cursor = Cursors.Hand,
            };
            button.FlatAppearance.BorderColor = primary ? Ui.Violet : Ui.Line;
            button.Click += onClick;
            parent.Controls.Add(button);
            return button;
        }

        Button AddSmallButton(Control parent, string text, int x, int y, int w, EventHandler onClick)
        {
            var button = new Button
            {
                Text = text, Location = new Point(x, y), Size = new Size(w, 26), FlatStyle = FlatStyle.Flat,
                BackColor = Ui.Back, ForeColor = Ui.Muted, Cursor = Cursors.Hand, Font = Ui.Small,
            };
            button.FlatAppearance.BorderColor = Ui.Line;
            button.Click += onClick;
            parent.Controls.Add(button);
            return button;
        }

        CheckBox AddCheck(Control parent, string text, int x, int y, EventHandler onChange)
        {
            var check = new CheckBox { Text = text, ForeColor = Ui.Text, AutoSize = true, Location = new Point(x, y), FlatStyle = FlatStyle.Standard, BackColor = Color.Transparent };
            check.CheckedChanged += delegate (object s, EventArgs e) { if (!settingUp) onChange(s, e); };
            parent.Controls.Add(check);
            return check;
        }

        TextBox AddText(Control parent, int x, int y, int w, string placeholder)
        {
            var box = new TextBox
            {
                Location = new Point(x, y), Size = new Size(w, 26), BackColor = Ui.Back, ForeColor = Ui.Text,
                BorderStyle = BorderStyle.FixedSingle,
            };
            parent.Controls.Add(box);
            if (placeholder != null) new ToolTip().SetToolTip(box, placeholder);
            return box;
        }

        ComboBox AddCombo(Control parent, int x, int y, int w, string[] items)
        {
            var combo = new ComboBox
            {
                Location = new Point(x, y), Size = new Size(w, 26), DropDownStyle = ComboBoxStyle.DropDownList,
                FlatStyle = FlatStyle.Flat, BackColor = Ui.Back, ForeColor = Ui.Text,
            };
            combo.Items.AddRange(items);
            parent.Controls.Add(combo);
            return combo;
        }

        Panel AddCard(Control parent, int x, int y, int w, int h, string title)
        {
            var panel = new Panel { Location = new Point(x, y), Size = new Size(w, h), BackColor = Ui.Panel };
            panel.Paint += delegate (object s, PaintEventArgs e)
            {
                using (var pen = new Pen(Ui.Line)) e.Graphics.DrawRectangle(pen, 0, 0, panel.Width - 1, panel.Height - 1);
            };
            if (title != null) AddLabel(panel, title, 12, 10, Ui.Muted, Ui.Small);
            parent.Controls.Add(panel);
            return panel;
        }

        void SelectTab(string name)
        {
            foreach (var pair in pages) pair.Value.Visible = pair.Key == name;
            foreach (var pair in tabButtons)
            {
                bool on = pair.Key == name;
                pair.Value.BackColor = on ? Ui.VioletDark : Ui.Panel;
                pair.Value.ForeColor = on ? Ui.Text : Ui.Muted;
                pair.Value.FlatAppearance.BorderColor = on ? Ui.Violet : Ui.Line;
            }
            if (name == "Logs") LoadLog();
            if (name == "Live" && gamePicker.Items.Count == 0) LoadRunningApps();
            if (name == "Backups") RefreshBackupList();
            if (name == "Customize" && !designLoaded) LoadDesign();
            OnTabSelected(name);
        }

        // ------------------------------------------------------------ Status

        void BuildStatusPage(Panel page)
        {
            var status = AddCard(page, 20, 0, ContentWidth, 164, null);
            AddStatusRow(status, 0, "web", "Website", remote ? "Next.js on the site's PC" : "Next.js on 127.0.0.1:" + site.WebPort);
            AddStatusRow(status, 1, "db", "Database", "PostgreSQL on port " + site.DbPort);
            AddStatusRow(status, 2, "tunnel", "Tunnel", "Cloudflare Tunnel service");
            AddStatusRow(status, 3, "public", "Public", remote ? "The site's public address" : site.PublicUrl ?? "APP_URL is not set in .env");

            int x = 20;
            actionButtons.Add(AddButton(page, "Start", x, 176, 100, delegate { Pc("start", null, null); }, false)); x += 106;
            actionButtons.Add(AddButton(page, "Stop", x, 176, 100, delegate { Pc("stop", null, null); }, false)); x += 106;
            actionButtons.Add(AddButton(page, "Restart", x, 176, 100, delegate { Pc("restart", null, null); }, false)); x += 106;
            actionButtons.Add(AddButton(page, "Rebuild + restart", x, 176, 200, Rebuild, true)); x += 206;
            actionButtons.Add(AddButton(page, "Update from git", x, 176, 216, UpdateFromGit, true));

            x = 20;
            AddSmallButton(page, "Open site", x, 218, 116, delegate { OpenSite(""); }); x += 125;
            AddSmallButton(page, "Restart tunnel", x, 218, 116, delegate { RestartTunnel(); }); x += 125;
            AddSmallButton(page, "Check DNS", x, 218, 116, delegate { CheckDns(); }); x += 125;
            AddSmallButton(page, "Check disks", x, 218, 116, delegate { CheckDisksAnywhere(); }); x += 125;
            if (!remote)
            {
                AddSmallButton(page, "Videos folder", x, 218, 116, delegate { Open(site.VideoDir); }); x += 125;
                AddSmallButton(page, "Site folder", x, 218, 116, delegate { Open(site.Repo); });
            }

            var uptime = AddCard(page, 20, 256, ContentWidth, 112, "Uptime, last 24 hours (each bar is 15 minutes)");
            uptimeChart = new UptimeChart { Location = new Point(12, 32), Size = new Size(ContentWidth - 24, 26), BackColor = Ui.Panel };
            uptime.Controls.Add(uptimeChart);
            uptimeText = AddLabel(uptime, "", 12, 66, Ui.Text, Ui.Small);
            diskText = AddLabel(uptime, "", 12, 86, Ui.Muted, Ui.Small);

            AddLabel(page, "Activity", 20, 378, Ui.Muted, Ui.Small);
            log = new TextBox
            {
                Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Vertical, WordWrap = true,
                BackColor = Ui.Panel, ForeColor = Color.FromArgb(200, 196, 214), BorderStyle = BorderStyle.FixedSingle,
                Font = Ui.Mono, Location = new Point(20, 398), Size = new Size(ContentWidth, 214),
            };
            page.Controls.Add(log);
        }

        void AddStatusRow(Panel panel, int index, string key, string name, string detail)
        {
            int y = 14 + index * 37;
            var dot = new Label { Text = "●", ForeColor = Ui.Muted, AutoSize = true, Font = new Font("Segoe UI", 12f), Location = new Point(12, y - 4) };
            var label = new Label { Text = name, ForeColor = Ui.Text, Font = Ui.Bold, AutoSize = true, Location = new Point(36, y) };
            var sub = new Label { Text = detail, ForeColor = Ui.Muted, AutoSize = true, Font = Ui.Small, Location = new Point(132, y + 2) };
            var value = new Label { Text = "…", ForeColor = Ui.Muted, AutoSize = false, TextAlign = ContentAlignment.MiddleRight, Size = new Size(230, 20), Location = new Point(ContentWidth - 246, y) };
            panel.Controls.Add(dot);
            panel.Controls.Add(label);
            panel.Controls.Add(sub);
            panel.Controls.Add(value);
            dots[key] = dot;
            values[key] = value;
        }

        // ---------------------------------------------------------- Visitors

        void BuildVisitorsPage(Panel page)
        {
            string[,] names =
            {
                { "visitorsToday", "Visitors today" }, { "visitorsWeek", "Visitors this week" },
                { "visitorsLast15Min", "Last 15 minutes" }, { "totalViews", "Page views, all time" },
                { "likesToday", "Likes today" }, { "likesTotal", "Likes, all time" },
                { "guestbookToday", "Guestbook today" }, { "guestbookTotal", "Guestbook, all time" },
            };
            for (int i = 0; i < names.GetLength(0); i++)
            {
                var card = AddCard(page, 20 + (i % 4) * 187, (i / 4) * 82, 180, 74, names[i, 1]);
                tiles[names[i, 0]] = AddLabel(card, "–", 10, 28, Ui.Text, Ui.Big);
            }

            var countries = AddCard(page, 20, 172, ContentWidth, 156, "Visitors by country, last 7 days (from Cloudflare)");
            countryChart = new BarList { Location = new Point(12, 34), Size = new Size(ContentWidth - 24, 116), BackColor = Ui.Panel, Empty = "No countries recorded yet. Cloudflare adds the visitor's country to each request through the tunnel." };
            countries.Controls.Add(countryChart);

            var watching = AddCard(page, 20, 336, ContentWidth, 170, "Who's watching Movies & more (last 7 days, live first)");
            watchList = AddList(watching, 12, 30, ContentWidth - 24, 130, "Video:200", "Where:120", "Device:110", "Stopped at:90", "IP:110", "Last seen:100");

            var recap = AddCard(page, 20, 514, ContentWidth, 100, "Today so far");
            recapText = AddLabel(recap, "Waiting for the site…", 12, 32, Ui.Text, Ui.Body);
            recapText.MaximumSize = new Size(ContentWidth - 180, 0);
            AddButton(recap, "Show as notification", ContentWidth - 172, 30, 160, delegate { ShowRecap(true); }, false);
        }

        // -------------------------------------------------------------- Live

        void BuildLivePage(Panel page)
        {
            var now = AddCard(page, 20, 0, ContentWidth, 104, "What visitors see right now");
            liveSpotify = AddLabel(now, "Spotify: …", 12, 30, Ui.Text, Ui.Body);
            liveGame = AddLabel(now, "Game: …", 12, 54, Ui.Text, Ui.Body);
            livePresence = AddLabel(now, "Status: …", 12, 78, Ui.Text, Ui.Body);

            var overrides = AddCard(page, 20, 114, ContentWidth, 160, "Quick switches");
            pauseGames = AddCheck(overrides, "Pause game detection (nothing live, no sessions recorded)", 12, 30, delegate { UpdateSiteSettings("pauseGames", pauseGames.Checked); });
            hideSpotify = AddCheck(overrides, "Pause live Spotify (the card keeps showing the last song)", 12, 56, delegate { UpdateSiteSettings("hideSpotify", hideSpotify.Checked); });
            AddLabel(overrides, "Custom status", 12, 92, Ui.Muted, Ui.Small);
            customStatusBox = AddText(overrides, 12, 112, 260, "Shown in the hero instead of online/last seen");
            customStatusBox.MaxLength = 48;
            statusDuration = AddCombo(overrides, 282, 112, 150, new[] { "for 30 minutes", "for 1 hour", "for 2 hours", "for 4 hours", "for 8 hours", "until I clear it" });
            statusDuration.SelectedIndex = 1;
            AddSmallButton(overrides, "Set", 442, 111, 70, delegate { SetCustomStatus(); });
            AddSmallButton(overrides, "Clear", 518, 111, 70, delegate
            {
                PostSettings(new Dictionary<string, object> { { "customStatus", null }, { "customStatusUntil", null } }, "Custom status cleared.");
            });
            customStatusNow = AddLabel(overrides, "", 12, 140, Ui.Muted, Ui.Small);

            var maint = AddCard(page, 20, 284, ContentWidth, 116, "Maintenance mode");
            maintenance = AddCheck(maint, "Show a maintenance notice instead of the public pages (this app keeps working)", 12, 30, delegate
            {
                PostSettings(new Dictionary<string, object> { { "maintenance", maintenance.Checked }, { "maintenanceMessage", maintenanceMessage.Text.Trim() } },
                    maintenance.Checked ? "Maintenance mode on: visitors see the notice." : "Maintenance mode off: the site is public again.");
            });
            maintenanceMessage = AddText(maint, 12, 66, 560, "Message for visitors (optional)");
            maintenanceMessage.MaxLength = 200;
            AddSmallButton(maint, "Save message", 582, 65, 140, delegate
            {
                PostSettings(new Dictionary<string, object> { { "maintenanceMessage", maintenanceMessage.Text.Trim() } }, "Maintenance message saved.");
            });

            var games = AddCard(page, 20, 410, ContentWidth, 132, "Add a game to detection");
            AddLabel(games, "Running app", 12, 32, Ui.Muted, Ui.Small);
            gamePicker = AddCombo(games, 12, 50, 430, new string[0]);
            gamePicker.SelectedIndexChanged += delegate
            {
                var picked = gamePicker.SelectedItem as AppChoice;
                if (picked != null) gameTitleBox.Text = picked.Title;
            };
            AddSmallButton(games, "Refresh list", 452, 49, 110, delegate { LoadRunningApps(); });
            AddLabel(games, "Title on the site", 12, 82, Ui.Muted, Ui.Small);
            gameTitleBox = AddText(games, 12, 100, 430, null);
            gameTitleBox.MaxLength = 80;
            AddButton(games, "Add to game list", 452, 96, 160, delegate { AddGame(); }, true);

            // Watch parties: rooms live in the site's memory; this lists and ends them.
            page.AutoScroll = true;
            var parties = AddCard(page, 20, 552, ContentWidth, 196, "Watch parties");
            partiesOn = AddCheck(parties, "Allow watch parties (the Watch together button on movies)", 12, 30, delegate
            {
                PostSettings(new Dictionary<string, object> { { "partiesOff", !partiesOn.Checked } },
                    partiesOn.Checked ? "Watch parties are on." : "Watch parties are off; running parties were ended.");
            });
            partyList = new ListBox { Location = new Point(12, 58), Size = new Size(ContentWidth - 24, 92), BackColor = Ui.Back, ForeColor = Ui.Text, BorderStyle = BorderStyle.FixedSingle, IntegralHeight = false };
            parties.Controls.Add(partyList);
            AddSmallButton(parties, "End selected party", 12, 158, 150, delegate { CloseParty(false); });
            AddSmallButton(parties, "End all parties", 170, 158, 130, delegate { CloseParty(true); });
            partyNote = AddLabel(parties, "No parties right now.", 312, 162, Ui.Muted, Ui.Small);

            apiNotice = AddLabel(page, "", 20, 758, Ui.Amber, Ui.Small);
            page.Controls.Add(new Panel { Location = new Point(20, 780), Size = new Size(1, 10) });
        }

        class PartyChoice
        {
            public string Code, Text;
            public override string ToString() { return Text; }
        }

        void ShowParties(object[] parties)
        {
            var selected = partyList.SelectedItem as PartyChoice;
            partyList.BeginUpdate();
            partyList.Items.Clear();
            foreach (var item in parties.OfType<Dictionary<string, object>>())
            {
                var members = Json.Arr(item, "members").Select(m => Convert.ToString(m)).ToList();
                long position = Json.Num(item, "position");
                var started = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMilliseconds(Json.Num(item, "createdAt")).ToLocalTime();
                var text = (Json.Str(item, "title") ?? "?") + "  ·  " + members.Count + " watching (" + string.Join(", ", members) + ")"
                    + "  ·  " + (Json.Bool(item, "playing") ? "playing " : "paused ") + Clock(position)
                    + "  ·  host " + (Json.Str(item, "host") ?? "none") + "  ·  since " + started.ToString("h:mm tt");
                var choice = new PartyChoice { Code = Json.Str(item, "code"), Text = text };
                partyList.Items.Add(choice);
                if (selected != null && selected.Code == choice.Code) partyList.SelectedItem = choice;
            }
            partyList.EndUpdate();
            partyNote.Text = parties.Length == 0 ? "No parties right now." : parties.Length == 1 ? "1 party running." : parties.Length + " parties running.";
        }

        void CloseParty(bool all)
        {
            var picked = partyList.SelectedItem as PartyChoice;
            if (!all && picked == null) { MessageBox.Show("Pick a party in the list first.", "Watch parties"); return; }
            if (all && partyList.Items.Count == 0) return;
            if (MessageBox.Show(all ? "End every watch party? Everyone in them will be sent out." : "End this party? Everyone in it will be sent out.", "Watch parties", MessageBoxButtons.YesNo) != DialogResult.Yes) return;
            var payload = new Dictionary<string, object> { { "action", "party.close" } };
            if (!all) payload["code"] = picked.Code;
            RunApi(all ? "Ending all watch parties" : "Ending the party", payload, delegate (Dictionary<string, object> result)
            {
                ShowParties(Json.Arr(result, "parties"));
                Log(all ? "Ended all watch parties." : "Ended the party.");
            });
        }

        class AppChoice
        {
            public string Exe, Title;
            public override string ToString() { return Exe + "  —  " + Title; }
        }

        /// Apps with a window on the site's PC (where games are detected).
        void LoadRunningApps()
        {
            Action<IEnumerable<Dictionary<string, object>>> fill = delegate (IEnumerable<Dictionary<string, object>> apps)
            {
                gamePicker.Items.Clear();
                foreach (var app in apps) gamePicker.Items.Add(new AppChoice { Exe = Json.Str(app, "exe"), Title = Json.Str(app, "title") });
            };
            if (remote) Pc("apps", null, delegate (Dictionary<string, object> result) { fill(Json.Arr(result, "apps").OfType<Dictionary<string, object>>()); });
            else fill(RunningApps());
        }

        void AddGame()
        {
            var picked = gamePicker.SelectedItem as AppChoice;
            if (picked == null) { MessageBox.Show("Pick the game from the list of running apps first (start the game if it isn't there).", "Add a game"); return; }
            var title = gameTitleBox.Text.Replace("|", "/").Trim();
            var exe = picked.Exe;
            RunApi("Adding " + exe, new Dictionary<string, object> { { "action", "games.add" }, { "process", exe }, { "title", title } }, delegate (Dictionary<string, object> result)
            {
                Log(Json.Bool(result, "alreadyListed") ? exe + " is already on the game list." : "Added " + exe + " to the game list as \"" + title + "\".");
            });
        }

        void SetCustomStatus()
        {
            var text = customStatusBox.Text.Trim();
            if (text.Length == 0) { MessageBox.Show("Type a status first, like \"brb\" or \"studying\".", "Custom status"); return; }
            int[] minutes = { 30, 60, 120, 240, 480, 0 };
            int pick = minutes[Math.Max(0, statusDuration.SelectedIndex)];
            object until = null;
            if (pick > 0) until = (long)(DateTime.UtcNow.AddMinutes(pick) - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
            PostSettings(new Dictionary<string, object> { { "customStatus", text }, { "customStatusUntil", until } },
                "Status set to \"" + text + "\" " + statusDuration.Text + ".");
        }

        void UpdateSiteSettings(string key, bool value)
        {
            PostSettings(new Dictionary<string, object> { { key, value } }, null);
        }

        void PostSettings(Dictionary<string, object> patch, string done)
        {
            PostInBackground(new Dictionary<string, object> { { "action", "settings.update" }, { "patch", patch } }, done);
        }

        // ----------------------------------------------------------- Backups

        void BuildBackupsPage(Panel page)
        {
            var card = AddCard(page, 20, 0, ContentWidth, 150, "Backups");
            AddLabel(card, "A backup is one .zip: every table in the database (profile, links, guestbook, games, likes, visits,\nvideo entries) plus your uploaded photos and music. Video files are not included; they're too large.", 12, 30, Ui.Text, Ui.Small);
            actionButtons.Add(AddButton(card, "Back up now", 12, 70, 150, delegate { BackupNow(); }, true));
            actionButtons.Add(AddButton(card, "Restore from backup…", 170, 70, 190, delegate { Restore(); }, false));
            AddSmallButton(card, "Open backups folder", 370, 73, 150, delegate { Directory.CreateDirectory(BackupDir); Open(BackupDir); });
            nightlyBackup = AddCheck(card, "Back up every night at 3 AM and keep the last 7", 12, 116, delegate { settings.Set("nightlyBackup", nightlyBackup.Checked); });
            includeUploads = AddCheck(card, "Include uploaded photos and music", 380, 116, delegate { settings.Set("backupUploads", includeUploads.Checked); });

            AddLabel(page, "Saved backups (newest first)", 20, 162, Ui.Muted, Ui.Small);
            backupList = new ListBox
            {
                Location = new Point(20, 182), Size = new Size(ContentWidth, 420), BackColor = Ui.Panel, ForeColor = Ui.Text,
                BorderStyle = BorderStyle.FixedSingle, Font = Ui.Mono,
            };
            page.Controls.Add(backupList);
        }

        FileInfo[] BackupFiles()
        {
            if (!Directory.Exists(BackupDir)) return new FileInfo[0];
            return new DirectoryInfo(BackupDir).GetFiles("personal-backup-*.zip").OrderByDescending(f => f.LastWriteTime).ToArray();
        }

        static string BackupLine(string when, long size, string name)
        {
            return when + "   " + (size / 1024.0 / 1024.0).ToString("0.0") + " MB   " + name;
        }

        void RefreshBackupList()
        {
            if (InvokeRequired) { BeginInvoke(new Action(RefreshBackupList)); return; }
            if (remote)
            {
                Pc("backup.list", null, delegate (Dictionary<string, object> result)
                {
                    backupList.Items.Clear();
                    foreach (var item in Json.Arr(result, "backups").OfType<Dictionary<string, object>>())
                        backupList.Items.Add(BackupLine(Json.Str(item, "when"), Json.Num(item, "size"), Json.Str(item, "name")));
                    if (backupList.Items.Count == 0) backupList.Items.Add("No backups yet.");
                });
                return;
            }
            backupList.Items.Clear();
            var files = BackupFiles();
            if (files.Length == 0) backupList.Items.Add("No backups yet.");
            foreach (var file in files)
                backupList.Items.Add(BackupLine(file.LastWriteTime.ToString("yyyy-MM-dd HH:mm"), file.Length, file.Name));
        }

        void BackupNow()
        {
            if (remote) { Pc("backup.now", null, delegate { RefreshBackupList(); }); return; }
            if (backingUp) { Log("A backup is already running."); return; }
            ThreadPool.QueueUserWorkItem(delegate
            {
                var file = MakeBackup();
                if (file != null) Toast("Backup saved", Path.GetFileName(file), ToolTipIcon.Info, "Backups");
            });
        }

        /// Writes a backup zip and returns its path, or null on failure.
        string MakeBackup()
        {
            if (backingUp) return null;
            backingUp = true;
            try
            {
                Log("Backing up…");
                var json = api.Request("POST", Json.Write(new Dictionary<string, object> { { "action", "backup.export" } }), 180000);
                if (json == null || !json.Contains("\"personal-backup-1\""))
                {
                    Log("Backup failed: " + (api.LastError ?? "the site sent something unexpected") + ". Is the site running?");
                    return null;
                }

                Directory.CreateDirectory(BackupDir);
                var file = Path.Combine(BackupDir, "personal-backup-" + DateTime.Now.ToString("yyyy-MM-dd_HHmmss") + ".zip");
                int files = 0;
                using (var zip = ZipFile.Open(file, ZipArchiveMode.Create))
                {
                    var entry = zip.CreateEntry("database.json", CompressionLevel.Optimal);
                    using (var writer = new StreamWriter(entry.Open(), new UTF8Encoding(false))) writer.Write(json);

                    if (settings.Flag("backupUploads", true) && Directory.Exists(site.UploadDir))
                    {
                        var root = Path.GetFullPath(site.UploadDir).TrimEnd('\\') + "\\";
                        var videos = Path.GetFullPath(site.VideoDir).TrimEnd('\\') + "\\";
                        foreach (var path in Directory.EnumerateFiles(root, "*", SearchOption.AllDirectories))
                        {
                            if (path.StartsWith(videos, StringComparison.OrdinalIgnoreCase)) continue;
                            if (path.EndsWith(".part", StringComparison.OrdinalIgnoreCase)) continue;
                            try { zip.CreateEntryFromFile(path, "uploads/" + path.Substring(root.Length).Replace('\\', '/'), CompressionLevel.Fastest); files++; }
                            catch (IOException) { }
                        }
                    }
                }

                // Keep the 7 newest.
                foreach (var old in new DirectoryInfo(BackupDir).GetFiles("personal-backup-*.zip").OrderByDescending(f => f.LastWriteTime).Skip(7))
                {
                    try { old.Delete(); } catch { }
                }

                Log("Backup saved: " + file + " (" + files + " uploaded files).");
                RefreshBackupList();
                return file;
            }
            catch (Exception error)
            {
                Log("Backup failed: " + error.Message);
                return null;
            }
            finally { backingUp = false; }
        }

        void Restore()
        {
            if (remote)
            {
                var line = backupList.SelectedItem as string;
                var match = line == null ? null : Regex.Match(line, @"(personal-backup-[\w-]+\.zip)$");
                if (match == null || !match.Success) { MessageBox.Show(this, "Select one of the saved backups in the list first.", "Restore"); return; }
                var name = match.Groups[1].Value;
                if (!Confirm("Restore " + name + " on the site's PC?\n\nThis REPLACES everything in the database (profile, links, guestbook, games, likes, visits, video entries) with the backup and restores its uploaded files. A backup of the current data is saved first.", "Restore from backup")) return;
                Pc("backup.restore", new Dictionary<string, object> { { "name", name } }, null);
                return;
            }
            string file;
            using (var dialog = new OpenFileDialog { Filter = "Personal backups (*.zip)|*.zip", InitialDirectory = Directory.Exists(BackupDir) ? BackupDir : site.LogDir, Title = "Restore from backup" })
            {
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                file = dialog.FileName;
            }
            var answer = MessageBox.Show(
                "Restore " + Path.GetFileName(file) + "?\n\nThis REPLACES everything in the database (profile, links, guestbook, games, likes, visits, video entries) with the backup, and restores its uploaded files.\n\nA backup of the current data is saved first.",
                "Restore from backup", MessageBoxButtons.OKCancel, MessageBoxIcon.Warning);
            if (answer != DialogResult.OK) return;
            RunInBackground("Restoring " + Path.GetFileName(file), delegate { RestoreFile(file); });
        }

        void RestoreFile(string file)
        {
            {
                string json;
                using (var zip = ZipFile.OpenRead(file))
                {
                    var entry = zip.GetEntry("database.json");
                    if (entry == null) { Log("That zip has no database.json; it isn't a Personal backup."); return; }
                    using (var reader = new StreamReader(entry.Open(), Encoding.UTF8)) json = reader.ReadToEnd();
                }

                Log("Saving the current data first…");
                if (MakeBackup() == null) { Log("Couldn't save the current data, so nothing was restored."); return; }

                var text = api.Request("POST", "{\"action\":\"backup.restore\",\"data\":" + json + "}", 300000);
                var result = text == null ? null : Json.Parse(text);
                if (result == null || !Json.Bool(result, "ok"))
                {
                    Log("Restore failed: " + (result != null ? Json.Str(result, "error") : api.LastError) + ". The database was not changed.");
                    return;
                }

                int restored = 0;
                var root = Path.GetFullPath(site.UploadDir).TrimEnd('\\') + "\\";
                using (var zip = ZipFile.OpenRead(file))
                {
                    foreach (var entry in zip.Entries)
                    {
                        if (!entry.FullName.StartsWith("uploads/") || entry.Name.Length == 0) continue;
                        var target = Path.GetFullPath(Path.Combine(root, entry.FullName.Substring(8).Replace('/', '\\')));
                        if (!target.StartsWith(root, StringComparison.OrdinalIgnoreCase)) continue; // never write outside uploads
                        Directory.CreateDirectory(Path.GetDirectoryName(target));
                        entry.ExtractToFile(target, true);
                        restored++;
                    }
                }
                Log("Restored the database and " + restored + " uploaded files.");
                admin = null;
            }
        }

        // -------------------------------------------------------------- Logs

        void BuildLogsPage(Panel page)
        {
            logSource = AddCombo(page, 20, 2, 260, new[] { "Errors (next.err.log)", "Server output (next.log)", "Startup (start-site.log)", "Database (pg.err.log)", "This app (events.csv)", "Auto-update (update-site.log)" });
            logSource.SelectedIndex = 0;
            logSource.SelectedIndexChanged += delegate { LoadLog(); };
            errorsOnly = AddCheck(page, "Only error lines", 292, 5, delegate { LoadLog(); });
            AddSmallButton(page, "Refresh", 430, 1, 80, delegate { LoadLog(); });
            AddButton(page, "Copy for Claude", 520, 0, 140, delegate { CopyForClaude(); }, true);
            AddSmallButton(page, "Folder", 668, 1, 92, delegate { Open(site.LogDir); });
            logView = new TextBox
            {
                Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Both, WordWrap = false,
                BackColor = Ui.Panel, ForeColor = Color.FromArgb(200, 196, 214), BorderStyle = BorderStyle.FixedSingle,
                Font = Ui.Mono, Location = new Point(20, 40), Size = new Size(ContentWidth, 576),
            };
            page.Controls.Add(logView);
        }

        static readonly Regex ErrorLine = new Regex(@"error|fail|exception|unhandled|⨯|EPERM|EADDRINUSE|ECONN|invariant|cannot|throw", RegexOptions.IgnoreCase);

        string LogFileName()
        {
            switch (logSource.SelectedIndex)
            {
                case 1: return "next.log";
                case 2: return "start-site.log";
                case 3: return "pg.err.log";
                case 4: return "events.csv";
                case 5: return "update-site.log";
                default: return "next.err.log";
            }
        }

        string ReadLog(string name, bool onlyErrors, int lines)
        {
            var text = site.Tail(name, onlyErrors ? 3000 : lines);
            if (!onlyErrors) return text;
            var matches = text.Split(new[] { Environment.NewLine }, StringSplitOptions.None).Where(l => ErrorLine.IsMatch(l)).ToArray();
            return string.Join(Environment.NewLine, matches.Skip(Math.Max(0, matches.Length - lines)));
        }

        void LoadLog()
        {
            var name = LogFileName();
            bool onlyErrors = errorsOnly.Checked;
            logView.Text = "Loading " + name + "…";
            ThreadPool.QueueUserWorkItem(delegate
            {
                var text = GetLog(name, onlyErrors, 500);
                BeginInvoke(new Action(delegate
                {
                    if (LogFileName() != name) return; // picked another log meanwhile
                    logView.Text = text.Trim().Length == 0 ? "(" + name + " is empty)" : text;
                    logView.SelectionStart = logView.TextLength;
                    logView.ScrollToCaret();
                }));
            });
        }

        void CopyForClaude()
        {
            var report = new StringBuilder();
            report.AppendLine("My self-hosted Personal site (Next.js 15 + Prisma, run with `next start` on 127.0.0.1:" + site.WebPort + " behind a Cloudflare Tunnel) has a problem. Here's what Personal Control shows:");
            report.AppendLine();
            report.AppendLine("Status: " + string.Join(", ", values.Select(v => v.Key + " = " + v.Value.Text).ToArray()));
            if (!remote) report.AppendLine("Recent events: " + RecentEventsSummary());
            report.AppendLine();
            report.AppendLine("Last error lines from next.err.log:");
            report.AppendLine("```");
            report.AppendLine(GetLog("next.err.log", false, 80).Trim());
            report.AppendLine("```");
            var startup = GetLog("start-site.log", false, 15).Trim();
            if (startup.Length > 0)
            {
                report.AppendLine("start-site.log:");
                report.AppendLine("```");
                report.AppendLine(startup);
                report.AppendLine("```");
            }
            report.AppendLine("What's wrong and how do I fix it?");
            Clipboard.SetText(report.ToString());
            Log("Copied an error report to the clipboard. Paste it into Claude.");
            MessageBox.Show("Copied. Paste it into Claude (Ctrl+V).\n\nCheck it first: logs can contain things you may not want to share.", "Copy for Claude");
        }

        // --------------------------------------------------------- Customize
        // Edits the public page's look, layout and custom panels (Profile.design,
        // lib/site-design.ts) plus the main profile fields, through /api/control.

        static readonly string[][] SiteSections = {
            new[] { "ticker", "Live ticker" }, new[] { "tasklist", "Open apps" }, new[] { "stats", "System gauges" },
            new[] { "about", "About me" }, new[] { "music", "Currently listening" }, new[] { "guestbook", "Guestbook" },
            new[] { "weather", "Weather" },
            new[] { "setup", "My setup" }, new[] { "playing", "Currently playing" }, new[] { "recent", "Recently played" },
            new[] { "latestVideo", "Latest upload" }, new[] { "photos", "Photo wall" }, new[] { "log", "Status log" },
        };
        static readonly string[][] SiteEffects = {
            new[] { "rain", "Code rain" }, new[] { "scanlines", "Scanlines" }, new[] { "sweep", "CRT sweep" },
            new[] { "boot", "Boot screen" }, new[] { "bannerDrift", "Banner drift" },
        };
        static readonly string[] TintIds = { "terminal", "mono", "original" };
        static readonly string[] ThemeIds = { "bunny", "hacker" };

        TextBox cName, cAccent, cAvatar, cBanner, cBio, cTagline, cAnnounce, cAnnounceUrl, cWeatherPlace;
        Label weatherNote;
        TextBox pTitle, pImage, pLink, pLinkLabel, pBody;
        ComboBox cBackground, cTint, cTheme;
        CheckBox cGlow;
        Label customizeNote;
        ListBox panelList;
        readonly Dictionary<string, CheckBox> sectionChecks = new Dictionary<string, CheckBox>();
        readonly Dictionary<string, CheckBox> effectChecks = new Dictionary<string, CheckBox>();
        readonly List<Dictionary<string, object>> customPanels = new List<Dictionary<string, object>>();
        int editingPanel = -1;
        bool designLoaded, bindingPanel;

        TextBox AddMultiline(Control parent, int x, int y, int w, int h)
        {
            var box = AddText(parent, x, y, w, null);
            box.Multiline = true; box.ScrollBars = ScrollBars.Vertical; box.Size = new Size(w, h); box.AcceptsReturn = true;
            return box;
        }

        void BuildCustomizePage(Panel page)
        {
            var scroll = new Panel { Location = new Point(0, 0), Size = new Size(780, 584), AutoScroll = true, BackColor = Ui.Back };
            page.Controls.Add(scroll);
            int w = ContentWidth - 20;

            // Profile
            var profile = AddCard(scroll, 20, 0, w, 236, "Profile (saved on its own)");
            AddLabel(profile, "Name", 12, 36, Ui.Muted, Ui.Small); cName = AddText(profile, 100, 32, 230, null);
            AddLabel(profile, "Accent colour", 360, 36, Ui.Muted, Ui.Small); cAccent = AddText(profile, 460, 32, 100, "#22c55e");
            AddSmallButton(profile, "Pick…", 570, 32, 70, delegate { PickAccent(); });
            AddLabel(profile, "Avatar URL", 12, 68, Ui.Muted, Ui.Small); cAvatar = AddText(profile, 100, 64, w - 116, "https://… or /uploads/…");
            AddLabel(profile, "Banner URL", 12, 100, Ui.Muted, Ui.Small); cBanner = AddText(profile, 100, 96, w - 116, "https://… or /uploads/…");
            AddLabel(profile, "Background", 12, 132, Ui.Muted, Ui.Small); cBackground = AddCombo(profile, 100, 128, 150, new string[0]);
            cGlow = AddCheck(profile, "Glow", 270, 130, delegate { });
            AddLabel(profile, "Bio", 12, 164, Ui.Muted, Ui.Small); cBio = AddMultiline(profile, 100, 160, w - 230, 62);
            AddButton(profile, "Save profile", w - 120, 190, 108, delegate { SaveProfile(); }, true);

            // Look
            var look = AddCard(scroll, 20, 248, w, 168, "Look");
            AddLabel(look, "Tagline", 12, 36, Ui.Muted, Ui.Small); cTagline = AddText(look, 100, 32, w - 116, "Typed under your name, e.g. \"gaming and music\"");
            AddLabel(look, "Top banner", 12, 68, Ui.Muted, Ui.Small); cAnnounce = AddText(look, 100, 64, 360, "A message across the top of the site");
            AddLabel(look, "Link", 474, 68, Ui.Muted, Ui.Small); cAnnounceUrl = AddText(look, 510, 64, w - 526, "Optional https:// link");
            AddLabel(look, "Banner photo", 12, 100, Ui.Muted, Ui.Small);
            cTint = AddCombo(look, 100, 96, 190, new[] { "Tinted to accent colour", "Black and white", "Original colours" });
            AddLabel(look, "Theme", 320, 100, Ui.Muted, Ui.Small);
            cTheme = AddCombo(look, 370, 96, 220, new[] { "Bunny (dark blue)", "Hacker (green terminal)" });
            int ex = 12;
            foreach (var effect in SiteEffects)
            {
                effectChecks[effect[0]] = AddCheck(look, effect[1], ex, 134, delegate { });
                ex += 130;
            }

            // Sections
            var sections = AddCard(scroll, 20, 428, w, 166, "Sections to show");
            for (int i = 0; i < SiteSections.Length; i++)
                sectionChecks[SiteSections[i][0]] = AddCheck(sections, SiteSections[i][1], 12 + (i % 4) * 176, 34 + (i / 4) * 30, delegate { });

            // Weather (the town stays private: the site only shows the state)
            var weather = AddCard(scroll, 20, 606, w, 104, "Weather card (only the state is shown, never the town)");
            AddLabel(weather, "Your town", 12, 38, Ui.Muted, Ui.Small);
            cWeatherPlace = AddText(weather, 100, 34, 300, "e.g. Scranton, PA (empty turns the card off)");
            cWeatherPlace.MaxLength = 80;
            AddButton(weather, "Save town", 412, 30, 120, delegate { SaveWeatherPlace(); }, true);
            weatherNote = AddLabel(weather, "", 12, 72, Ui.Muted, Ui.Small);

            // Custom panels
            var panels = AddCard(scroll, 20, 722, w, 300, "Your own panels (shown below the dashboard)");
            panelList = new ListBox { Location = new Point(12, 34), Size = new Size(200, 214), BackColor = Ui.Back, ForeColor = Ui.Text, BorderStyle = BorderStyle.FixedSingle, IntegralHeight = false };
            panelList.SelectedIndexChanged += delegate { SelectPanel(panelList.SelectedIndex); };
            panels.Controls.Add(panelList);
            AddSmallButton(panels, "Add", 12, 256, 46, delegate { AddPanel(); });
            AddSmallButton(panels, "Delete", 62, 256, 56, delegate { DeletePanel(); });
            AddSmallButton(panels, "▲", 122, 256, 42, delegate { MovePanel(-1); });
            AddSmallButton(panels, "▼", 168, 256, 42, delegate { MovePanel(1); });
            int px = 228, pw = w - px - 12;
            AddLabel(panels, "Title", px, 38, Ui.Muted, Ui.Small); pTitle = AddText(panels, px + 70, 34, pw - 70, null);
            AddLabel(panels, "Image URL", px, 70, Ui.Muted, Ui.Small); pImage = AddText(panels, px + 70, 66, pw - 70, "Optional https:// or /uploads/ image");
            AddLabel(panels, "Link", px, 102, Ui.Muted, Ui.Small); pLink = AddText(panels, px + 70, 98, pw - 230, "Optional https:// link");
            pLinkLabel = AddText(panels, px + pw - 150, 98, 150, "Button text");
            AddLabel(panels, "Text", px, 134, Ui.Muted, Ui.Small); pBody = AddMultiline(panels, px + 70, 130, pw - 70, 148);
            pTitle.TextChanged += delegate { if (!bindingPanel && editingPanel >= 0) { StorePanel(); panelList.Items[editingPanel] = PanelLabel(customPanels[editingPanel]); } };
            SetPanelEditor(false);

            scroll.Controls.Add(new Panel { Location = new Point(20, 1032), Size = new Size(1, 10) });

            // Footer
            customizeNote = AddLabel(page, "Loading…", 22, 600, Ui.Muted, Ui.Small);
            AddButton(page, "Open site", ContentWidth - 362, 592, 110, delegate { OpenSite("/"); }, false);
            AddButton(page, "Reload", ContentWidth - 246, 592, 90, delegate { LoadDesign(); }, false);
            AddButton(page, "Save look & layout", ContentWidth - 150, 592, 170, delegate { SaveDesign(); }, true);
        }

        void SaveWeatherPlace()
        {
            var place = cWeatherPlace.Text.Trim();
            weatherNote.Text = "Checking…";
            weatherNote.ForeColor = Ui.Muted;
            var payload = new Dictionary<string, object> { { "action", "weather.set" }, { "place", place } };
            ThreadPool.QueueUserWorkItem(delegate
            {
                var result = api.Post(payload);
                var error = api.LastError;
                BeginInvoke(new Action(delegate
                {
                    if (result == null || !Json.Bool(result, "ok"))
                    {
                        weatherNote.Text = result != null ? (Json.Str(result, "error") ?? "That didn't work.") : "That didn't work: " + error;
                        weatherNote.ForeColor = Ui.Amber;
                        return;
                    }
                    var region = Json.Str(result, "region");
                    weatherNote.Text = region == null
                        ? "Weather card turned off."
                        : "Saved: using " + (Json.Str(result, "place") ?? place) + ". Visitors only see \"" + region + "\".";
                    weatherNote.ForeColor = Ui.Muted;
                }));
            });
        }

        void PickAccent()
        {
            using (var dialog = new ColorDialog { FullOpen = true })
            {
                try { dialog.Color = ColorTranslator.FromHtml(cAccent.Text.Trim()); } catch { }
                if (dialog.ShowDialog(this) == DialogResult.OK)
                    cAccent.Text = "#" + dialog.Color.R.ToString("x2") + dialog.Color.G.ToString("x2") + dialog.Color.B.ToString("x2");
            }
        }

        static string PanelLabel(Dictionary<string, object> panel)
        {
            var title = Json.Str(panel, "title");
            return string.IsNullOrWhiteSpace(title) ? "(untitled)" : title;
        }

        void SetPanelEditor(bool on)
        {
            foreach (var box in new[] { pTitle, pImage, pLink, pLinkLabel, pBody }) box.Enabled = on;
        }

        void StorePanel()
        {
            if (editingPanel < 0 || editingPanel >= customPanels.Count) return;
            var panel = customPanels[editingPanel];
            panel["title"] = pTitle.Text.Trim();
            panel["imageUrl"] = pImage.Text.Trim();
            panel["linkUrl"] = pLink.Text.Trim();
            panel["linkLabel"] = pLinkLabel.Text.Trim();
            panel["body"] = pBody.Text.Replace("\r\n", "\n");
        }

        void SelectPanel(int index)
        {
            if (bindingPanel) return;
            StorePanel();
            editingPanel = index;
            bindingPanel = true;
            if (index >= 0 && index < customPanels.Count)
            {
                var panel = customPanels[index];
                pTitle.Text = Json.Str(panel, "title") ?? "";
                pImage.Text = Json.Str(panel, "imageUrl") ?? "";
                pLink.Text = Json.Str(panel, "linkUrl") ?? "";
                pLinkLabel.Text = Json.Str(panel, "linkLabel") ?? "";
                pBody.Text = (Json.Str(panel, "body") ?? "").Replace("\n", "\r\n");
                SetPanelEditor(true);
            }
            else
            {
                foreach (var box in new[] { pTitle, pImage, pLink, pLinkLabel, pBody }) box.Text = "";
                SetPanelEditor(false);
            }
            bindingPanel = false;
        }

        void RefreshPanelList(int select)
        {
            bindingPanel = true;
            panelList.Items.Clear();
            foreach (var panel in customPanels) panelList.Items.Add(PanelLabel(panel));
            bindingPanel = false;
            editingPanel = -1;
            if (select >= 0 && select < customPanels.Count) panelList.SelectedIndex = select;
            else SelectPanel(-1);
        }

        void AddPanel()
        {
            if (customPanels.Count >= 12) { MessageBox.Show("You can have up to 12 panels.", "Customize"); return; }
            StorePanel();
            const string chars = "abcdefghijklmnopqrstuvwxyz0123456789";
            var bytes = new byte[10];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
            var id = new string(bytes.Select(b => chars[b % chars.Length]).ToArray());
            customPanels.Add(new Dictionary<string, object> { { "id", id }, { "title", "new_panel" }, { "body", "" }, { "imageUrl", "" }, { "linkUrl", "" }, { "linkLabel", "" } });
            RefreshPanelList(customPanels.Count - 1);
            pTitle.Focus(); pTitle.SelectAll();
        }

        void DeletePanel()
        {
            int index = panelList.SelectedIndex;
            if (index < 0) return;
            if (MessageBox.Show("Remove the panel \"" + PanelLabel(customPanels[index]) + "\"? It disappears from the site when you save.", "Customize", MessageBoxButtons.YesNo) != DialogResult.Yes) return;
            editingPanel = -1;
            customPanels.RemoveAt(index);
            RefreshPanelList(Math.Min(index, customPanels.Count - 1));
        }

        void MovePanel(int delta)
        {
            int index = panelList.SelectedIndex, target = index + delta;
            if (index < 0 || target < 0 || target >= customPanels.Count) return;
            StorePanel();
            var panel = customPanels[index];
            customPanels.RemoveAt(index);
            customPanels.Insert(target, panel);
            RefreshPanelList(target);
        }

        void LoadDesign()
        {
            customizeNote.Text = "Loading…";
            RunApi(null, new Dictionary<string, object> { { "action", "design.get" } }, delegate (Dictionary<string, object> result)
            {
                settingUp = true;
                var profile = Json.Obj(result, "profile");
                cName.Text = Json.Str(profile, "displayName") ?? "";
                cAccent.Text = Json.Str(profile, "accentColor") ?? "";
                cAvatar.Text = Json.Str(profile, "avatarUrl") ?? "";
                cBanner.Text = Json.Str(profile, "bannerUrl") ?? "";
                cBio.Text = (Json.Str(profile, "bio") ?? "").Replace("\n", "\r\n");
                cGlow.Checked = Json.Bool(profile, "glow");
                cBackground.Items.Clear();
                foreach (var id in Json.Arr(result, "backgrounds")) cBackground.Items.Add(Convert.ToString(id));
                cBackground.SelectedItem = Json.Str(profile, "backgroundStyle");

                var design = Json.Obj(result, "design");
                cTagline.Text = Json.Str(design, "tagline") ?? "";
                cAnnounce.Text = Json.Str(design, "announcement") ?? "";
                cAnnounceUrl.Text = Json.Str(design, "announcementUrl") ?? "";
                cTint.SelectedIndex = Math.Max(0, Array.IndexOf(TintIds, Json.Str(design, "bannerTint")));
                cTheme.SelectedIndex = Math.Max(0, Array.IndexOf(ThemeIds, Json.Str(design, "theme")));
                cWeatherPlace.Text = Json.Str(result, "weatherPlace") ?? "";
                weatherNote.Text = cWeatherPlace.Text.Length > 0 ? "Weather is on." : "No town set: the weather card is hidden.";
                var off = Json.Arr(design, "effectsOff").Select(v => Convert.ToString(v)).ToList();
                foreach (var pair in effectChecks) pair.Value.Checked = !off.Contains(pair.Key);
                var hidden = Json.Arr(design, "hidden").Select(v => Convert.ToString(v)).ToList();
                foreach (var pair in sectionChecks) pair.Value.Checked = !hidden.Contains(pair.Key);
                customPanels.Clear();
                foreach (var item in Json.Arr(design, "panels"))
                {
                    var panel = item as Dictionary<string, object>;
                    if (panel != null) customPanels.Add(panel);
                }
                editingPanel = -1;
                RefreshPanelList(customPanels.Count > 0 ? 0 : -1);
                settingUp = false;
                designLoaded = true;
                customizeNote.Text = "Loaded. Changes go live as soon as you save.";
            });
        }

        void SaveProfile()
        {
            if (!designLoaded) { LoadDesign(); return; }
            var patch = new Dictionary<string, object>
            {
                { "displayName", cName.Text.Trim() },
                { "accentColor", cAccent.Text.Trim() },
                { "avatarUrl", cAvatar.Text.Trim() },
                { "bannerUrl", cBanner.Text.Trim() },
                { "bio", cBio.Text.Replace("\r\n", "\n").Trim() },
                { "glow", cGlow.Checked },
            };
            if (cBackground.SelectedItem != null) patch["backgroundStyle"] = cBackground.SelectedItem.ToString();
            RunApi("Saving the profile", new Dictionary<string, object> { { "action", "profile.update" }, { "patch", patch } }, delegate
            {
                Log("Profile saved. It's live on the site.");
                customizeNote.Text = "Profile saved " + DateTime.Now.ToString("h:mm tt") + ".";
            });
        }

        void SaveDesign()
        {
            if (!designLoaded) { LoadDesign(); return; }
            StorePanel();
            var design = new Dictionary<string, object>
            {
                { "tagline", cTagline.Text.Trim() },
                { "announcement", cAnnounce.Text.Trim() },
                { "announcementUrl", cAnnounceUrl.Text.Trim() },
                { "bannerTint", TintIds[Math.Max(0, cTint.SelectedIndex)] },
                { "theme", ThemeIds[Math.Max(0, cTheme.SelectedIndex)] },
                { "effectsOff", effectChecks.Where(p => !p.Value.Checked).Select(p => p.Key).ToArray() },
                { "hidden", sectionChecks.Where(p => !p.Value.Checked).Select(p => p.Key).ToArray() },
                { "panels", customPanels.ToArray() },
            };
            RunApi("Saving look & layout", new Dictionary<string, object> { { "action", "design.update" }, { "design", design } }, delegate
            {
                Log("Look & layout saved. It's live on the site.");
                customizeNote.Text = "Saved " + DateTime.Now.ToString("h:mm tt") + ". Refresh the site to see it.";
            });
        }

        // ---------------------------------------------------------- Settings

        void BuildSettingsPage(Panel page)
        {
            var notes = AddCard(page, 20, 0, ContentWidth, 250, "Notifications");
            notifyGuestbook = AddCheck(notes, "New guestbook messages", 12, 32, delegate { settings.Set("notifyGuestbook", notifyGuestbook.Checked); });
            notifyTraffic = AddCheck(notes, "Traffic spikes: this many visitors in 15 minutes", 12, 60, delegate { settings.Set("notifyTraffic", notifyTraffic.Checked); });
            trafficThreshold = new NumericUpDown { Location = new Point(360, 58), Size = new Size(60, 24), Minimum = 2, Maximum = 1000, BackColor = Ui.Back, ForeColor = Ui.Text, BorderStyle = BorderStyle.FixedSingle };
            trafficThreshold.ValueChanged += delegate { if (!settingUp) settings.Set("trafficThreshold", (int)trafficThreshold.Value); };
            notes.Controls.Add(trafficThreshold);
            notifyRecap = AddCheck(notes, "Daily recap at", 12, 88, delegate { settings.Set("notifyRecap", notifyRecap.Checked); });
            recapHour = AddCombo(notes, 140, 86, 110, Enumerable.Range(12, 12).Select(h => DateTime.Today.AddHours(h).ToString("h tt")).ToArray());
            recapHour.SelectedIndexChanged += delegate { if (!settingUp) settings.Set("recapHour", 12 + recapHour.SelectedIndex); };
            AddLabel(notes, "Health alerts: a notification when the site or its public address has been down for 2 minutes, and when it's back.", 12, 122, Ui.Text, Ui.Small);
            AddLabel(notes, "Also send health alerts to a Discord webhook (optional):", 12, 150, Ui.Muted, Ui.Small);
            webhookBox = AddText(notes, 12, 170, 560, "https://discord.com/api/webhooks/…");
            webhookBox.UseSystemPasswordChar = true;
            webhookBox.Leave += delegate { settings.Set("alertWebhook", webhookBox.Text.Trim()); };
            AddSmallButton(notes, "Send test", 582, 169, 140, delegate
            {
                settings.Set("alertWebhook", webhookBox.Text.Trim());
                SendWebhook("Test alert from Personal Control. Health alerts for " + (site.PublicHost ?? "your site") + " will show up here.", true);
            });
            AddLabel(notes, "Windows notifications appear in the corner; click one to jump to the right tab.", 12, 212, Ui.Muted, Ui.Small);

            var system = AddCard(page, 20, 262, ContentWidth, 150, "This PC");
            keepRunning = AddCheck(system, "Keep the site running (restart it if it stops)", 12, 32, OnOptionChanged);
            startWithWindows = AddCheck(system, "Start the site when I log in to Windows", 12, 60, OnOptionChanged);
            appAtLogin = AddCheck(system, "Open this app in the tray when I log in", 12, 88, OnOptionChanged);
            hotkeyCheck = AddCheck(system, "Ctrl+Alt+P shows or hides this window", 12, 116, delegate
            {
                settings.Set("hotkey", hotkeyCheck.Checked);
                ApplyHotkey();
            });
        }

        void LoadSettings()
        {
            settingUp = true;
            keepRunning.Checked = settings.Flag("keepRunning", true);
            notifyGuestbook.Checked = settings.Flag("notifyGuestbook", true);
            notifyTraffic.Checked = settings.Flag("notifyTraffic", true);
            trafficThreshold.Value = Math.Max(2, Math.Min(1000, settings.Int("trafficThreshold", 5)));
            notifyRecap.Checked = settings.Flag("notifyRecap", true);
            recapHour.SelectedIndex = Math.Max(0, Math.Min(11, settings.Int("recapHour", 21) - 12));
            webhookBox.Text = settings.Get("alertWebhook", "");
            hotkeyCheck.Checked = settings.Flag("hotkey", true);
            nightlyBackup.Checked = settings.Flag("nightlyBackup", true);
            includeUploads.Checked = settings.Flag("backupUploads", true);

            using (var run = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run"))
            {
                var value = run == null ? null : run.GetValue("PersonalControl") as string;
                appAtLogin.Checked = value != null;
                // Keep the entry pointing at this exe if it moved.
                if (value != null && !value.Contains(ExePath)) SetRunAtLogin(true);
            }

            if (remote)
            {
                // These belong to the site's PC.
                keepRunning.Enabled = startWithWindows.Enabled = false;
                keepRunning.Text += " (set on the site's PC)";
                startWithWindows.Text += " (set on the site's PC)";
                settingUp = false;
                return;
            }
            bool exists = site.StartupTaskExists();
            startWithWindows.Enabled = exists;
            startWithWindows.Checked = exists && site.StartupTaskEnabled();
            if (!exists) startWithWindows.Text += " (startup task not found)";
            settingUp = false;
        }

        void OnOptionChanged(object sender, EventArgs e)
        {
            if (sender == keepRunning)
            {
                settings.Set("keepRunning", keepRunning.Checked);
                Log(keepRunning.Checked ? "Watchdog on: the site restarts itself if it stops." : "Watchdog off.");
            }
            else if (sender == appAtLogin)
            {
                SetRunAtLogin(appAtLogin.Checked);
                Log(appAtLogin.Checked ? "This app will open in the tray when you log in." : "This app won't open at login.");
            }
            else if (sender == startWithWindows)
            {
                var output = SiteInfo.Run("schtasks.exe", "/Change /TN \"" + SiteInfo.TaskName + "\" " + (startWithWindows.Checked ? "/ENABLE" : "/DISABLE"), null, 15000);
                Log(output.Trim().Length > 0 ? output.Trim() : "Startup task updated.");
            }
        }

        void SetRunAtLogin(bool enabled)
        {
            using (var run = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run"))
            {
                if (enabled) run.SetValue("PersonalControl", "\"" + ExePath + "\" --tray");
                else if (run.GetValue("PersonalControl") != null) run.DeleteValue("PersonalControl");
            }
        }

        void ApplyHotkey()
        {
            if (!IsHandleCreated) return;
            NativeMethods.UnregisterHotKey(Handle, HotkeyId);
            if (hotkeyCheck.Checked && !NativeMethods.RegisterHotKey(Handle, HotkeyId, NativeMethods.MOD_CONTROL | NativeMethods.MOD_ALT | NativeMethods.MOD_NOREPEAT, (uint)Keys.P))
                Log("Ctrl+Alt+P is already used by another app, so the shortcut is off.");
        }

        // ======================================================= window glue

        Icon TrayIcon(Color color)
        {
            Icon icon;
            if (iconCache.TryGetValue(color.ToArgb(), out icon)) return icon;
            using (var bitmap = new Bitmap(32, 32))
            {
                using (var g = Graphics.FromImage(bitmap))
                {
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.Clear(Color.Transparent);
                    using (var back = new SolidBrush(Color.FromArgb(10, 14, 12))) g.FillRectangle(back, 2, 2, 28, 28);
                    using (var pen = new Pen(color, 3f)) { g.DrawLine(pen, 8, 10, 14, 16); g.DrawLine(pen, 14, 16, 8, 22); g.DrawLine(pen, 17, 23, 24, 23); }
                }
                icon = Icon.FromHandle(bitmap.GetHicon());
            }
            iconCache[color.ToArgb()] = icon;
            return icon;
        }

        void ShowWindow()
        {
            Show();
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            Activate();
        }

        void Open(string target)
        {
            try { Process.Start(new ProcessStartInfo(target) { UseShellExecute = true }); }
            catch (Exception error) { Log("Couldn't open " + target + ": " + error.Message); }
        }

        void Log(string message)
        {
            if (InvokeRequired) { BeginInvoke(new Action<string>(Log), message); return; }
            var line = DateTime.Now.ToString("HH:mm:ss") + "  " + message.TrimEnd();
            if (!remote) RememberLog(line);
            AppendLog(line);
        }

        void AppendLog(string line)
        {
            if (log.TextLength > 60000) log.Text = log.Text.Substring(30000);
            log.AppendText(line + Environment.NewLine);
        }

        void Toast(string title, string text, ToolTipIcon icon, string tab)
        {
            if (InvokeRequired) { BeginInvoke(new Action<string, string, ToolTipIcon, string>(Toast), title, text, icon, tab); return; }
            pendingBalloonTab = tab;
            tray.ShowBalloonTip(6000, title, text.Length > 200 ? text.Substring(0, 200) + "…" : text, icon);
        }

        void SetBusy(bool value)
        {
            if (InvokeRequired) { BeginInvoke(new Action<bool>(SetBusy), value); return; }
            busy = value;
            foreach (var button in actionButtons) button.Enabled = !value;
            UseWaitCursor = value;
        }

        protected override void SetVisibleCore(bool value)
        {
            // Launched with --tray: stay hidden until opened from the tray.
            if (startInTray && !IsHandleCreated) { CreateHandle(); value = false; }
            base.SetVisibleCore(value);
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            ApplyHotkey();
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == NativeMethods.WM_SHOWME) ShowWindow();
            else if (m.Msg == NativeMethods.WM_HOTKEY && (int)m.WParam == HotkeyId)
            {
                if (Visible && WindowState != FormWindowState.Minimized && ContainsFocus) Hide();
                else ShowWindow();
            }
            base.WndProc(ref m);
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (!reallyExit && e.CloseReason == CloseReason.UserClosing)
            {
                // Closing the window keeps the app in the tray.
                e.Cancel = true;
                Hide();
                Toast("Personal Control", "Still running in the tray. The site keeps running too.", ToolTipIcon.Info, null);
                return;
            }
            if (IsHandleCreated) NativeMethods.UnregisterHotKey(Handle, HotkeyId);
            tray.Visible = false;
            base.OnFormClosing(e);
        }

        // ============================================================ status

        void CheckStatus()
        {
            if (checking) return;
            checking = true;
            if (remote) { RemoteStatus(); return; }
            bool checkPublic = site.PublicUrl != null && (DateTime.Now - lastPublicCheck).TotalSeconds >= 30;
            ThreadPool.QueueUserWorkItem(delegate
            {
                bool web = SiteInfo.IsListening(site.WebPort);
                int webStatus = web ? SiteInfo.HttpStatus("http://127.0.0.1:" + site.WebPort + "/api/system", 8000) : 0;
                bool db = SiteInfo.IsListening(site.DbPort);
                string tunnel = site.TunnelState();
                if (checkPublic)
                {
                    publicStatus = SiteInfo.HttpStatus(site.PublicUrl + "/", 15000);
                    lastPublicCheck = DateTime.Now;
                }
                BeginInvoke(new Action(delegate
                {
                    ShowStatus(web, webStatus, db, tunnel);
                    checking = false;
                }));
            });
        }

        void SetRow(string key, Color color, string text)
        {
            dots[key].ForeColor = color;
            values[key].ForeColor = color == Ui.Muted ? Ui.Muted : Ui.Text;
            values[key].Text = text;
        }

        void ShowStatus(bool web, int webStatus, bool db, string tunnel)
        {
            bool webOk = web && webStatus > 0 && webStatus < 500;
            bool publicOk = site.PublicUrl == null || publicStatus < 0 || (publicStatus > 0 && publicStatus < 500);
            if (!remote)
                lastStatusData = new Dictionary<string, object>
                {
                    { "web", web }, { "webStatus", webStatus }, { "db", db }, { "tunnel", tunnel }, { "publicStatus", publicStatus },
                };
            bool wasUp = webUp;
            webUp = webOk;
            SetRow("web", webOk ? Ui.Green : web ? Ui.Amber : Ui.Red, webOk ? "Running" : web ? "Starting / error " + webStatus : "Stopped");
            SetRow("db", db ? Ui.Green : Ui.Red, db ? "Running" : "Stopped");
            SetRow("tunnel", tunnel == "Running" ? Ui.Green : Ui.Red, tunnel);
            if (site.PublicUrl == null) SetRow("public", Ui.Muted, "—");
            else if (publicStatus < 0) SetRow("public", Ui.Muted, "Checking…");
            else if (publicOk) SetRow("public", Ui.Green, "Online (" + publicStatus + ")");
            else SetRow("public", Ui.Red, publicStatus == 0 ? "Unreachable" : "Error " + publicStatus);

            bool allGood = webOk && db && tunnel == "Running" && publicOk;
            headline.Text = busy ? "Working…" : allGood ? "Everything is running." : !web ? "The website is stopped." : "Something needs attention.";
            headline.ForeColor = busy ? Ui.Amber : allGood ? Ui.Green : Ui.Red;
            tray.Icon = TrayIcon(busy ? Ui.Amber : allGood ? accent : webOk ? Ui.Amber : Ui.Red);
            tray.Text = "Personal Control: " + (busy ? "working" : allGood ? "running" : webOk ? "check status" : "site stopped");

            // The site went down without being stopped here: record why.
            if (lastWebUp.HasValue && lastWebUp.Value && !webOk && !busy && !userStopped)
            {
                var reason = remote ? "see the Logs tab" : LastErrorLine();
                AddEvent("crash", reason);
                Log("The website stopped responding. Last error: " + reason);
            }
            if (lastWebUp.HasValue && !lastWebUp.Value && webOk && !wasUp) Toast("Site is back up", site.PublicUrl ?? "Running", ToolTipIcon.Info, "Status");
            lastWebUp = webOk;

            // Health alerts after 2 minutes of trouble (not when stopped on purpose).
            bool trouble = !userStopped && !busy && (!webOk || !publicOk);
            if (trouble)
            {
                troubleReason = !webOk ? "the website isn't responding" : "the public address " + (site.PublicHost ?? "") + " isn't reachable";
                if (!troubleSince.HasValue) troubleSince = DateTime.Now;
                if (!alertSent && (DateTime.Now - troubleSince.Value).TotalMinutes >= 2)
                {
                    alertSent = true;
                    var text = "Site down for 2 minutes: " + troubleReason + ".";
                    Toast("Site is down", text, ToolTipIcon.Warning, "Status");
                    SendWebhook("🔴 " + text, false);
                    AddEvent("alert", text);
                }
            }
            else if (!busy)
            {
                if (alertSent)
                {
                    var minutes = troubleSince.HasValue ? (int)Math.Round((DateTime.Now - troubleSince.Value).TotalMinutes) : 0;
                    SendWebhook("🟢 " + (site.PublicHost ?? "The site") + " is back up after about " + minutes + " minutes.", false);
                    AddEvent("recovered", "after " + minutes + " min");
                }
                troubleSince = null;
                alertSent = false;
            }

            // Watchdog: restart after ~30 s down, unless stopped on purpose.
            if (!remote && !web && !busy && !userStopped && keepRunning.Checked)
            {
                downChecks++;
                if (downChecks >= 6)
                {
                    downChecks = 0;
                    Log("Website has been down for 30 seconds; starting it.");
                    AddEvent("restart", "watchdog");
                    RunInBackground("Restarting the site", StartSite);
                }
            }
            else downChecks = 0;

            if (webOk && snapshot == null && !fetching) RefreshData();
        }

        string LastErrorLine()
        {
            var lines = site.Tail("next.err.log", 60).Split(new[] { Environment.NewLine }, StringSplitOptions.RemoveEmptyEntries);
            var hit = lines.Reverse().FirstOrDefault(l => ErrorLine.IsMatch(l));
            hit = (hit ?? lines.LastOrDefault() ?? "no error logged").Trim();
            return hit.Length > 160 ? hit.Substring(0, 160) + "…" : hit;
        }

        // ============================================================== data

        void RefreshData()
        {
            if (fetching || !webUp) return;
            fetching = true;
            ThreadPool.QueueUserWorkItem(delegate
            {
                var data = api.Snapshot();
                var error = api.LastError;
                BeginInvoke(new Action(delegate
                {
                    fetching = false;
                    if (data == null || !Json.Bool(data, "ok"))
                    {
                        apiNotice.Text = "Couldn't read site data: " + (error ?? "unexpected answer") + ".";
                        nowShowing.Text = "Site data unavailable: " + (error ?? "unexpected answer");
                        return;
                    }
                    apiNotice.Text = "";
                    ApplySnapshot(data);
                }));
            });
        }

        void ApplySnapshot(Dictionary<string, object> data)
        {
            var previous = snapshot;
            snapshot = data;
            var stats = Json.Obj(data, "stats");
            var showing = Json.Obj(data, "nowShowing");
            var spotify = Json.Obj(showing, "spotify");
            var game = Json.Obj(showing, "game");
            var site_ = Json.Obj(data, "settings");

            // Header strip and Live tab.
            var spotifyText = Json.Str(spotify, "title") != null
                ? Json.Str(spotify, "title") + " — " + Json.Str(spotify, "artist") + " (" + Json.Str(spotify, "status") + ")"
                : Json.Str(spotify, "status") == "idle" ? "nothing playing" : (Json.Str(spotify, "status") ?? "—");
            var gameText = Json.Str(game, "title") != null
                ? Json.Str(game, "title") + (Json.Str(game, "status") == "playing" ? " (playing)" : " (last played)")
                : "nothing";
            var presence = Json.Str(showing, "presence") ?? "—";
            if (Json.Bool(site_, "maintenance")) nowShowing.Text = "MAINTENANCE MODE ON · visitors see the notice";
            else nowShowing.Text = "♫ " + spotifyText + "   ·   Game: " + gameText + "   ·   " + presence;
            nowShowing.ForeColor = Json.Bool(site_, "maintenance") ? Ui.Amber : Ui.Muted;
            liveSpotify.Text = "Spotify: " + spotifyText + (Json.Bool(site_, "hideSpotify") ? "  [paused]" : "");
            liveGame.Text = "Game: " + gameText + (Json.Bool(site_, "pauseGames") ? "  [detection paused]" : "");
            livePresence.Text = "Status: " + presence;

            // Switches (without echoing them back to the site).
            settingUp = true;
            pauseGames.Checked = Json.Bool(site_, "pauseGames");
            hideSpotify.Checked = Json.Bool(site_, "hideSpotify");
            maintenance.Checked = Json.Bool(site_, "maintenance");
            pauseQueue.Checked = Json.Bool(site_, "videoQueuePaused");
            partiesOn.Checked = !Json.Bool(site_, "partiesOff");
            if (!maintenanceMessage.Focused) maintenanceMessage.Text = Json.Str(site_, "maintenanceMessage") ?? "";
            settingUp = false;
            ShowParties(Json.Arr(data, "parties"));
            var custom = Json.Str(site_, "customStatus");
            long until = Json.Num(site_, "customStatusUntil");
            customStatusNow.Text = custom == null ? "No custom status." : "Now: \"" + custom + "\"" +
                (until > 0 ? " until " + new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMilliseconds(until).ToLocalTime().ToString("h:mm tt") : " until cleared");

            // Theme-matching tray icon.
            var profile = Json.Obj(data, "profile");
            var hex = Json.Str(profile, "accentColor");
            if (hex != null && Regex.IsMatch(hex, "^#[0-9a-fA-F]{6}$"))
                accent = Color.FromArgb(Convert.ToInt32(hex.Substring(1, 2), 16), Convert.ToInt32(hex.Substring(3, 2), 16), Convert.ToInt32(hex.Substring(5, 2), 16));

            // Visitors tab.
            foreach (var tile in tiles) tile.Value.Text = Json.Num(stats, tile.Key).ToString("N0");
            countryChart.Items = Json.Arr(data, "countries").Select(c =>
            {
                var d = c as Dictionary<string, object>;
                return new KeyValuePair<string, long>(CountryName(Json.Str(d, "country")), Json.Num(d, "visitors"));
            }).ToList();
            countryChart.Invalidate();
            recapText.Text = RecapText();

            // Guestbook and movies.
            var held = Json.Arr(data, "held");
            tabButtons["Guestbook"].Text = held.Length > 0 ? "Guestbook (" + held.Length + ")" : "Guestbook";
            RenderQueue(Json.Arr(data, "videos"), Json.Obj(data, "videoQueue"));

            Notify(previous, data);
        }

        void Notify(Dictionary<string, object> previous, Dictionary<string, object> data)
        {
            var stats = Json.Obj(data, "stats");

            // New guestbook message (remembered across restarts so it toasts once).
            var newest = Json.Obj(data, "newestGuestbook");
            var newestId = Json.Str(newest, "id");
            var seenId = settings.Get("lastGuestbookId", null);
            if (newestId != null && newestId != seenId)
            {
                settings.Set("lastGuestbookId", newestId);
                if (seenId != null && notifyGuestbook.Checked)
                {
                    bool approved = Json.Bool(newest, "approved");
                    Toast(approved ? "New guestbook message" : "Guestbook message held for review",
                        "From " + Json.Str(newest, "name") + (approved ? "" : ". Click to review it."), ToolTipIcon.Info, "Guestbook");
                }
            }

            // Traffic spike, at most once an hour.
            long recent = Json.Num(stats, "visitorsLast15Min");
            if (notifyTraffic.Checked && recent >= trafficThreshold.Value && (DateTime.Now - lastTrafficToast).TotalHours >= 1)
            {
                lastTrafficToast = DateTime.Now;
                Toast("Traffic spike", recent + " visitors in the last 15 minutes.", ToolTipIcon.Info, "Visitors");
            }

            // Daily recap.
            var today = DateTime.Today.ToString("yyyy-MM-dd");
            if (notifyRecap.Checked && DateTime.Now.Hour >= 12 + recapHour.SelectedIndex && settings.Get("lastRecap", "") != today)
            {
                settings.Set("lastRecap", today);
                ShowRecap(false);
            }
        }

        string RecapText()
        {
            if (snapshot == null) return "Waiting for the site…";
            var stats = Json.Obj(snapshot, "stats");
            var recap = Json.Obj(snapshot, "recap");
            var top = Json.Obj(recap, "topGame");
            var text = Json.Num(stats, "visitorsToday") + " visitors, " + Json.Num(stats, "likesToday") + " likes, " +
                Json.Num(stats, "guestbookToday") + " guestbook messages.";
            if (top != null) text += " Played " + Json.Str(top, "title") + " for " + Duration(Json.Num(top, "minutes")) + ".";
            else text += " No games played.";
            long held = Json.Num(stats, "heldCount");
            if (held > 0) text += " " + held + " held for review.";
            return text;
        }

        void ShowRecap(bool manual)
        {
            if (snapshot == null) { if (manual) MessageBox.Show("The site isn't answering yet.", "Recap"); return; }
            Toast("Today on " + (site.PublicHost ?? "your site"), RecapText(), ToolTipIcon.Info, "Visitors");
        }

        static string Duration(long minutes)
        {
            if (minutes < 60) return minutes + " min";
            return (minutes / 60) + " h " + (minutes % 60) + " min";
        }

        static string CountryName(string code)
        {
            if (string.IsNullOrEmpty(code)) return "Unknown";
            try { return new RegionInfo(code).EnglishName + " (" + code + ")"; }
            catch { return code; }
        }

        // ============================================================ API calls

        void PostInBackground(Dictionary<string, object> payload, string done)
        {
            RunApi(null, payload, delegate { if (done != null) Log(done); });
        }

        void RunApi(string what, Dictionary<string, object> payload, Action<Dictionary<string, object>> onOk)
        {
            if (what != null) Log(what + "…");
            ThreadPool.QueueUserWorkItem(delegate
            {
                var result = api.Post(payload);
                var error = api.LastError;
                BeginInvoke(new Action(delegate
                {
                    if (result == null || !Json.Bool(result, "ok"))
                    {
                        Log("That didn't work: " + (result != null ? (Json.Str(result, "error") ?? "nothing matched (already handled?)") : error));
                    }
                    else onOk(result);
                    RefreshData();
                    if (AdminTabs.Contains(currentTab)) LoadAdmin();
                }));
            });
        }

        // ======================================================= history

        void EveryMinute()
        {
            if (remote) return; // the site's PC keeps the history and does the backups
            minuteTicks++;
            try { File.AppendAllText(UptimeFile, DateTime.Now.ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture) + "," + (webUp ? 1 : 0) + Environment.NewLine); } catch { }
            UpdateUptimeView();
            if (minuteTicks % 5 == 0) CheckDisks(true);

            // Nightly backup at 3 AM (or the first minute after it this app is running).
            var today = DateTime.Today.ToString("yyyy-MM-dd");
            if (nightlyBackup.Checked && DateTime.Now.Hour >= 3 && settings.Get("lastNightlyBackup", "") != today && webUp && !busy && !backingUp)
            {
                settings.Set("lastNightlyBackup", today);
                ThreadPool.QueueUserWorkItem(delegate
                {
                    if (MakeBackup() == null) Toast("Nightly backup failed", "See the activity log on the Status tab.", ToolTipIcon.Warning, "Status");
                });
            }
        }

        void TrimHistory()
        {
            foreach (var file in new[] { UptimeFile, EventsFile })
            {
                try
                {
                    if (!File.Exists(file)) continue;
                    var lines = File.ReadAllLines(file);
                    if (lines.Length > 12000) File.WriteAllLines(file, lines.Skip(lines.Length - 10080).ToArray());
                }
                catch { }
            }
        }

        void AddEvent(string kind, string detail)
        {
            try { File.AppendAllText(EventsFile, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture) + "|" + kind + "|" + (detail ?? "").Replace("\n", " ").Replace("|", "/") + Environment.NewLine); }
            catch { }
            UpdateUptimeView();
        }

        List<string[]> ReadEvents(TimeSpan window)
        {
            var events = new List<string[]>();
            try
            {
                if (!File.Exists(EventsFile)) return events;
                var since = DateTime.Now - window;
                foreach (var line in File.ReadAllLines(EventsFile))
                {
                    var parts = line.Split(new[] { '|' }, 3);
                    DateTime when;
                    if (parts.Length == 3 && DateTime.TryParseExact(parts[0], "yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture, DateTimeStyles.None, out when) && when >= since)
                        events.Add(parts);
                }
            }
            catch { }
            return events;
        }

        string RecentEventsSummary()
        {
            var events = ReadEvents(TimeSpan.FromDays(7));
            if (events.Count == 0) return "none in the last 7 days";
            return string.Join("; ", events.Skip(Math.Max(0, events.Count - 8)).Select(e => e[0] + " " + e[1] + " " + e[2]).ToArray());
        }

        void UpdateUptimeView()
        {
            if (InvokeRequired) { BeginInvoke(new Action(UpdateUptimeView)); return; }
            if (remote) return; // comes with the site PC's status
            ApplyUptime(UptimeReport());
        }

        void CheckDisks(bool warn)
        {
            var report = DiskReport();
            ShowDisk(report);
            bool low = Json.Bool(report, "low");
            if (low && warn && (DateTime.Now - lastDiskWarning).TotalHours >= 6)
            {
                lastDiskWarning = DateTime.Now;
                Toast("Disk space is low", "Under 10 GB free where the site or its videos live. Uploads and conversions can fail.", ToolTipIcon.Warning, "Status");
            }
        }

        // ============================================================ actions

        void RunInBackground(string what, Action work)
        {
            if (busy) { Log("Busy; try again in a moment."); return; }
            SetBusy(true);
            Log(what + "…");
            ThreadPool.QueueUserWorkItem(delegate
            {
                try { work(); }
                catch (Exception error) { Log("Failed: " + error.Message); }
                finally
                {
                    SetBusy(false);
                    lastPublicCheck = DateTime.MinValue;
                    BeginInvoke(new Action(CheckStatus));
                }
            });
        }

        void StartSite()
        {
            userStopped = false;
            AddEvent("start", "");
            var script = Path.Combine(site.Repo, "deploy", "start-site.ps1");
            Log(SiteInfo.Run("powershell.exe", "-NoProfile -ExecutionPolicy Bypass -File \"" + script + "\"", site.Repo, 120000).Trim());
            for (int i = 0; i < 30; i++)
            {
                if (SiteInfo.IsListening(site.WebPort) && SiteInfo.HttpStatus("http://127.0.0.1:" + site.WebPort + "/api/system", 8000) > 0)
                {
                    Log("Website is up.");
                    return;
                }
                Thread.Sleep(1000);
            }
            Log("Website didn't answer within 30 seconds. Check the Logs tab.");
        }

        void StopSite()
        {
            userStopped = true;
            var pids = SiteInfo.ListeningPids(site.WebPort);
            if (pids.Count == 0) { Log("Website wasn't running."); return; }
            AddEvent("stop", "");
            foreach (var pid in pids)
                Log(SiteInfo.Run("taskkill.exe", "/PID " + pid + " /T /F", null, 15000).Trim());
            for (int i = 0; i < 15 && SiteInfo.IsListening(site.WebPort); i++) Thread.Sleep(500);
            Log("Website stopped. The database and tunnel keep running.");
        }

        void Rebuild(object sender, EventArgs e)
        {
            var answer = MessageBox.Show(
                "This stops the site, applies database changes, rebuilds it from the code and starts it again. The site is offline for a minute or two, and any video being converted starts over.\n\nRebuild now?",
                "Rebuild + restart", MessageBoxButtons.OKCancel, MessageBoxIcon.Question);
            if (answer != DialogResult.OK) return;
            if (remote) Pc("rebuild", null, null);
            else RunInBackground("Rebuilding", RebuildSteps);
        }

        void RebuildSteps()
        {
            AddEvent("rebuild", "");
            StopSite();
            if (!Stream("cmd.exe", "/c npx prisma migrate deploy")) { Log("Database migration failed (see above); starting the previous build again."); StartSite(); return; }
            // A server elsewhere (like a dev server) can lock Prisma's engine file;
            // the client code is still regenerated, so this is only a warning.
            if (!Stream("cmd.exe", "/c npx prisma generate")) Log("prisma generate reported a problem (often a locked engine file); continuing.");
            if (!Stream("cmd.exe", "/c npx next build")) { Log("Build failed (see above); starting the previous build again."); StartSite(); return; }
            StartSite();
        }

        void UpdateFromGit(object sender, EventArgs e)
        {
            var answer = MessageBox.Show(
                "This pulls the latest code from GitHub (fast-forward only, so your local changes are never overwritten), then rebuilds and restarts the site if anything changed.\n\nUpdate now?",
                "Update from git", MessageBoxButtons.OKCancel, MessageBoxIcon.Question);
            if (answer != DialogResult.OK) return;
            if (remote) Pc("update", null, null);
            else RunInBackground("Updating from git", UpdateSteps);
        }

        void UpdateSteps()
        {
            {
                var before = SiteInfo.Run("git.exe", "rev-parse HEAD", site.Repo, 15000).Trim();
                if (!Regex.IsMatch(before, "^[0-9a-f]{40}$")) { Log("git isn't available here: " + before); return; }
                if (!Stream("git.exe", "pull --ff-only")) { Log("git pull failed (see above). Nothing was changed."); return; }
                var after = SiteInfo.Run("git.exe", "rev-parse HEAD", site.Repo, 15000).Trim();
                if (after == before) { Log("Already up to date; nothing to rebuild."); return; }
                Log("Pulled " + before.Substring(0, 7) + " → " + after.Substring(0, 7) + ".");
                var changed = SiteInfo.Run("git.exe", "diff --name-only " + before + " " + after, site.Repo, 15000);
                if (Regex.IsMatch(changed, @"^(package\.json|bun\.lock)\s*$", RegexOptions.Multiline))
                {
                    Log("The update changed the site's dependencies. Run `bun install` in the site folder, then press Rebuild + restart.");
                    return;
                }
                RebuildSteps();
            }
        }

        void RestartTunnel()
        {
            if (remote)
            {
                if (Confirm("Restart the Cloudflare Tunnel on the site's PC? The public site drops for a few seconds.", "Restart tunnel")) Pc("tunnel.restart", null, null);
                return;
            }
            if (TunnelTaskExists())
            {
                if (Confirm("Restart the Cloudflare Tunnel service? The public site drops for a few seconds.", "Restart tunnel")) Pc("tunnel.restart", null, null);
                return;
            }
            if (MessageBox.Show("Restart the Cloudflare Tunnel service? Windows asks for administrator permission. The public site drops for a few seconds.\n\n(Access tab → Allow remote tunnel restarts removes this prompt.)", "Restart tunnel", MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK) return;
            try
            {
                var process = Process.Start(new ProcessStartInfo("powershell.exe", "-NoProfile -Command \"Restart-Service -Name Cloudflared -Force\"")
                {
                    UseShellExecute = true, Verb = "runas", WindowStyle = ProcessWindowStyle.Hidden,
                });
                Log("Restarting the tunnel…");
                AddEvent("tunnel", "restart");
                ThreadPool.QueueUserWorkItem(delegate
                {
                    if (process != null) { process.WaitForExit(60000); process.Dispose(); }
                    Log("Tunnel service: " + site.TunnelState() + ".");
                    lastPublicCheck = DateTime.MinValue;
                });
            }
            catch (Win32Exception) { Log("Tunnel restart cancelled."); }
        }

        void CheckDns()
        {
            var host = site.PublicHost;
            if (host == null) { MessageBox.Show("APP_URL isn't set in .env, so there's no domain to check.", "Check DNS"); return; }
            Log("Checking DNS for " + host + "…");
            ThreadPool.QueueUserWorkItem(delegate
            {
                var report = new List<string>();
                bool ok = true;

                var ns = SiteInfo.Run("nslookup.exe", "-type=NS " + host + " 1.1.1.1", null, 15000);
                if (ns.IndexOf("ns.cloudflare.com", StringComparison.OrdinalIgnoreCase) >= 0) report.Add("✓ Nameservers are Cloudflare's.");
                else { ok = false; report.Add("✗ Public DNS doesn't show Cloudflare nameservers yet (Namecheap → Custom DNS). Changes can take up to 48 hours."); }

                var lookup = SiteInfo.Run("nslookup.exe", host + " 1.1.1.1", null, 15000);
                var answer = lookup.Substring(Math.Max(0, lookup.IndexOf("Name:", StringComparison.Ordinal)));
                var addresses = Regex.Matches(answer, @"\b\d{1,3}(\.\d{1,3}){3}\b").Cast<Match>().Select(m => m.Value).Distinct().ToArray();
                if (addresses.Length > 0) report.Add("✓ " + host + " resolves publicly to " + string.Join(", ", addresses) + ".");
                else { ok = false; report.Add("✗ " + host + " doesn't resolve on public DNS (1.1.1.1) yet."); }

                try
                {
                    var hosts = Path.Combine(Environment.SystemDirectory, @"drivers\etc\hosts");
                    foreach (var raw in File.ReadAllLines(hosts))
                    {
                        var line = raw.Trim();
                        if (line.StartsWith("#")) continue;
                        if (Regex.IsMatch(line, @"\s" + Regex.Escape(host) + @"(\s|$)", RegexOptions.IgnoreCase))
                            report.Add("! Your hosts file pins " + host + " (\"" + line + "\"). " + (addresses.Length > 0 ? "Public DNS works now, so you can remove that line." : "Keep it until public DNS works."));
                    }
                }
                catch { }

                foreach (var line in report) Log(line);
                BeginInvoke(new Action(delegate
                {
                    MessageBox.Show(string.Join("\n\n", report.ToArray()), ok ? "DNS looks good" : "DNS needs attention", MessageBoxButtons.OK, ok ? MessageBoxIcon.Information : MessageBoxIcon.Warning);
                }));
            });
        }

        void SendWebhook(string text, bool test)
        {
            var url = settings.Get("alertWebhook", "").Trim();
            if (url.Length == 0) { if (test) MessageBox.Show("Paste a Discord webhook URL first (Discord channel → Edit Channel → Integrations → Webhooks).", "Discord alerts"); return; }
            if (!Regex.IsMatch(url, @"^https://(discord|discordapp)\.com/api/webhooks/\d+/[\w-]+$"))
            {
                if (test) MessageBox.Show("That doesn't look like a Discord webhook URL (https://discord.com/api/webhooks/…).", "Discord alerts");
                return;
            }
            ThreadPool.QueueUserWorkItem(delegate
            {
                try
                {
                    using (var client = new WebClient())
                    {
                        client.Encoding = Encoding.UTF8;
                        client.Headers[HttpRequestHeader.ContentType] = "application/json";
                        client.UploadString(url, Json.Write(new Dictionary<string, object> { { "content", text } }));
                    }
                    if (test) Log("Test alert sent to Discord.");
                }
                catch (Exception error) { Log("Discord alert failed: " + error.Message); }
            });
        }

        /// Run a long command, streaming its output into the log. True on success.
        bool Stream(string file, string args)
        {
            Log("> " + (file == "cmd.exe" ? args.Replace("/c ", "") : Path.GetFileNameWithoutExtension(file) + " " + args));
            var info = new ProcessStartInfo(file, args)
            {
                UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = site.Repo,
                RedirectStandardOutput = true, RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
            };
            try
            {
                using (var process = new Process { StartInfo = info })
                {
                    DataReceivedEventHandler onLine = delegate (object s, DataReceivedEventArgs line)
                    {
                        if (!string.IsNullOrWhiteSpace(line.Data)) Log("  " + Regex.Replace(line.Data, @"\x1b\[[0-9;]*m", ""));
                    };
                    process.OutputDataReceived += onLine;
                    process.ErrorDataReceived += onLine;
                    process.Start();
                    process.BeginOutputReadLine();
                    process.BeginErrorReadLine();
                    if (!process.WaitForExit(15 * 60 * 1000)) { try { process.Kill(); } catch { } return false; }
                    process.WaitForExit();
                    return process.ExitCode == 0;
                }
            }
            catch (Exception error) { Log("  " + error.Message); return false; }
        }
    }
}
