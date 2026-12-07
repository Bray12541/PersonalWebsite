// The hub: a small private HTTP server inside Personal Control on the PC that
// runs the site. Friends' copies of the app (remote mode) reach it through the
// Cloudflare tunnel (for example control.yourdomain.com -> localhost:3100).
//
// - It only listens on 127.0.0.1, so the only ways in are this PC and the tunnel.
// - Every request needs an access key made in the Access tab. Keys are stored
//   as SHA-256 hashes; the key itself is shown once when it is created.
// - Too many wrong keys from one address are blocked for 15 minutes.
// - Site requests are forwarded to the site's /api/control routes with this
//   PC's control key; PC jobs (start, stop, backups, logs...) are fixed
//   operations handled by MainForm.HandlePcOp. Nothing runs typed commands.
// - Every change is written to the activity log with the key's name.

using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

namespace PersonalControl
{
    class HubRequest
    {
        public string Method, Path, Query = "";
        public readonly Dictionary<string, string> Headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        public byte[] Body = new byte[0];

        public string Header(string name)
        {
            string value;
            return Headers.TryGetValue(name, out value) ? value : null;
        }

        /// The visitor's address as Cloudflare reports it, or "local".
        public string Client { get { return Header("cf-connecting-ip") ?? "local"; } }
    }

    class HubResponse
    {
        public int Status = 200;
        public string ContentType = "application/json; charset=utf-8";
        public byte[] Body = new byte[0];

        public static HubResponse Json(int status, object value)
        {
            return new HubResponse { Status = status, Body = Encoding.UTF8.GetBytes(PersonalControl.Json.Write(value)) };
        }

        public static HubResponse Error(int status, string message)
        {
            return Json(status, new Dictionary<string, object> { { "ok", false }, { "error", message } });
        }
    }

    class HubServer
    {
        const int MaxBody = 24 * 1024 * 1024;
        readonly Func<HubRequest, HubResponse> handler;
        TcpListener listener;
        Thread thread;
        volatile bool running;
        public int Port { get; private set; }
        public string LastError;

        public HubServer(Func<HubRequest, HubResponse> handler) { this.handler = handler; }

        public bool Running { get { return running; } }

        public bool Start(int port)
        {
            Stop();
            try
            {
                listener = new TcpListener(IPAddress.Loopback, port);
                listener.Start();
            }
            catch (Exception error)
            {
                LastError = error.Message;
                listener = null;
                return false;
            }
            Port = port;
            running = true;
            thread = new Thread(Loop) { IsBackground = true, Name = "hub" };
            thread.Start();
            LastError = null;
            return true;
        }

        public void Stop()
        {
            running = false;
            try { if (listener != null) listener.Stop(); } catch { }
            listener = null;
        }

        void Loop()
        {
            while (running)
            {
                TcpClient client;
                try { client = listener.AcceptTcpClient(); }
                catch { if (!running) return; continue; }
                ThreadPool.QueueUserWorkItem(delegate { Serve(client); });
            }
        }

        void Serve(TcpClient client)
        {
            using (client)
            {
                try
                {
                    client.ReceiveTimeout = 120000;
                    client.SendTimeout = 120000;
                    var stream = client.GetStream();
                    HubResponse response;
                    HubRequest request = null;
                    try { request = Read(stream); }
                    catch (InvalidDataException error) { response = HubResponse.Error(400, error.Message); Write(stream, response); return; }
                    if (request == null) return;
                    try { response = handler(request); }
                    catch (Exception error) { response = HubResponse.Error(500, error.Message); }
                    Write(stream, response ?? HubResponse.Error(404, "Not found"));
                }
                catch { }
            }
        }

        static string ReadLine(Stream stream, ref int budget)
        {
            var bytes = new List<byte>();
            while (true)
            {
                int b = stream.ReadByte();
                if (b < 0) return bytes.Count == 0 ? null : Encoding.ASCII.GetString(bytes.ToArray());
                if (--budget < 0) throw new InvalidDataException("Headers too large");
                if (b == '\n')
                {
                    if (bytes.Count > 0 && bytes[bytes.Count - 1] == '\r') bytes.RemoveAt(bytes.Count - 1);
                    return Encoding.ASCII.GetString(bytes.ToArray());
                }
                bytes.Add((byte)b);
            }
        }

        static void ReadExactly(Stream stream, byte[] buffer, int offset, int count)
        {
            while (count > 0)
            {
                int read = stream.Read(buffer, offset, count);
                if (read <= 0) throw new InvalidDataException("Connection closed early");
                offset += read;
                count -= read;
            }
        }

