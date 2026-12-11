// The content tabs of Personal Control: Profile, Links, Photos, Posts,
// Guestbook, Movies and Suggestions. They replace the website's old /admin
// pages and talk to the site's /api/control/admin route (on this PC directly,
// or through the hub in remote mode).

using System;
using System.Collections.Generic;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace PersonalControl
{
    partial class MainForm
    {
        static readonly HashSet<string> AdminTabs = new HashSet<string> { "Visitors", "Profile", "Links", "Photos", "Posts", "Guestbook", "Movies", "Suggestions" };
        ListView watchList;

        Dictionary<string, object> admin;
        DateTime adminLoaded = DateTime.MinValue;
        bool adminLoading, adminReloadPending;
        string currentTab = "Status";
        string movieSignature;

        void OnTabSelected(string name)
        {
            currentTab = name;
            if (AdminTabs.Contains(name) && (admin == null || (DateTime.Now - adminLoaded).TotalSeconds > 20)) LoadAdmin();
            if (name == "Access") LoadAccess();
        }

        void LoadAdmin()
        {
            if (adminLoading) { adminReloadPending = true; return; }
            adminLoading = true;
            ThreadPool.QueueUserWorkItem(delegate
            {
                var data = api.Admin(new Dictionary<string, object> { { "action", "snapshot" } }, 30000);
                var error = api.LastError;
                BeginInvoke(new Action(delegate
                {
                    adminLoading = false;
                    if (data == null || !Json.Bool(data, "ok"))
                        Log("Couldn't load the site's content: " + (data != null ? Json.Str(data, "error") : error) + ".");
                    else
                    {
                        admin = data;
                        adminLoaded = DateTime.Now;
                        RenderAdmin();
                    }
                    if (adminReloadPending) { adminReloadPending = false; LoadAdmin(); }
                }));
            });
        }

        void RenderAdmin()
        {
            RenderProfile();
            RenderLinks();
            RenderPhotos();
            RenderPosts();
            RenderGuestbook();
            RenderMovieList();
            RenderSuggestions();
            RenderWatchLog();
        }

        static string FromUnixMs(long ms)
        {
            if (ms <= 0) return "";
            var when = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMilliseconds(ms).ToLocalTime();
            return when.Date == DateTime.Today ? when.ToString("h:mm tt") : when.ToString("MMM d, h:mm tt");
        }

        static string Clock(long seconds)
        {
            return seconds >= 3600 ? (seconds / 3600) + ":" + (seconds % 3600 / 60).ToString("00") + ":" + (seconds % 60).ToString("00")
                : (seconds / 60) + ":" + (seconds % 60).ToString("00");
        }

        void RenderWatchLog()
        {
            FillList(watchList, Items(admin, "watchLog").Select(w =>
            {
                long duration = Json.Num(w, "duration");
                var row = Row(null,
                    (Json.Bool(w, "live") ? "▶ " : "") + Json.Str(w, "title"),
                    CountryName(Json.Str(w, "country")), Json.Str(w, "device"),
                    Clock(Json.Num(w, "position")) + (duration > 0 ? " / " + Clock(duration) : ""),
                    Json.Str(w, "ip"), Json.Bool(w, "live") ? "now" : FromUnixMs(Json.Num(w, "lastSeen")));
                if (Json.Bool(w, "live")) row.ForeColor = Ui.Green;
                return row;
            }));
        }

        /// Runs an /api/control/admin action in the background, then reloads.
        void AdminRun(string what, Dictionary<string, object> payload, Action<Dictionary<string, object>> onOk)
        {
            if (what != null) Log(what + "…");
            ThreadPool.QueueUserWorkItem(delegate
            {
                var result = api.Admin(payload, 180000);
                var error = api.LastError;
                BeginInvoke(new Action(delegate
                {
                    if (result == null || !Json.Bool(result, "ok"))
                    {
                        var message = (result != null ? Json.Str(result, "error") : error) ?? "the site said no";
                        Log("That didn't work: " + message);
                        MessageBox.Show(this, message, what ?? "Personal Control", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    }
                    else if (onOk != null) onOk(result);
                    LoadAdmin();
                }));
            });
        }

        // ------------------------------------------------------------ helpers

        ListView AddList(Control parent, int x, int y, int w, int h, params string[] columns)
        {
            var list = new ListView
            {
                Location = new Point(x, y), Size = new Size(w, h), View = View.Details, FullRowSelect = true, HideSelection = false,
                MultiSelect = false, BackColor = Ui.Panel, ForeColor = Ui.Text, BorderStyle = BorderStyle.FixedSingle,
                HeaderStyle = ColumnHeaderStyle.Nonclickable,
            };
            foreach (var column in columns)
            {
                var parts = column.Split(':');
                list.Columns.Add(parts[0], parts.Length > 1 ? int.Parse(parts[1]) : 120);
            }
            parent.Controls.Add(list);
            return list;
        }

        static string SelectedId(ListView list)
        {
            return list.SelectedItems.Count == 0 ? null : list.SelectedItems[0].Tag as string;
        }

        /// Refills a list and keeps the same row selected (by id).
        static void FillList(ListView list, IEnumerable<ListViewItem> items)
        {
            var keep = SelectedId(list);
            list.BeginUpdate();
            list.Items.Clear();
            foreach (var item in items)
            {
                list.Items.Add(item);
                if (keep != null && (item.Tag as string) == keep) item.Selected = true;
            }
            list.EndUpdate();
        }

        static ListViewItem Row(string id, params string[] cells)
        {
            var item = new ListViewItem(cells.Length > 0 ? (cells[0] ?? "") : "") { Tag = id };
            for (int i = 1; i < cells.Length; i++) item.SubItems.Add(cells[i] ?? "");
            return item;
        }

        static IEnumerable<Dictionary<string, object>> Items(Dictionary<string, object> data, string key)
        {
            return Json.Arr(data, key).OfType<Dictionary<string, object>>();
        }

        static string When(string iso)
        {
            DateTime when;
            return DateTime.TryParse(iso, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal, out when)
                ? when.ToLocalTime().ToString("MMM d yyyy, h:mm tt") : "";
        }

        static string OneLine(string text, int max)
        {
            text = Regex.Replace(text ?? "", @"\s+", " ").Trim();
            return text.Length > max ? text.Substring(0, max) + "…" : text;
        }

        static string Multi(TextBox box) { return box.Text.Replace("\r\n", "\n"); }
        static string ToBox(string text) { return (text ?? "").Replace("\r\n", "\n").Replace("\n", "\r\n"); }

        bool Confirm(string text, string title)
        {
            return MessageBox.Show(this, text, title, MessageBoxButtons.OKCancel, MessageBoxIcon.Warning) == DialogResult.OK;
        }

        /// Reads a picked file as an upload ({name, base64}), or null if it's too big.
        Dictionary<string, object> FilePayload(string path, long maxBytes, string kind)
        {
            var info = new FileInfo(path);
            if (info.Length > maxBytes)
            {
                MessageBox.Show(this, info.Name + " is " + (info.Length / 1024 / 1024) + " MB. " + kind + " can be up to " + (maxBytes / 1024 / 1024) + " MB.", "Too big");
                return null;
            }
            return new Dictionary<string, object> { { "name", info.Name }, { "base64", Convert.ToBase64String(File.ReadAllBytes(path)) } };
        }

        const string ImageFilter = "Images (*.jpg;*.jpeg;*.png;*.webp;*.gif)|*.jpg;*.jpeg;*.png;*.webp;*.gif";
        const long MaxImage = 11 * 1024 * 1024;

        /// Uploads an image and puts its address into a box (save the form afterwards).
        void UploadImageInto(TextBox target)
        {
            string path;
            using (var dialog = new OpenFileDialog { Filter = ImageFilter, Title = "Choose an image" })
            {
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                path = dialog.FileName;
            }
            var file = FilePayload(path, MaxImage, "Images");
            if (file == null) return;
            AdminRun("Uploading " + Path.GetFileName(path), new Dictionary<string, object> { { "action", "image.upload" }, { "file", file } }, delegate (Dictionary<string, object> result)
            {
                target.Text = Json.Str(result, "url") ?? "";
                Log("Uploaded. Press Save to use it.");
            });
        }

        // ============================================================ Profile

        static readonly string[][] ProfileFields =
        {
            new[] { "displayName", "Name", "text", "" },
            new[] { "headline", "Headline", "text", "" },
            new[] { "bio", "Bio", "multi", "" },
            new[] { "avatarUrl", "Avatar", "image", "" },
            new[] { "bannerUrl", "Banner", "image", "" },
            new[] { "accentColor", "Accent colour", "color", "" },
            new[] { "interests", "Interests", "text", "" },
            new[] { "setupDetails", "My setup", "multi", "" },
            new[] { "setupImageUrl", "Setup photo", "image", "" },
            new[] { "setupLoads", "Idle gauges", "text", "Three percentages shown when your PC isn't reporting, like 42, 58, 61" },
            new[] { "currentGameImageUrl", "Game picture", "image", "" },
            new[] { "nowPlayingTitle", "Fallback song", "text", "Shown when Spotify has nothing" },
            new[] { "nowPlayingArtist", "Fallback artist", "text", "" },
            new[] { "nowPlayingArtworkUrl", "Fallback cover", "image", "" },
            new[] { "nowPlayingUrl", "Fallback song link", "text", "https://…" },
            new[] { "musicFavorites", "Favourite music", "multi", "" },
            new[] { "gamingFavorites", "Favourite games", "multi", "" },
            new[] { "gameProcesses", "Game list", "multi", "One game per line: game.exe | Title | cover image (title and cover optional)" },
            new[] { "trackedApps", "Open-apps list", "multi", "One app per line: app.exe | Label. Only these apps are ever shown." },
        };

        readonly Dictionary<string, TextBox> profileBoxes = new Dictionary<string, TextBox>();
        ComboBox profileBackground;
        CheckBox profileGlow;
        Label spotifyState, trackState, profileNote;
        TextBox trackTitle;

        void BuildProfilePage(Panel page)
        {
            var scroll = new Panel { Location = new Point(0, 0), Size = new Size(780, 584), AutoScroll = true, BackColor = Ui.Back };
            page.Controls.Add(scroll);
            int w = ContentWidth - 20, field = 150, y = 34;

            var card = AddCard(scroll, 20, 0, w, 100, "Profile");
            foreach (var spec in ProfileFields)
            {
                var key = spec[0];
                AddLabel(card, spec[1], 12, y + 4, Ui.Muted, Ui.Small);
                TextBox box;
                if (spec[2] == "multi")
                {
                    box = AddMultiline(card, field, y, w - field - 12, 66);
                    y += 72;
                }
                else
                {
                    int width = w - field - 12 - (spec[2] == "image" || spec[2] == "color" ? 90 : 0);
                    box = AddText(card, field, y, width, null);
                    if (spec[2] == "image")
                    {
                        var target = box;
                        AddSmallButton(card, "Upload…", field + width + 8, y, 82, delegate { UploadImageInto(target); });
                    }
                    if (spec[2] == "color")
                    {
                        var target = box;
                        AddSmallButton(card, "Pick…", field + width + 8, y, 82, delegate { PickColorInto(target); });
                    }
                    y += 32;
                }
                if (spec[3].Length > 0) { AddLabel(card, spec[3], field, y - 4, Ui.Muted, Ui.Small); y += 16; }
                profileBoxes[key] = box;
            }
            AddLabel(card, "Background", 12, y + 4, Ui.Muted, Ui.Small);
            profileBackground = AddCombo(card, field, y, 170, new string[0]);
            profileGlow = AddCheck(card, "Glow", field + 190, y + 2, delegate { });
            y += 40;
            profileNote = AddLabel(card, "", 12, y + 6, Ui.Muted, Ui.Small);
            AddButton(card, "Save profile", w - 140, y, 128, delegate { SaveFullProfile(); }, true);
            card.Height = y + 44;

            y = card.Bottom + 12;
            var connections = AddCard(scroll, 20, y, w, 110, "Connections");
            spotifyState = AddLabel(connections, "Spotify: …", 12, 34, Ui.Text, Ui.Body);
            AddSmallButton(connections, "Connect Spotify", 12, 66, 130, delegate { Connect("spotify"); });
            AddSmallButton(connections, "Disconnect Spotify", 150, 66, 140, delegate
            {
                if (Confirm("Disconnect Spotify? The site stops showing what you're playing until you connect it again.", "Spotify"))
                    AdminRun("Disconnecting Spotify", new Dictionary<string, object> { { "action", "spotify.disconnect" } }, delegate { Log("Spotify disconnected."); });
            });
            AddSmallButton(connections, "Connect Discord", 300, 66, 130, delegate { Connect("discord"); });
            AddLabel(connections, "Connecting opens your browser to sign in with that service.", 440, 70, Ui.Muted, Ui.Small);

            y = connections.Bottom + 12;
            var music = AddCard(scroll, 20, y, w, 116, "Background music (plays after a visitor's first click)");
            trackState = AddLabel(music, "No track.", 12, 34, Ui.Text, Ui.Body);
            AddLabel(music, "Label", 12, 70, Ui.Muted, Ui.Small);
            trackTitle = AddText(music, 60, 66, 260, "Shown next to the pause button");
            trackTitle.MaxLength = 80;
            AddSmallButton(music, "Upload MP3…", 330, 66, 110, delegate { UploadTrack(); });
            AddSmallButton(music, "Save label", 448, 66, 100, delegate
            {
                AdminRun("Saving the track label", new Dictionary<string, object> { { "action", "track.save" }, { "title", trackTitle.Text.Trim() } }, delegate { Log("Track label saved."); });
            });
            AddSmallButton(music, "Remove", 556, 66, 90, delegate
            {
                if (Confirm("Remove the background music from the site?", "Background music"))
                    AdminRun("Removing the track", new Dictionary<string, object> { { "action", "track.remove" } }, delegate { Log("Background music removed."); });
            });

            scroll.Controls.Add(new Panel { Location = new Point(20, music.Bottom + 10), Size = new Size(1, 10) });
        }

        void PickColorInto(TextBox target)
        {
            using (var dialog = new ColorDialog { FullOpen = true })
            {
                try { dialog.Color = ColorTranslator.FromHtml(target.Text.Trim()); } catch { }
                if (dialog.ShowDialog(this) == DialogResult.OK)
                    target.Text = "#" + dialog.Color.R.ToString("x2") + dialog.Color.G.ToString("x2") + dialog.Color.B.ToString("x2");
            }
        }

        void RenderProfile()
        {
            if (admin == null) return;
            foreach (var pair in profileBoxes)
            {
                if (pair.Value.Focused) continue;
                pair.Value.Text = ToBox(Json.Str(admin, pair.Key));
            }
            profileBackground.Items.Clear();
            foreach (var bg in Items(admin, "backgrounds")) profileBackground.Items.Add(Json.Str(bg, "id"));
            profileBackground.SelectedItem = Json.Str(admin, "backgroundStyle");
            settingUp = true;
            profileGlow.Checked = Json.Bool(admin, "glow");
            settingUp = false;

            var connected = Json.Str(admin, "spotifyConnectedAt");
            spotifyState.Text = !Json.Bool(admin, "spotifyConfigured") ? "Spotify: not set up on the site (SPOTIFY_CLIENT_ID in .env)."
                : connected != null ? "Spotify: connected since " + When(connected) + "." : "Spotify: not connected.";
            var track = Json.Str(admin, "backgroundTrackUrl");
            trackState.Text = track == null ? "No background music." : "Playing: " + (Json.Str(admin, "backgroundTrackTitle") ?? Path.GetFileName(track));
            if (!trackTitle.Focused) trackTitle.Text = Json.Str(admin, "backgroundTrackTitle") ?? "";
            profileNote.Text = "Loaded " + DateTime.Now.ToString("h:mm tt") + ".";
        }

        void SaveFullProfile()
        {
            if (admin == null) { LoadAdmin(); return; }
            var profile = new Dictionary<string, object>();
            foreach (var spec in ProfileFields)
                profile[spec[0]] = spec[2] == "multi" ? Multi(profileBoxes[spec[0]]) : profileBoxes[spec[0]].Text.Trim();
            profile["backgroundStyle"] = profileBackground.SelectedItem != null ? profileBackground.SelectedItem.ToString() : Json.Str(admin, "backgroundStyle");
            profile["glow"] = profileGlow.Checked;
            AdminRun("Saving the profile", new Dictionary<string, object> { { "action", "profile.save" }, { "profile", profile } }, delegate
            {
                Log("Profile saved. It's live on the site.");
                designLoaded = false;
            });
        }

        void Connect(string service)
        {
            AdminRun(null, new Dictionary<string, object> { { "action", service + ".connect" } }, delegate (Dictionary<string, object> result)
            {
                var url = Json.Str(result, "url");
                if (url != null) { Open(url); Log("Opened your browser to connect " + service + ". Come back here when it says it's done."); }
            });
        }

        void UploadTrack()
        {
            string path;
            using (var dialog = new OpenFileDialog { Filter = "MP3 (*.mp3)|*.mp3", Title = "Choose the background track" })
            {
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                path = dialog.FileName;
            }
            var file = FilePayload(path, MaxImage, "Tracks");
            if (file == null) return;
            var title = trackTitle.Text.Trim();
            if (title.Length == 0) title = Path.GetFileNameWithoutExtension(path);
            AdminRun("Uploading " + Path.GetFileName(path), new Dictionary<string, object> { { "action", "track.save" }, { "title", title }, { "file", file } }, delegate { Log("Background music updated."); });
        }

        // ============================================================== Links

        ListView linkList;
        ComboBox linkPlatform;
        TextBox linkLabel, linkUrl;
        CheckBox linkVisible;
        Label linkHint;
        string editingLink;
        readonly List<string[]> platforms = new List<string[]>();

        void BuildLinksPage(Panel page)
        {
            linkList = AddList(page, 20, 0, ContentWidth, 330, "Platform:120", "Label:150", "Address:330", "Shown:60", "Clicks:60");
            linkList.SelectedIndexChanged += delegate { EditLink(SelectedId(linkList)); };

            var card = AddCard(page, 20, 342, ContentWidth, 190, "Link");
            AddLabel(card, "Platform", 12, 38, Ui.Muted, Ui.Small);
            linkPlatform = AddCombo(card, 100, 34, 200, new string[0]);
            linkPlatform.SelectedIndexChanged += delegate
            {
                int i = linkPlatform.SelectedIndex;
                linkHint.Text = i >= 0 && i < platforms.Count ? "e.g. " + platforms[i][2] : "";
            };
            linkVisible = AddCheck(card, "Show on the site", 320, 36, delegate { });
            AddLabel(card, "Label", 12, 72, Ui.Muted, Ui.Small);
            linkLabel = AddText(card, 100, 68, 300, "Optional: defaults to the platform's name");
            linkLabel.MaxLength = 40;
            AddLabel(card, "Address", 12, 106, Ui.Muted, Ui.Small);
            linkUrl = AddText(card, 100, 102, ContentWidth - 116, null);
            linkHint = AddLabel(card, "", 100, 130, Ui.Muted, Ui.Small);
            AddButton(card, "Save link", ContentWidth - 132, 148, 120, delegate { SaveLink(); }, true);
            AddSmallButton(card, "New link", 12, 152, 90, delegate { linkList.SelectedItems.Clear(); EditLink(null); linkUrl.Focus(); });
            AddSmallButton(card, "Delete", 108, 152, 80, delegate { DeleteItem(linkList, "link.delete", "link"); });
            AddSmallButton(card, "▲ Up", 194, 152, 70, delegate { MoveItem(linkList, "link.move", "up"); });
            AddSmallButton(card, "▼ Down", 270, 152, 70, delegate { MoveItem(linkList, "link.move", "down"); });
            EditLink(null);
        }

        void RenderLinks()
        {
            platforms.Clear();
            foreach (var p in Items(admin, "platforms")) platforms.Add(new[] { Json.Str(p, "id"), Json.Str(p, "label"), Json.Str(p, "placeholder") });
            var keep = linkPlatform.SelectedIndex;
            linkPlatform.Items.Clear();
            foreach (var p in platforms) linkPlatform.Items.Add(p[1]);
            if (keep >= 0 && keep < platforms.Count) linkPlatform.SelectedIndex = keep;

            FillList(linkList, Items(admin, "links").Select(l => Row(Json.Str(l, "id"),
                PlatformLabel(Json.Str(l, "platform")), Json.Str(l, "label"), Json.Str(l, "url"),
                Json.Bool(l, "visible") ? "yes" : "hidden", Json.Num(l, "clicks").ToString())));
            if (editingLink == null && linkPlatform.SelectedIndex < 0 && platforms.Count > 0) linkPlatform.SelectedIndex = 0;
        }

        string PlatformLabel(string id)
        {
            var match = platforms.FirstOrDefault(p => p[0] == id);
            return match != null ? match[1] : id;
        }

        void EditLink(string id)
        {
            editingLink = id;
            var link = id == null ? null : Items(admin, "links").FirstOrDefault(l => Json.Str(l, "id") == id);
            if (link == null)
            {
                editingLink = null;
                linkLabel.Text = linkUrl.Text = "";
                linkVisible.Checked = true;
                return;
            }
            linkPlatform.SelectedIndex = platforms.FindIndex(p => p[0] == Json.Str(link, "platform"));
            linkLabel.Text = Json.Str(link, "label") ?? "";
            linkUrl.Text = Json.Str(link, "url") ?? "";
            linkVisible.Checked = Json.Bool(link, "visible");
        }

        void SaveLink()
        {
            int i = linkPlatform.SelectedIndex;
            if (i < 0 || i >= platforms.Count) { MessageBox.Show(this, "Pick a platform first.", "Link"); return; }
            var link = new Dictionary<string, object>
            {
                { "id", editingLink }, { "platform", platforms[i][0] }, { "label", linkLabel.Text.Trim() },
                { "url", linkUrl.Text.Trim() }, { "visible", linkVisible.Checked },
            };
            AdminRun(editingLink == null ? "Adding the link" : "Saving the link", new Dictionary<string, object> { { "action", "link.save" }, { "link", link } }, delegate
            {
                Log(editingLink == null ? "Link added." : "Link saved.");
            });
        }

        void DeleteItem(ListView list, string action, string what)
        {
            var id = SelectedId(list);
            if (id == null) { MessageBox.Show(this, "Select a " + what + " first.", "Delete"); return; }
            if (!Confirm("Delete this " + what + "? This can't be undone.", "Delete " + what)) return;
            AdminRun("Deleting the " + what, new Dictionary<string, object> { { "action", action }, { "id", id } }, delegate { Log("Deleted the " + what + "."); });
        }

        void MoveItem(ListView list, string action, string direction)
        {
            var id = SelectedId(list);
            if (id == null) return;
            AdminRun(null, new Dictionary<string, object> { { "action", action }, { "id", id }, { "direction", direction } }, null);
        }

        // ============================================================= Photos

        ListView photoList;
        TextBox photoUrl, photoCaption, photoAlt;
        CheckBox photoVisible;

        void BuildPhotosPage(Panel page)
        {
            AddButton(page, "Upload photos…", 20, 0, 160, delegate { UploadPhotos(); }, true);
            AddLabel(page, "Photos show on the photo wall below your dashboard, in this order.", 192, 8, Ui.Muted, Ui.Small);
            photoList = AddList(page, 20, 42, ContentWidth, 300, "Caption:220", "Alt text:200", "Shown:60", "Image:250");
            photoList.SelectedIndexChanged += delegate { EditPhoto(SelectedId(photoList)); };

            var card = AddCard(page, 20, 354, ContentWidth, 200, "Photo");
            AddLabel(card, "Caption", 12, 38, Ui.Muted, Ui.Small);
            photoCaption = AddText(card, 100, 34, ContentWidth - 116, null);
            photoCaption.MaxLength = 120;
            AddLabel(card, "Alt text", 12, 72, Ui.Muted, Ui.Small);
            photoAlt = AddText(card, 100, 68, ContentWidth - 116, "Describes the photo for screen readers");
            photoAlt.MaxLength = 160;
            AddLabel(card, "Image", 12, 106, Ui.Muted, Ui.Small);
            photoUrl = AddText(card, 100, 102, ContentWidth - 290, null);
            AddSmallButton(card, "Replace…", ContentWidth - 182, 102, 82, delegate { UploadImageInto(photoUrl); });
            AddSmallButton(card, "View", ContentWidth - 94, 102, 82, delegate { if (photoUrl.Text.Trim().Length > 0) OpenSite(photoUrl.Text.Trim()); });
            photoVisible = AddCheck(card, "Show on the site", 100, 136, delegate { });
            AddButton(card, "Save photo", ContentWidth - 132, 156, 120, delegate { SavePhoto(); }, true);
            AddSmallButton(card, "Delete", 12, 162, 80, delegate { DeleteItem(photoList, "photo.delete", "photo"); });
            AddSmallButton(card, "▲ Up", 98, 162, 70, delegate { MoveItem(photoList, "photo.move", "up"); });
            AddSmallButton(card, "▼ Down", 174, 162, 70, delegate { MoveItem(photoList, "photo.move", "down"); });
        }

        void RenderPhotos()
        {
            FillList(photoList, Items(admin, "galleryPhotos").Select(p => Row(Json.Str(p, "id"),
                Json.Str(p, "caption") ?? "(no caption)", Json.Str(p, "alt"), Json.Bool(p, "visible") ? "yes" : "hidden", Json.Str(p, "imageUrl"))));
        }

        void EditPhoto(string id)
        {
            var photo = id == null ? null : Items(admin, "galleryPhotos").FirstOrDefault(p => Json.Str(p, "id") == id);
            photoCaption.Text = photo == null ? "" : Json.Str(photo, "caption") ?? "";
            photoAlt.Text = photo == null ? "" : Json.Str(photo, "alt") ?? "";
            photoUrl.Text = photo == null ? "" : Json.Str(photo, "imageUrl") ?? "";
            photoVisible.Checked = photo == null || Json.Bool(photo, "visible");
        }

        void SavePhoto()
        {
            var id = SelectedId(photoList);
            if (id == null) { MessageBox.Show(this, "Select a photo first, or use Upload photos… to add new ones.", "Photo"); return; }
            var photo = new Dictionary<string, object>
            {
                { "id", id }, { "imageUrl", photoUrl.Text.Trim() }, { "caption", photoCaption.Text.Trim() },
                { "alt", photoAlt.Text.Trim() }, { "visible", photoVisible.Checked },
            };
            AdminRun("Saving the photo", new Dictionary<string, object> { { "action", "photo.save" }, { "photo", photo } }, delegate { Log("Photo saved."); });
        }

        void UploadPhotos()
        {
            string[] files;
            using (var dialog = new OpenFileDialog { Filter = ImageFilter, Multiselect = true, Title = "Choose photos for the photo wall" })
            {
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                files = dialog.FileNames;
            }
            Log("Uploading " + files.Length + " photo" + (files.Length == 1 ? "" : "s") + "…");
            ThreadPool.QueueUserWorkItem(delegate
            {
                int done = 0;
                foreach (var path in files)
                {
                    try
                    {
                        if (new FileInfo(path).Length > MaxImage) { Log(Path.GetFileName(path) + " is over 11 MB; skipped."); continue; }
                        var result = api.Admin(new Dictionary<string, object>
                        {
                            { "action", "photo.upload" },
                            { "file", new Dictionary<string, object> { { "name", Path.GetFileName(path) }, { "base64", Convert.ToBase64String(File.ReadAllBytes(path)) } } },
                            { "caption", "" }, { "alt", "" }, { "visible", true },
                        }, 180000);
                        if (result != null && Json.Bool(result, "ok")) done++;
                        else Log(Path.GetFileName(path) + ": " + (result != null ? Json.Str(result, "error") : api.LastError));
                    }
                    catch (Exception error) { Log(Path.GetFileName(path) + ": " + error.Message); }
                }
                Log("Uploaded " + done + " of " + files.Length + " photos.");
                BeginInvoke(new Action(LoadAdmin));
            });
        }

        // ============================================================== Posts

        ListView postList;
        TextBox postBody;
        Label postCount;

        void BuildPostsPage(Panel page)
        {
            var card = AddCard(page, 20, 0, ContentWidth, 150, "New status post (shows in the status log and the RSS feed)");
            postBody = AddMultiline(card, 12, 32, ContentWidth - 24, 70);
            postBody.MaxLength = 500;
            postCount = AddLabel(card, "0 / 500", 12, 112, Ui.Muted, Ui.Small);
            postBody.TextChanged += delegate { postCount.Text = postBody.TextLength + " / 500"; };
            AddButton(card, "Post", ContentWidth - 112, 108, 100, delegate
            {
                var text = Multi(postBody).Trim();
                if (text.Length == 0) { MessageBox.Show(this, "Write something first.", "Post"); return; }
                AdminRun("Posting", new Dictionary<string, object> { { "action", "post.create" }, { "body", text } }, delegate
                {
                    postBody.Text = "";
                    Log("Posted.");
                });
            }, true);

            postList = AddList(page, 20, 162, ContentWidth, 410, "When:160", "Post:570");
            AddSmallButton(page, "Delete post", 20, 580, 110, delegate { DeleteItem(postList, "post.delete", "post"); });
        }

        void RenderPosts()
        {
            FillList(postList, Items(admin, "posts").Select(p => Row(Json.Str(p, "id"), When(Json.Str(p, "createdAt")), OneLine(Json.Str(p, "body"), 140))));
        }

        // ========================================================== Guestbook

        ListView guestList;
        TextBox guestMessage;

        void BuildGuestbookPage(Panel page)
        {
            AddLabel(page, "Messages are published straight away. Hide anything you don't want on the site; held ones wait for you.", 20, 4, Ui.Muted, Ui.Small);
            guestList = AddList(page, 20, 28, ContentWidth, 400, "When:150", "Name:130", "Message:300", "Status:110", "Likes:50");
            guestList.SelectedIndexChanged += delegate
            {
                var entry = GuestEntry(SelectedId(guestList));
                guestMessage.Text = entry == null ? "" : Json.Str(entry, "name") + ":\r\n" + ToBox(Json.Str(entry, "message"));
            };
            guestMessage = new TextBox
            {
                Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Vertical, BackColor = Ui.Panel, ForeColor = Ui.Text,
                BorderStyle = BorderStyle.FixedSingle, Location = new Point(20, 436), Size = new Size(ContentWidth, 100),
            };
            page.Controls.Add(guestMessage);
            AddButton(page, "Show on site", 20, 546, 130, delegate { SetGuestVisible(true); }, true);
            AddButton(page, "Hide", 158, 546, 100, delegate { SetGuestVisible(false); }, false);
            AddButton(page, "Delete", 266, 546, 100, delegate
            {
                var entry = GuestEntry(SelectedId(guestList));
                if (entry == null) return;
                var name = Json.Str(entry, "name");
                if (Confirm("Delete the message from " + name + "? This can't be undone.", "Delete message"))
                    RunApi("Deleting the message", new Dictionary<string, object> { { "action", "guestbook.delete" }, { "id", Json.Str(entry, "id") } }, delegate { Log("Deleted the message from " + name + "."); });
            }, false);
        }

        Dictionary<string, object> GuestEntry(string id)
        {
            return id == null ? null : Items(admin, "guestbookEntries").FirstOrDefault(g => Json.Str(g, "id") == id);
        }

        void RenderGuestbook()
        {
            FillList(guestList, Items(admin, "guestbookEntries").Select(g =>
            {
                var reason = Json.Str(g, "heldReason");
                var status = Json.Bool(g, "approved") ? "shown" : reason != null ? "held: " + reason : "hidden";
                var row = Row(Json.Str(g, "id"), When(Json.Str(g, "createdAt")), Json.Str(g, "name"), OneLine(Json.Str(g, "message"), 90), status, Json.Num(g, "likes").ToString());
                if (!Json.Bool(g, "approved")) row.ForeColor = reason != null ? Ui.Amber : Ui.Muted;
                return row;
            }));
        }

        void SetGuestVisible(bool visible)
        {
            var id = SelectedId(guestList);
            if (id == null) { MessageBox.Show(this, "Select a message first.", "Guestbook"); return; }
            AdminRun(null, new Dictionary<string, object> { { "action", "guestbook.visible" }, { "id", id }, { "visible", visible } }, delegate
            {
                Log(visible ? "Message shown on the site." : "Message hidden.");
            });
        }

        // ============================================================= Movies

        ListView movieGrid;
        ComboBox movieSeason, movieFilter, movieCategory, uploadCategory;
        readonly List<ListViewItem> movieRows = new List<ListViewItem>();
        TextBox movieTitle, movieDescription;
        CheckBox movieVisible;
        Label moviesHeader, uploadState;
        Button uploadButton, uploadFolderButton;
        bool scanningFolder;
        volatile bool uploading, cancelUpload;
        static readonly string[] VideoExtensions = { ".mp4", ".mkv", ".mov", ".avi", ".webm", ".m4v", ".wmv" };

        void BuildMoviesPage(Panel page)
        {
            uploadButton = AddButton(page, "Upload videos…", 20, 0, 124, delegate { UploadVideos(false); }, true);
            uploadFolderButton = AddButton(page, "Upload folder…", 152, 0, 124, delegate { UploadVideos(true); }, false);
            uploadCategory = AddCombo(page, 285, 3, 156, new[] { "Auto category" });
            uploadCategory.AccessibleName = "Category for new uploads";
            uploadCategory.SelectedIndex = 0;
            new ToolTip().SetToolTip(uploadCategory, "Choose a category for new uploads, or categorize each video by title.");
            pauseQueue = AddCheck(page, "Pause converting", 451, 6, delegate
            {
                PostSettings(new Dictionary<string, object> { { "videoQueuePaused", pauseQueue.Checked } },
                    pauseQueue.Checked ? "Video queue paused." : "Video queue resumed.");
            });
            moviesHeader = AddLabel(page, "", 587, 8, Ui.Muted, Ui.Small);
            uploadState = AddLabel(page, "", 20, 38, Ui.Text, Ui.Small);
            uploadState.AutoSize = false;
            uploadState.Size = new Size(320, 18);
            uploadState.AutoEllipsis = true;
            movieFilter = AddCombo(page, 349, 34, 161, new[] { "All categories" });
            movieFilter.AccessibleName = "Filter by category";
            movieFilter.SelectedIndex = 0;
            movieFilter.SelectedIndexChanged += delegate { FilterMovies(); };
            movieSeason = AddCombo(page, 518, 34, 242, new[] { "All seasons" });
            movieSeason.AccessibleName = "Filter videos by series and season";
            movieSeason.DropDownWidth = 360;
            movieSeason.SelectedIndex = 0;
            movieSeason.SelectedIndexChanged += delegate { FilterMovies(); };

            movieGrid = AddList(page, 20, 64, ContentWidth, 294, "Title:239", "Category:124", "Status:114", "Size:67", "Length:58", "Shown:55", "Views:48");
            movieGrid.SelectedIndexChanged += delegate { EditMovie(SelectedId(movieGrid)); };

            var card = AddCard(page, 20, 366, ContentWidth, 216, "Video");
            AddLabel(card, "Title", 12, 36, Ui.Muted, Ui.Small);
            movieTitle = AddText(card, 100, 32, ContentWidth - 116, null);
            movieTitle.MaxLength = 120;
            AddLabel(card, "Description", 12, 68, Ui.Muted, Ui.Small);
            movieDescription = AddMultiline(card, 100, 64, ContentWidth - 116, 48);
            movieDescription.MaxLength = 1000;
            AddLabel(card, "Category", 12, 128, Ui.Muted, Ui.Small);
            movieCategory = AddCombo(card, 100, 124, 195, new[] { "Auto category" });
            movieCategory.AccessibleName = "Selected video category";
            movieCategory.SelectedIndex = 0;
            movieVisible = AddCheck(card, "Show on Movies && more", 316, 126, delegate { });
            AddButton(card, "Save", ContentWidth - 112, 166, 100, delegate { SaveMovie(); }, true);
            int bx = 12, by = 169;
            AddSmallButton(card, "Watch", bx, by, 70, delegate { var id = SelectedId(movieGrid); if (id != null) OpenSite("/movies/" + id); }); bx += 76;
            AddSmallButton(card, "Retry", bx, by, 70, delegate
            {
                var id = SelectedId(movieGrid);
                if (id != null) AdminRun("Retrying", new Dictionary<string, object> { { "action", "video.retry" }, { "id", id } }, delegate { Log("Queued again."); });
            }); bx += 76;
            AddSmallButton(card, "Cancel converting", bx, by, 130, delegate
            {
                var id = SelectedId(movieGrid);
                if (id != null && Confirm("Stop converting this video? It's marked failed; you can retry it later.", "Cancel"))
                    RunApi("Cancelling", new Dictionary<string, object> { { "action", "videos.cancel" }, { "id", id } }, delegate { Log("Cancelled."); });
            }); bx += 136;
            AddSmallButton(card, "Delete", bx, by, 70, delegate { DeleteItem(movieGrid, "video.delete", "video (and its file)"); });
        }

        static void UpdateMovieChoices(ComboBox combo, string first, string[] options)
        {
            var choices = new[] { first }.Concat(options).ToArray();
            if (combo.Items.Cast<string>().SequenceEqual(choices)) return;
            int selected = Math.Max(0, Array.IndexOf(choices, combo.Text));
            combo.Items.Clear();
            combo.Items.AddRange(choices);
            combo.SelectedIndex = selected;
        }

        static string SizeText(string bytes)
        {
            double value;
            if (!double.TryParse(bytes, NumberStyles.Any, CultureInfo.InvariantCulture, out value)) return "";
            return value >= 1073741824 ? (value / 1073741824).ToString("0.0") + " GB" : (value / 1048576).ToString("0") + " MB";
        }

        static string LengthText(long seconds)
        {
            if (seconds <= 0) return "";
            return seconds >= 3600 ? (seconds / 3600) + ":" + (seconds % 3600 / 60).ToString("00") + "h" : (seconds / 60) + " min";
        }

        static string MovieStatus(Dictionary<string, object> v)
        {
            var status = Json.Str(v, "status");
            switch (status)
            {
                case "ready": return "ready";
                case "processing": return "converting " + Json.Num(v, "progress") + "%";
                case "failed": return "failed";
                default: return status;
            }
        }

        class EpisodeInfo
        {
            public string Series, Name;
            public int Season, Number;
            public string Group { get { return Series + " · Season " + Season; } }
            public string Title
            {
                get
                {
                    string code = string.Format(CultureInfo.InvariantCulture, "S{0:00}E{1:00}", Season, Number);
                    string title = OneLine(Series, 90) + " · " + code + (Name.Length == 0 ? "" : " · " + Name);
                    return title.Length > 120 ? title.Substring(0, 119) + "…" : title;
                }
            }
        }

        static EpisodeInfo ParseEpisode(string path)
        {
            if (string.IsNullOrWhiteSpace(path)) return null;
            string stem = Path.GetFileNameWithoutExtension(path);
            var match = Regex.Match(stem, @"^(.+?)[ ._\-]+S([0-9]{1,2})E([0-9]{1,3})(?:[ ._\-]+(.*))?$", RegexOptions.IgnoreCase);
            if (!match.Success) return null;
            string series = Regex.Replace(match.Groups[1].Value, @"[._\s]+", " ").Trim();
            // Some seasons omit the series premiere year.
            series = Regex.Replace(series, @"\s+\((?:19|20)\d{2}\)$", "").Trim();
            if (series.Length == 0) return null;
            string name = Regex.Replace(match.Groups[4].Value.Replace("...", "…"), @"(?:^|[ ._\-]+)[(\[]?(?:\d{3,4}[pi]|4K|WEB[- .]?DL|BluRay|HDTV|x26[45])\b.*$", "", RegexOptions.IgnoreCase);
            name = Regex.Replace(name, @"[._\s]+", " ").Trim();
            return new EpisodeInfo {
                Series = series, Season = int.Parse(match.Groups[2].Value, CultureInfo.InvariantCulture),
                Number = int.Parse(match.Groups[3].Value, CultureInfo.InvariantCulture), Name = name
            };
        }

        void FilterMovies()
        {
            if (movieFilter.SelectedIndex < 0 || movieSeason.SelectedIndex < 0) return;
            FillList(movieGrid, movieRows.Where(row =>
                (movieFilter.SelectedIndex == 0 || row.SubItems[1].Text == movieFilter.Text) &&
                (movieSeason.SelectedIndex == 0 || string.Equals(row.Name, movieSeason.Text, StringComparison.OrdinalIgnoreCase))));
            if (movieGrid.SelectedItems.Count == 0) EditMovie(null);
        }

        void RenderMovieList()
        {
            var categories = Json.Arr(admin, "movieCategories").OfType<string>().ToArray();
            UpdateMovieChoices(uploadCategory, "Auto category", categories);
            UpdateMovieChoices(movieCategory, "Auto category", categories);
            UpdateMovieChoices(movieFilter, "All categories", categories);
            // Keep standalone films newest first and sort episodes numerically.
            var sorted = Items(admin, "videos").Select(v => new { Video = v, Episode = ParseEpisode(Json.Str(v, "originalName")) })
                .OrderBy(r => r.Episode == null ? 1 : 0)
                .ThenBy(r => r.Episode == null ? "" : r.Episode.Series, StringComparer.OrdinalIgnoreCase)
                .ThenBy(r => r.Episode == null ? 0 : r.Episode.Season)
                .ThenBy(r => r.Episode == null ? 0 : r.Episode.Number);
            movieRows.Clear();
            foreach (var item in sorted)
            {
                var v = item.Video;
                var row = Row(Json.Str(v, "id"), Json.Str(v, "title"), Json.Str(v, "displayCategory"), MovieStatus(v), SizeText(Json.Str(v, "sizeBytes")),
                    LengthText(Json.Num(v, "durationSec")), Json.Bool(v, "visible") ? "yes" : "hidden", Json.Num(v, "views").ToString());
                if (item.Episode != null) row.Name = item.Episode.Group;
                if (Json.Str(v, "status") == "failed") row.ForeColor = Ui.Red;
                else if (Json.Str(v, "status") != "ready") row.ForeColor = Ui.Amber;
                movieRows.Add(row);
            }
            var seasons = movieRows.Select(r => r.Name).Where(s => s.Length > 0)
                .Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
            UpdateMovieChoices(movieSeason, "All seasons", seasons);
            FilterMovies();
        }

        void EditMovie(string id)
        {
            var video = id == null ? null : Items(admin, "videos").FirstOrDefault(v => Json.Str(v, "id") == id);
            movieTitle.Text = video == null ? "" : Json.Str(video, "title") ?? "";
            movieDescription.Text = video == null ? "" : ToBox(Json.Str(video, "description"));
            movieVisible.Checked = video == null || Json.Bool(video, "visible");
            movieCategory.SelectedIndex = video == null ? 0 : Math.Max(0, movieCategory.Items.IndexOf(Json.Str(video, "category") ?? ""));
            if (!uploading && video != null && Json.Str(video, "status") == "failed") uploadState.Text = "Failed: " + (Json.Str(video, "error") ?? "unknown error");
        }

        void SaveMovie()
        {
            var id = SelectedId(movieGrid);
            if (id == null) { MessageBox.Show(this, "Select a video first.", "Movies"); return; }
            var video = new Dictionary<string, object>
            {
                { "id", id }, { "title", movieTitle.Text.Trim() }, { "description", Multi(movieDescription).Trim() },
                { "visible", movieVisible.Checked }, { "category", movieCategory.SelectedIndex > 0 ? movieCategory.Text : null },
            };
            AdminRun("Saving the video", new Dictionary<string, object> { { "action", "video.save" }, { "video", video } }, delegate { Log("Video saved."); });
        }

        /// Called with each site snapshot: queue counts, and a reload when a conversion moves on.
        void RenderQueue(object[] videos, Dictionary<string, object> queue)
        {
            moviesHeader.Text = Json.Num(queue, "converting") + " converting · " + Json.Num(queue, "waiting") + " waiting" + (Json.Bool(queue, "paused") ? " · paused" : "");
            var signature = string.Join(";", videos.Select(v =>
            {
                var d = v as Dictionary<string, object>;
                return Json.Str(d, "id") + Json.Str(d, "status") + Json.Num(d, "progress");
            }).ToArray());
            if (signature == movieSignature) return;
            movieSignature = signature;
            if (currentTab == "Movies" && !uploading) LoadAdmin();
        }

        /// "Barbie.In.A.Mermaid.Tale.2010.1080p.WEBRip" → "Barbie In A Mermaid Tale (2010)".
        static string TitleFromFile(string path)
        {
            var episode = ParseEpisode(path);
            if (episode != null) return episode.Title;
            var name = Regex.Replace(Path.GetFileNameWithoutExtension(path), @"[._]+", " ").Trim();
            var year = Regex.Match(name, @"^(.+?)\s*[\(\[]?\b((19|20)\d{2})\b[\)\]]?");
            if (year.Success && year.Groups[1].Value.Trim().Length > 0) name = year.Groups[1].Value.Trim() + " (" + year.Groups[2].Value + ")";
            name = Regex.Replace(name, @"\s+", " ");
            return name.Length > 120 ? name.Substring(0, 120) : name;
        }

        // Walk one directory at a time so a locked subfolder doesn't spoil the batch.
        // Don't follow junctions or links out of the selected tree.
        static string[] FindFolderVideos(string root, Func<bool> cancelled, out int skipped)
        {
            skipped = 0;
            var videos = new List<string>();
            var folders = new Stack<DirectoryInfo>();
            folders.Push(new DirectoryInfo(root));
            while (folders.Count > 0 && !cancelled())
            {
                var folder = folders.Pop();
                try
                {
                    foreach (var entry in folder.EnumerateFileSystemInfos())
                    {
                        if (cancelled()) break;
                        if ((entry.Attributes & (FileAttributes.Hidden | FileAttributes.System | FileAttributes.ReparsePoint)) != 0) continue;
                        var subfolder = entry as DirectoryInfo;
                        if (subfolder != null) folders.Push(subfolder);
                        else if (VideoExtensions.Contains(entry.Extension, StringComparer.OrdinalIgnoreCase))
                        {
                            var size = ((FileInfo)entry).Length;
                            // Match the site's videoUploadSchema.
                            if (size > 0 && size <= 60L * 1024 * 1024 * 1024) videos.Add(entry.FullName);
                            else skipped++;
                        }
                    }
                }
                catch (UnauthorizedAccessException) { skipped++; }
                catch (IOException) { skipped++; }
            }
            if (cancelled()) return new string[0];
            videos.Sort(StringComparer.OrdinalIgnoreCase);
            return videos.ToArray();
        }

        async void UploadVideos(bool fromFolder)
        {
            if (uploading)
            {
                if (scanningFolder || Confirm("Stop uploading? Finished videos will stay.", "Upload")) cancelUpload = true;
                return;
            }

            string folder = null;
            string[] files = null;
            if (fromFolder)
            {
                using (var dialog = new FolderBrowserDialog
                {
                    Description = "Choose a folder of videos. Subfolders are included. You can confirm the count before uploading.",
                    ShowNewFolderButton = false,
                })
                {
                    if (dialog.ShowDialog(this) != DialogResult.OK) return;
                    folder = dialog.SelectedPath;
                }
            }
            else
            {
                var patterns = string.Join(";", VideoExtensions.Select(ext => "*" + ext));
                using (var dialog = new OpenFileDialog
                {
                    Multiselect = true, Title = "Choose videos for Movies & more",
                    Filter = "Videos (" + patterns + ")|" + patterns + "|All files (*.*)|*.*",
                })
                {
                    if (dialog.ShowDialog(this) != DialogResult.OK) return;
                    files = dialog.FileNames;
                }
            }

            string category = uploadCategory.SelectedIndex > 0 ? uploadCategory.Text : null;
            uploading = true;
            cancelUpload = false;
            uploadFolderButton.Enabled = uploadCategory.Enabled = false;
            try
            {
                if (fromFolder)
                {
                    scanningFolder = true;
                    uploadButton.Text = "Stop scan";
                    uploadState.Text = "Looking for videos in this folder and its subfolders…";
                    int skipped = 0;
                    files = await Task.Run(() => FindFolderVideos(folder, () => cancelUpload, out skipped));
                    scanningFolder = false;
                    if (cancelUpload) { uploadState.Text = "Scan stopped. Nothing uploaded."; return; }
                    string note = skipped == 0 ? "" : "\n\nSkipped " + skipped + " items (inaccessible, empty or over 60 GB).";
                    if (files.Length == 0)
                    {
                        uploadState.Text = "No supported videos found.";
                        MessageBox.Show(this, uploadState.Text + "\nSupported formats: " + string.Join(", ", VideoExtensions) + note, "Upload folder");
                        return;
                    }
                    string count = files.Length + (files.Length == 1 ? " video" : " videos");
                    string destination = "Movies & more" + (category == null ? " (auto category)" : " (" + category + ")");
                    uploadState.Text = "Found " + count + ".";
                    if (MessageBox.Show(this, "Upload " + count + " to " + destination + "?\n\n" + folder +
                        "\nIncludes subfolders. Each video will be listed separately." + note, "Upload folder",
                        MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK)
                    {
                        uploadState.Text = "Folder upload canceled. Nothing uploaded.";
                        return;
                    }
                }

                uploadButton.Text = "Stop upload";
                int done = 0;
                await Task.Run(delegate
                {
                    for (int i = 0; i < files.Length && !cancelUpload; i++)
                    {
                        var prefix = files.Length > 1 ? "(" + (i + 1) + "/" + files.Length + ") " : "";
                        SetUploadState(prefix + "Sending " + Path.GetFileName(files[i]) + "…");
                        try { if (UploadVideo(files[i], category, prefix)) done++; }
                        catch (Exception error) { Log(Path.GetFileName(files[i]) + ": " + error.Message); }
                    }
                });
                uploadState.Text = cancelUpload ? "Upload stopped. " + done + " sent." :
                    done + " of " + files.Length + " sent. " + (done == files.Length ? "Videos convert in the background." : "See Logs for details.");
                Log(uploadState.Text);
                LoadAdmin();
            }
            catch (Exception error)
            {
                uploadState.Text = "Upload error: " + error.Message;
                Log(uploadState.Text);
            }
            finally
            {
                uploading = scanningFolder = false;
                uploadButton.Text = "Upload videos…";
                uploadFolderButton.Enabled = uploadCategory.Enabled = true;
            }
        }

        void SetUploadState(string text)
        {
            if (InvokeRequired) { BeginInvoke(new Action<string>(SetUploadState), text); return; }
            uploadState.Text = text;
        }

        /// Sends one file in chunks; resumes after a dropped connection.
        bool UploadVideo(string path, string category, string prefix)
        {
            var info = new FileInfo(path);
            var start = Json.Parse(api.Call("POST", "/api/control/upload", Encoding.UTF8.GetBytes(Json.Write(new Dictionary<string, object>
            {
                { "title", TitleFromFile(path) }, { "description", "" }, { "originalName", info.Name },
                { "size", info.Length }, { "visible", true }, { "category", category },
            })), "application/json", 30000) ?? "");
            if (start == null || !Json.Bool(start, "ok")) { Log(info.Name + ": " + (start != null ? Json.Str(start, "error") : api.LastError)); return false; }
            var id = Json.Str(start, "id");
            int chunk = (int)Math.Max(1024 * 1024, Math.Min(16 * 1024 * 1024, Json.Num(start, "chunkSize")));
            var buffer = new byte[chunk];
            long offset = 0;
            int failures = 0;
            var began = DateTime.Now;

            using (var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                while (offset < info.Length)
                {
                    if (cancelUpload)
                    {
                        AdminRun(null, new Dictionary<string, object> { { "action", "video.delete" }, { "id", id } }, null);
                        return false;
                    }
                    stream.Seek(offset, SeekOrigin.Begin);
                    int read = 0;
                    while (read < chunk)
                    {
                        int n = stream.Read(buffer, read, chunk - read);
                        if (n <= 0) break;
                        read += n;
                    }
                    var body = read == chunk ? buffer : buffer.Take(read).ToArray();
                    var text = api.Call("PUT", "/api/control/upload/" + id + "?offset=" + offset, body, "application/octet-stream", 300000);
                    var result = text == null ? null : Json.Parse(text);
                    if (result != null && Json.Bool(result, "ok"))
                    {
                        offset = Json.Num(result, "received");
                        failures = 0;
                    }
                    else
                    {
                        if (++failures > 5) { Log(info.Name + ": upload failed: " + api.LastError); return false; }
                        Thread.Sleep(3000 * failures);
                        var check = Json.Parse(api.Call("GET", "/api/control/upload/" + id, null, null, 30000) ?? "");
                        if (check != null && Json.Bool(check, "ok")) offset = Json.Num(check, "received");
                    }
                    double seconds = Math.Max(1, (DateTime.Now - began).TotalSeconds);
                    SetUploadState(prefix + info.Name + ": " + (100 * offset / Math.Max(1, info.Length)) + "%  ·  " +
                        (offset / 1048576.0 / seconds).ToString("0.0") + " MB/s");
                }
            }

            var finish = Json.Parse(api.Call("POST", "/api/control/upload/" + id + "/finish", new byte[0], "application/json", 60000) ?? "");
            if (finish == null || !Json.Bool(finish, "ok")) { Log(info.Name + ": " + (finish != null ? Json.Str(finish, "error") : api.LastError)); return false; }
            Log("Uploaded " + info.Name + ".");
            return true;
        }

        // ======================================================== Suggestions

        ListView suggestionList;

        void BuildSuggestionsPage(Panel page)
        {
            AddLabel(page, "What visitors asked for on Movies & more. Repeats count as +1.", 20, 4, Ui.Muted, Ui.Small);
            suggestionList = AddList(page, 20, 28, ContentWidth, 500, "Title:220", "Note:250", "From:100", "Status:80", "+1:40", "When:130");
            int x = 20;
            AddButton(page, "Mark added", x, 540, 120, delegate { SetSuggestion("added"); }, true); x += 128;
            AddButton(page, "Decline", x, 540, 100, delegate { SetSuggestion("declined"); }, false); x += 108;
            AddButton(page, "Reopen", x, 540, 100, delegate { SetSuggestion("open"); }, false); x += 108;
            AddButton(page, "Delete", x, 540, 100, delegate { DeleteItem(suggestionList, "suggestion.delete", "suggestion"); }, false);
        }

        void RenderSuggestions()
        {
            var items = Items(admin, "movieSuggestions").ToList();
            FillList(suggestionList, items.Select(s =>
            {
                var row = Row(Json.Str(s, "id"), Json.Str(s, "title"), OneLine(Json.Str(s, "note"), 80), Json.Str(s, "name"),
                    Json.Str(s, "status"), Json.Num(s, "likes").ToString(), When(Json.Str(s, "createdAt")));
                if (Json.Str(s, "status") != "open") row.ForeColor = Ui.Muted;
                return row;
            }));
            int open = items.Count(s => Json.Str(s, "status") == "open");
            tabButtons["Suggestions"].Text = open > 0 ? "Suggestions (" + open + ")" : "Suggestions";
        }

        void SetSuggestion(string status)
        {
            var id = SelectedId(suggestionList);
            if (id == null) { MessageBox.Show(this, "Select a suggestion first.", "Suggestions"); return; }
            AdminRun(null, new Dictionary<string, object> { { "action", "suggestion.status" }, { "id", id }, { "status", status } }, delegate { Log("Suggestion marked " + status + "."); });
        }
    }
}