        static HubRequest Read(NetworkStream stream)
        {
            int budget = 32 * 1024;
            var first = ReadLine(stream, ref budget);
            if (string.IsNullOrEmpty(first)) return null;
            var parts = first.Split(' ');
            if (parts.Length < 3) throw new InvalidDataException("Bad request line");

            var request = new HubRequest { Method = parts[0].ToUpperInvariant() };
            var target = parts[1];
            int q = target.IndexOf('?');
            request.Path = q >= 0 ? target.Substring(0, q) : target;
            request.Query = q >= 0 ? target.Substring(q) : "";

            string line;
            while (!string.IsNullOrEmpty(line = ReadLine(stream, ref budget)))
            {
                int colon = line.IndexOf(':');
                if (colon > 0) request.Headers[line.Substring(0, colon).Trim()] = line.Substring(colon + 1).Trim();
            }

            if (string.Equals(request.Header("expect"), "100-continue", StringComparison.OrdinalIgnoreCase))
            {
                var go = Encoding.ASCII.GetBytes("HTTP/1.1 100 Continue\r\n\r\n");
                stream.Write(go, 0, go.Length);
            }

            if ((request.Header("transfer-encoding") ?? "").IndexOf("chunked", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                var body = new MemoryStream();
                while (true)
                {
                    budget = 1024;
                    var sizeLine = ReadLine(stream, ref budget) ?? "0";
                    int semi = sizeLine.IndexOf(';');
                    int size = int.Parse((semi >= 0 ? sizeLine.Substring(0, semi) : sizeLine).Trim(), NumberStyles.HexNumber);
                    if (size == 0)
                    {
                        budget = 8192;
                        while (!string.IsNullOrEmpty(ReadLine(stream, ref budget))) { }
                        break;
                    }
                    if (body.Length + size > MaxBody) throw new InvalidDataException("Body too large");
                    var chunk = new byte[size];
                    ReadExactly(stream, chunk, 0, size);
                    body.Write(chunk, 0, size);
                    budget = 16;
                    ReadLine(stream, ref budget);
                }
                request.Body = body.ToArray();
            }
            else
            {
                long length;
                if (long.TryParse(request.Header("content-length"), out length) && length > 0)
                {
                    if (length > MaxBody) throw new InvalidDataException("Body too large");
                    request.Body = new byte[length];
                    ReadExactly(stream, request.Body, 0, (int)length);
                }
            }
            return request;
        }

        static string Reason(int status)
        {
            switch (status)
            {
                case 200: return "OK";
                case 400: return "Bad Request";
                case 401: return "Unauthorized";
                case 403: return "Forbidden";
                case 404: return "Not Found";
                case 409: return "Conflict";
                case 429: return "Too Many Requests";
                case 502: return "Bad Gateway";
                default: return "Status";
            }
        }

        static void Write(Stream stream, HubResponse response)
        {
            var head = "HTTP/1.1 " + response.Status + " " + Reason(response.Status) + "\r\n" +
                "Content-Type: " + response.ContentType + "\r\n" +
                "Content-Length: " + response.Body.Length + "\r\n" +
                "Cache-Control: no-store\r\nConnection: close\r\n\r\n";
            var bytes = Encoding.ASCII.GetBytes(head);
            stream.Write(bytes, 0, bytes.Length);
            stream.Write(response.Body, 0, response.Body.Length);
            stream.Flush();
        }
    }

    /// Access keys for friends' apps: name + SHA-256 hash, in access-keys.json.
    class KeyStore
    {
        readonly string file;
        readonly object gate = new object();
        List<Dictionary<string, object>> keys;

        public KeyStore(string file) { this.file = file; }

        static string Hash(string key)
        {
            using (var sha = SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(key))).Replace("-", "").ToLowerInvariant();
        }

        List<Dictionary<string, object>> Load()
        {
            if (keys != null) return keys;
            keys = new List<Dictionary<string, object>>();
            try
            {
                if (File.Exists(file))
                {
                    var parsed = Json.Parse("{\"keys\":" + File.ReadAllText(file) + "}");
                    foreach (var item in Json.Arr(parsed, "keys"))
                    {
                        var key = item as Dictionary<string, object>;
                        if (key != null && Json.Str(key, "hash") != null) keys.Add(key);
                    }
                }
            }
            catch { }
            return keys;
        }

        void Save()
        {
            var temp = file + ".tmp";
            File.WriteAllText(temp, Json.Write(keys));
            if (File.Exists(file)) File.Delete(file);
            File.Move(temp, file);
        }

        /// Creates a key and returns it; only its hash is kept.
        public string Create(string name)
        {
            var bytes = new byte[30];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
            var key = "pck_" + Convert.ToBase64String(bytes).Replace('+', 'A').Replace('/', 'B').TrimEnd('=');
            lock (gate)
            {
                Load().Add(new Dictionary<string, object>
                {
                    { "id", Guid.NewGuid().ToString("N").Substring(0, 12) },
                    { "name", name },
                    { "hash", Hash(key) },
                    { "created", DateTime.UtcNow.ToString("o") },
                    { "lastUsed", null },
                });
                Save();
            }
            return key;
        }

        public bool Revoke(string id)
        {
            lock (gate)
            {
                int removed = Load().RemoveAll(k => Json.Str(k, "id") == id);
                if (removed > 0) Save();
                return removed > 0;
            }
        }

        /// The key's name if it is valid, else null.
        public string Check(string key)
        {
            if (string.IsNullOrEmpty(key) || key.Length > 200) return null;
            var hash = Encoding.ASCII.GetBytes(Hash(key));
            lock (gate)
            {
                foreach (var entry in Load())
                {
                    var stored = Encoding.ASCII.GetBytes(Json.Str(entry, "hash") ?? "");
                    if (stored.Length != hash.Length) continue;
                    int diff = 0;
                    for (int i = 0; i < hash.Length; i++) diff |= hash[i] ^ stored[i];
                    if (diff != 0) continue;
                    var last = Json.Str(entry, "lastUsed");
                    DateTime when;
                    if (last == null || !DateTime.TryParse(last, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out when) || (DateTime.UtcNow - when).TotalMinutes > 5)
                    {
                        entry["lastUsed"] = DateTime.UtcNow.ToString("o");
                        try { Save(); } catch { }
                    }
                    return Json.Str(entry, "name");
                }
            }
            return null;
        }

        public List<Dictionary<string, object>> List()
        {
            lock (gate)
                return Load().Select(k => new Dictionary<string, object>
                {
                    { "id", Json.Str(k, "id") }, { "name", Json.Str(k, "name") },
                    { "created", Json.Str(k, "created") }, { "lastUsed", Json.Str(k, "lastUsed") },
                }).ToList();
        }
    }

    /// Who did what through the hub (and on this PC), newest last.
    class ActivityLog
    {
        readonly string file;
        readonly object gate = new object();
        public ActivityLog(string file) { this.file = file; }

        public void Add(string actor, string action)
        {
            lock (gate)
            {
                try
                {
                    File.AppendAllText(file, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture) + "|" +
                        (actor ?? "?").Replace("|", "/") + "|" + (action ?? "").Replace("\n", " ").Replace("|", "/") + Environment.NewLine);
                    var info = new FileInfo(file);
                    if (info.Length > 2000000)
                    {
                        var lines = File.ReadAllLines(file);
                        File.WriteAllLines(file, lines.Skip(lines.Length / 2).ToArray());
                    }
                }
                catch { }
            }
        }

        public List<Dictionary<string, object>> Recent(int count)
        {
            var list = new List<Dictionary<string, object>>();
            lock (gate)
            {
                try
                {
                    if (!File.Exists(file)) return list;
                    foreach (var line in File.ReadAllLines(file).Reverse().Take(count))
                    {
                        var parts = line.Split(new[] { '|' }, 3);
                        if (parts.Length == 3)
                            list.Add(new Dictionary<string, object> { { "when", parts[0] }, { "who", parts[1] }, { "what", parts[2] } });
                    }
                }
                catch { }
            }
            return list;
        }
    }

    /// Wrong-key throttling per address: 20 misses in 15 minutes blocks it.
    class Throttle
    {
        readonly Dictionary<string, List<DateTime>> misses = new Dictionary<string, List<DateTime>>();
        readonly object gate = new object();

        public bool Blocked(string client)
        {
            lock (gate)
            {
                List<DateTime> list;
                if (!misses.TryGetValue(client, out list)) return false;
                list.RemoveAll(t => (DateTime.UtcNow - t).TotalMinutes > 15);
                return list.Count >= 20;
            }
        }

        public void Miss(string client)
        {
            lock (gate)
            {
                List<DateTime> list;
                if (!misses.TryGetValue(client, out list)) misses[client] = list = new List<DateTime>();
                list.Add(DateTime.UtcNow);
                if (misses.Count > 5000) misses.Clear();
            }
        }
    }
}
