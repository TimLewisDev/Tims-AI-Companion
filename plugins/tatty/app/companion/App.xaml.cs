using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Drawing = System.Drawing;
using Forms = System.Windows.Forms;

namespace TtCompanion
{
    // Tatty's tray app. Reads the window server's server.json (port and token),
    // watches its events, and pops Tatty and the speech bubble up over everything
    // when a question or a reply arrives; tucks them away once nothing waits.
    // Exits when the server stops.
    //
    // Every project has one of these (--project <id>), with a server of its own
    // (servers/<id>.json), its own mutex and wake event, its own panel bounds, and its
    // own Tatty, who wears the project's number. Without --project it
    // is the Hub's: the launcher the projects are picked in, which stays when one is opened and
    // has no Tatty of its own (HasAvatar).
    public partial class App : Application
    {
        private Mutex? single;

        // A dev build: Tatty run from a checkout beside the release (--dev, given by server.py when
        // TATTY_DEV=1). It has its own mutex, wake and quit events, its own taskbar identity, an
        // orange face with a DEV band, and "DEV" in every title, so it can't be taken for the release.
        public static bool Dev;
        private EventWaitHandle? wake, leave;
        private TattyWindow tatty = null!;
        private BubbleWindow bubble = null!;
        private Effects effects = null!;
        private TaskbarProxy proxy = null!;
        private Forms.NotifyIcon tray = null!;
        private Forms.ContextMenuStrip menu = null!;
        private HttpClient http = null!;
        private readonly Sounds sounds = new Sounds();
        private Settings settings = new Settings();
        private readonly DispatcherTimer poll = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        private readonly DispatcherTimer tuck = new DispatcherTimer { Interval = TimeSpan.FromSeconds(10) };
        private readonly HashSet<string> openAsks = new HashSet<string>();
        private string home = "";
        private string project = "";     // the project this is for; "" is the Hub's
        private string projectName = "";
        private int number;               // its place in the Hub's list, from 1: the number he wears
        private int refreshTick;
        private (int Port, string Token) server;
        private int since = -1;
        private int failures;
        private bool polling;
        private bool tattyPlaced;
        // The Hub, the window the projects are launched from, has no Tatty: he is not drawn, not placed, and
        // not on its menu. A project's window has him (wearing its number).
        private bool HasAvatar => project.Length > 0;
        private bool demoPulse; // the pulses, asked for from his menu rather than by a question
        private bool alertWaiting; // something called for the person that they have not opened yet

        // The taskbar perch (PerchWindow): the project's own Tatty, first, under the project's name, and a
        // little Tatty for each running or pinned feature beside him; it stands in for the full-size Tatty,
        // so the perch is there whether or not any feature is. One with a question (or a milestone) pops out
        // full size above it: `calling` names that feature ("" when it is the project's own Tatty who is
        // calling: news no feature on the perch owns; null when nobody is). "" is his place on the perch too.
        // A person can pop any of them out by hand too, and put him back.
        private PerchWindow? perch;
        private readonly List<PerchFeature> perched = new();
        private readonly Dictionary<string, string> perchArt = new();      // feature -> the page's bake of its look
        private readonly Dictionary<string, TattyWindow> popped = new();   // feature -> his Tatty out of the perch
        private readonly HashSet<string> poppedByHand = new();
        private string? calling;
        private readonly Dictionary<string, (string Tag, string Feature)> askFrom = new(); // open question -> its session and feature
        private readonly List<string> askOrder = new();                    // the open questions, oldest first
        private readonly Dictionary<string, DateTime> oopsOf = new();      // session tag -> until when its failed tool shows
        private bool perchStale = true, perchFetching, perchPutAway, perchWorkNews;
        private DateTime perchFetched = DateTime.MinValue, looksAsked = DateTime.MinValue;
        private bool PerchOn => HasAvatar && settings.Perch != "off";

        protected override void OnStartup(StartupEventArgs e)
        {
            base.OnStartup(e);
            Dev = Array.IndexOf(e.Args, "--dev") >= 0;
            if (Array.IndexOf(e.Args, "--pick-folder") >= 0) { PickFolderAndExit(e.Args); return; }
            if (Array.IndexOf(e.Args, "--pick-file") >= 0) { PickFileAndExit(e.Args); return; }
            project = Arg(e.Args, "--project") ?? "";
            single = new Mutex(true, @"Local\tatty-companion" + Suffix, out bool first);
            if (!first) { Shutdown(0); return; }

            // Before any window and before the tray: the exe lives in a folder
            // named after the plugin's version, so without a name of our own the
            // shell would call this a different application after every update
            // and lose the taskbar button's place and history with it.
            Native.NameThisApp(Dev ? "TimsAICompanion.Tatty.Dev" : "TimsAICompanion.Tatty");

            home = Arg(e.Args, "--home") ?? DefaultHome();
            var info = ReadServer(home, project);
            if (info == null) { Shutdown(1); return; }
            Connect(info.Value);
            if (project.Length > 0) ReadProject();

            string dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Tatty", "webview2");
            var face = MakeIcon(); // the one icon, before anything asks for it
            settings = Settings.Load();
            sounds.Enabled = settings.Sound;
            Motion.Chosen = settings.Lively;
            tatty = new TattyWindow();
            bubble = new BubbleWindow(PageUrl(info.Value), dataDir, project.Length > 0 ? $"companion-{project}.json" : "companion.json")
            {
                Slot = Math.Max(number - 1, 0),
            };
            // The confetti, the pulses and the Z's: a click-through window of its
            // own around Tatty, so it can cover more ground than he does without
            // taking any of the desktop out of use.
            effects = new Effects { Enabled = settings.Effects };
            // Z's only while there is a Tatty to see them over: he keeps dozing
            // off while tucked away, which is nobody's business but his.
            tatty.PoseChanged += pose => effects.Sleeping(pose == Pose.Asleep && tatty.IsVisible);
            // The same face in the taskbar, in Alt-Tab and in the tray.
            tatty.Icon = bubble.Icon = WindowIcon();
            if (HasAvatar)
            {
                perch = new PerchWindow(project + (Dev ? ".dev" : "")) { Size = PerchSizeOf(settings.Perch) };
                perch.SetSpot(PerchEdgeOf(settings.PerchEdge), settings.PerchAlong, settings.PerchScreen);
                // dragged somewhere: remembered, and every project's perch follows (TakeChoices)
                perch.Dropped += (e, along, screen) =>
                {
                    settings.PerchEdge = e.ToString().ToLowerInvariant();
                    settings.PerchAlong = along;
                    settings.PerchScreen = screen;
                    settings.Save();
                    StandPoppedAgain();
                };
                // the project's own Tatty on the perch is clicked as he is on the desktop, and has his own menu
                perch.Clicked += name => { if (name.Length == 0) OpenHome(); else OpenFeature(name); };
                perch.RightClicked += name => { if (name.Length == 0) ShowMenu(); else ShowFeatureMenu(name); };
            }
            // The button that is always there, whether or not anything is on screen.
            proxy = new TaskbarProxy(WindowIcon());
            if (Dev) tatty.Title = bubble.Title = proxy.Title = "Tatty (DEV)";
            proxy.Chosen += OnProxyChosen;
            proxy.Dismissed += HideEverything;
            bubble.PanelOwnsButton += panelHasOne => { if (panelHasOne) proxy.HideButton(); else proxy.ShowAsButton(); };
            proxy.ShowAsButton();
            tatty.Clicked += ToggleBubble;
            tatty.Moved += () =>
            {
                tattyPlaced = true;
                effects.PlaceOn(tatty);
                if (bubble.IsShown && !bubble.IsExpanded) PlaceBubble();
            };
            bubble.PageMessage += OnPageMessage;
            // A collapse lands a frame later; the full panel places itself.
            bubble.SizeChanged += (_, _) => { if (bubble.IsShown && !bubble.IsExpanded) PlaceBubbleOnce(); };
            // Up from the taskbar: Tatty comes back with it, wherever it landed.
            bubble.Restored += () => { tuck.Stop(); PopUp(activate: false); };
            // Down into the taskbar: remember where the panel was while we can.
            bubble.WentToTaskbar += () => { tuck.Stop(); bubble.SaveBounds(); };
            bubble.Woken += () => tuck.Stop();
            bubble.AskedToClose += HideEverything;
            tuck.Tick += (_, _) => TryTuck();

            Native.OnForegroundChanged(OnForegroundChanged);

            // One menu, in both the places a person reaches for it.
            menu = MakeMenu();
            tatty.RightClicked += ShowMenu;
            tray = MakeTray(face);
            ShowWhoIAm();
            PopUp(activate: false);
            WatchForWake();
            poll.Tick += async (_, _) => await Poll();
            poll.Start();
        }

        protected override void OnExit(ExitEventArgs e)
        {
            bubble?.SaveBounds();
            Native.StopForegroundHook();
            if (tray != null) { tray.Visible = false; tray.Icon?.Dispose(); tray.Dispose(); }
            wake?.Dispose();
            leave?.Dispose();
            single?.Dispose();
            base.OnExit(e);
        }

        // ------------------------------------------------------------ server

        private static string? Arg(string[] args, string name)
        {
            int i = Array.IndexOf(args, name);
            return i >= 0 && i + 1 < args.Length ? args[i + 1] : null;
        }

        private static string DefaultHome()
        {
            var own = Environment.GetEnvironmentVariable("TATTY_HOME");
            if (!string.IsNullOrEmpty(own)) return own;
            var config = Environment.GetEnvironmentVariable("CLAUDE_CONFIG_DIR");
            if (!string.IsNullOrEmpty(config)) return Path.Combine(config, "tatty");
            return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".claude", "tatty");
        }

        // The names that are this project's alone ("" for the Hub's, which keep the names they always had).
        private string Suffix => (project.Length > 0 ? "-" + project : "") + (Dev ? ".dev" : "");

        // Where the project's server wrote how to reach it: servers/<id>.json, the Hub's server.json.
        private static (int, string)? ReadServer(string home, string project)
        {
            try
            {
                var file = project.Length > 0 ? Path.Combine(home, "servers", project + ".json") : Path.Combine(home, "server.json");
                using var doc = JsonDocument.Parse(File.ReadAllText(file));
                return (doc.RootElement.GetProperty("port").GetInt32(), doc.RootElement.GetProperty("token").GetString() ?? "");
            }
            catch (Exception) { return null; }
        }

        // The project's name and its number: its place in the Hub's list (hub.json, in the order
        // it was added; the server counts the same rows). Read from the file rather than asked
        // of the server, so the number is right from the first frame.
        private void ReadProject()
        {
            try
            {
                using var doc = JsonDocument.Parse(File.ReadAllText(Path.Combine(home, "hub.json")));
                int n = 0;
                foreach (var p in doc.RootElement.GetProperty("projects").EnumerateArray())
                {
                    if (!p.TryGetProperty("id", out var id) || !p.TryGetProperty("root", out _)) continue;
                    n++;
                    if (id.GetString() != project) continue;
                    number = n;
                    projectName = p.TryGetProperty("name", out var name) ? name.GetString() ?? "" : "";
                    return;
                }
            }
            catch (Exception) { }
        }

        // Which project this is, wherever it shows: the number he wears, the taskbar button's label, the
        // bubble's title and the tray icon's tooltip.
        private void ShowWhoIAm()
        {
            if (project.Length == 0) return;
            var title = number > 0 ? $"Tatty - {projectName} ({number})" : $"Tatty - {projectName}";
            tatty.SetNumber(number);
            perch?.SetNumber(number);
            foreach (var w in popped.Values) w.SetNumber(number);
            if (Dev) title += " (DEV)";
            tatty.Title = bubble.Title = proxy.Title = title;
            if (tray != null) tray.Text = title.Length > 63 ? title.Substring(0, 63) : title;
        }

        private void Connect((int Port, string Token) info)
        {
            server = info;
            http?.Dispose();
            http = new HttpClient { BaseAddress = new Uri($"http://127.0.0.1:{info.Port}"), Timeout = TimeSpan.FromSeconds(10) };
            http.DefaultRequestHeaders.Add("X-TT-Token", info.Token);
            // which Tatty this tray app was built for: a server newer than that replaces it (server.py's companion_behind)
            http.DefaultRequestHeaders.Add("X-TT-Companion", BuiltFor);
            since = -1;
            failures = 0;
            openAsks.Clear();
            askFrom.Clear();
            askOrder.Clear();
            perchStale = true;
        }

        // The version this exe was built for: the name of the folder its bin folder is in
        // (%LOCALAPPDATA%\Tatty\companion\<version>\bin), "dev" for a dev build.
        private static string BuiltFor
        {
            get
            {
                try { return Path.GetFileName(Path.GetDirectoryName(AppContext.BaseDirectory.TrimEnd('\\', '/'))) ?? ""; }
                catch (Exception) { return ""; }
            }
        }

        private static string PageUrl((int Port, string Token) info) =>
            $"http://127.0.0.1:{info.Port}/?mode=companion#token={info.Token}";

        // The window was closed and opened again: follow it to the new server
        // instead of leaving, so close-then-open just works.
        private bool FollowNewServer()
        {
            var info = ReadServer(home, project);
            if (info == null || info.Value == server) return false;
            Connect(info.Value);
            bubble.Navigate(PageUrl(info.Value));
            return true;
        }

        // ---------------------------------------------------------------- what the sessions are doing
        // From the session and activity events: whether each session is in a turn, how many
        // subagents it has going, and the tool it is in. Tatty shows the liveliest of it
        // (Activity.cs): a question waiting, then a tool that has just failed, then subagents,
        // then the tool (reading, writing, running a command), then a turn with no tool yet
        // (thinking), then a turn over with a command it started still running in the
        // background (waiting: on the command, not on the person), else idle -- nothing running
        // anywhere in the project, which is when he sleeps (Avatar.Follow). A question outranks
        // all of it, and Avatar.cs lets nothing play over it. Each is let go when it goes quiet, so a session that
        // stopped telling (closed, or crashed) doesn't leave him working for ever.
        // Open: the tools started and not yet done, by id (several can run at once, and one finishing must
        // not hide another still going). A command may run for many minutes without saying anything, so it
        // is believed for LongTool, other tools for ToolQuiet.
        private sealed class Work { public bool Turn; public int Agents, Shells; public Dictionary<string, (string Tool, DateTime At)> Open = new(); public DateTime Seen; }
        private static readonly TimeSpan LongTool = TimeSpan.FromMinutes(30);
        private readonly Dictionary<string, Work> work = new();
        private DateTime oopsUntil = DateTime.MinValue;
        private static readonly TimeSpan Quiet = TimeSpan.FromMinutes(10), ToolQuiet = TimeSpan.FromSeconds(90), Oops = TimeSpan.FromSeconds(2.6);
        private static readonly HashSet<string> Reading = new(StringComparer.OrdinalIgnoreCase) { "Read", "Grep", "Glob", "LS", "WebFetch", "WebSearch", "NotebookRead" };
        private static readonly HashSet<string> Writing = new(StringComparer.OrdinalIgnoreCase) { "Edit", "Write", "MultiEdit", "NotebookEdit" };
        private static readonly HashSet<string> Running = new(StringComparer.OrdinalIgnoreCase) { "Bash", "BashOutput", "PowerShell", "KillShell", "KillBash" };
        private static readonly HashSet<string> Handing = new(StringComparer.OrdinalIgnoreCase) { "Task", "Agent" };
        private static readonly HashSet<string> AgentBusy = new() { "pending", "running", "waiting" };

        private Work WorkOf(string tag)
        {
            if (!work.TryGetValue(tag, out var w)) work[tag] = w = new Work();
            w.Seen = DateTime.UtcNow;
            return w;
        }

        private void SessionEvent(JsonElement ev)
        {
            string tag = Str(ev, "tag");
            if (tag.Length == 0) return;
            if (Str(ev, "status") == "ended") { work.Remove(tag); return; }
            var w = WorkOf(tag);
            if (ev.TryGetProperty("turn", out var turn) && (turn.ValueKind == JsonValueKind.True || turn.ValueKind == JsonValueKind.False))
            {
                w.Turn = turn.GetBoolean();
                if (!w.Turn) w.Open.Clear();
            }
            if (ev.TryGetProperty("agents", out var agents) && agents.ValueKind == JsonValueKind.Array)
                w.Agents = agents.EnumerateArray().Count(a => a.ValueKind == JsonValueKind.Object && AgentBusy.Contains(Str(a, "status")));
            if (ev.TryGetProperty("shells", out var shells) && shells.ValueKind == JsonValueKind.Array)
                w.Shells = shells.GetArrayLength();
        }

        private void ActivityEvent(JsonElement ev, bool backlog)
        {
            string tag = Str(ev, "tag");
            if (tag.Length == 0) return;
            var w = WorkOf(tag);
            string kind = Str(ev, "kind");
            if (kind == "tool") w.Open[Str(ev, "id")] = (Str(ev, "tool"), DateTime.UtcNow);
            else if (kind == "tool-done")
            {
                string id = Str(ev, "id");
                if (id.Length > 0) w.Open.Remove(id); else w.Open.Clear();
                if (!backlog && ev.TryGetProperty("ok", out var ok) && ok.ValueKind == JsonValueKind.False) oopsUntil = oopsOf[tag] = DateTime.UtcNow + Oops;
            }
        }

        private static string Str(JsonElement ev, string name) =>
            ev.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";

        private string Doing() => Doing(_ => true, openAsks.Count, oopsUntil);

        // The same for some of the sessions (a feature's, on the perch), its questions and its failed tool.
        private string Doing(Func<string, bool> mine, int asks, DateTime oops)
        {
            var now = DateTime.UtcNow;
            foreach (var tag in work.Where(kv => now - kv.Value.Seen > Quiet && !kv.Value.Open.Values.Any(o => Running.Contains(o.Tool) && now - o.At < LongTool)).Select(kv => kv.Key).ToList()) work.Remove(tag);
            if (asks > 0) return "needs";
            if (now < oops) return "oops";
            var ours = work.Where(kv => mine(kv.Key)).Select(kv => kv.Value).ToList();
            var live = ours.Where(w => w.Turn || w.Agents > 0).ToList();
            bool waiting = ours.Any(w => !w.Turn && w.Shells > 0);
            if (live.Any(w => w.Agents > 0)) return "delegating";
            var tool = live.SelectMany(w => w.Open.Values)
                .Where(o => o.Tool.Length > 0 && now - o.At < (Running.Contains(o.Tool) ? LongTool : ToolQuiet))
                .OrderByDescending(o => o.At).Select(o => o.Tool).FirstOrDefault();
            if (tool != null)
                return Reading.Contains(tool) ? "reading" : Writing.Contains(tool) ? "writing" : Running.Contains(tool) ? "running"
                    : Handing.Contains(tool) ? "delegating" : "thinking";
            return live.Count > 0 ? "thinking" : waiting ? "waiting" : "idle";
        }

        private async Task Poll()
        {
            if (polling) return;
            polling = true;
            try
            {
                var text = await http.GetStringAsync($"/api/events?since={Math.Max(since, 0)}");
                failures = 0;
                if (refreshTick % 2 == 0) FollowShared();
                if (project.Length > 0 && ++refreshTick % 3 == 0)
                {
                    // renamed, or renumbered by a project forgotten before it
                    int was = number; string wasName = projectName;
                    ReadProject();
                    if (number != was || projectName != wasName) ShowWhoIAm();
                }
                using var doc = JsonDocument.Parse(text);
                var events = doc.RootElement;
                bool first = since < 0;
                bool question = false, anything = false;
                string? finished = null; // the loudest milestone in this batch
                string finishedBy = "";  // the feature it was for
                foreach (var ev in events.EnumerateArray())
                {
                    since = ev.GetProperty("seq").GetInt32();
                    anything = true;
                    string type = ev.GetProperty("type").GetString() ?? "";
                    if (type is "session" or "ask" or "answered" or "decided" or "pins" or "perch" or "wallet") perchStale = true;
                    // other work on the perch (a design review, a brainstorm, stories, a chat, an MR agent): these come
                    // with every step, so they ask for the perch again a few seconds apart at most
                    else if (type is "docreview" or "stories" or "brainstorm" or "chat" or "mrs") perchWorkNews = true;
                    if (type == "ask")
                    {
                        string id = ev.GetProperty("id").GetString() ?? "";
                        openAsks.Add(id);
                        askFrom[id] = (Str(ev, "tag"), Str(ev, "feature"));
                        askOrder.Remove(id);
                        askOrder.Add(id);
                        question = true;
                    }
                    else if (type == "answered")
                    {
                        string id = ev.GetProperty("id").GetString() ?? "";
                        openAsks.Remove(id);
                        askFrom.Remove(id);
                        askOrder.Remove(id);
                        later.Remove(id);
                    }
                    else if (type == "milestone")
                    {
                        var louder = Louder(finished, Tier(ev));
                        if (louder != finished || finishedBy.Length == 0) finishedBy = Str(ev, "feature");
                        finished = louder;
                    }
                    else if (type == "session") SessionEvent(ev);
                    else if (type == "activity") ActivityEvent(ev, first);
                }
                // The first poll is the backlog, not the news: it says what is
                // still waiting and nothing else, or a window opened beside a
                // day's work would arrive mid-party.
                if (first) { since = Math.Max(since, 0); question = openAsks.Count > 0; finished = null; anything = false; }
                // The perch: who is on it (asked again whenever something it shows may have changed), what
                // each is doing, and who pops out for the news. Before the news, so the right one says it.
                if (PerchOn)
                {
                    if (perchWorkNews && DateTime.UtcNow - perchFetched > TimeSpan.FromSeconds(3)) { perchWorkNews = false; perchStale = true; }
                    if (perchStale && (question || finished != null || first)) await RefreshPerch();
                    else if (perchStale || DateTime.UtcNow - perchFetched > TimeSpan.FromSeconds(20)) _ = RefreshPerch();
                    TellPerch();
                    if (anything) perch!.Stir();
                    bool callingAsks = calling != null && Pending.Any(id => (PerchOfAsk(id) ?? "") == calling);
                    if (Pending.Any() && !callingAsks)
                    {
                        // one at a time, the oldest first: the rest wait with a badge on the perch
                        CallFor(Pending.Select(id => PerchOfAsk(id) ?? "").First());
                        if (!question) { PopUp(activate: false); var c = Caller(); if (c != null) c.Alert(); else if (!string.IsNullOrEmpty(calling)) perch!.Alert(calling); }
                    }
                    else if (openAsks.Count == 0 && finished != null) CallFor(PerchOf("", finishedBy) ?? "");
                }
                // What the project is doing goes first, so that an open question has
                // already shut out everything else by the time anything plays: he asks,
                // and a milestone in the same breath gets its confetti but not his jump.
                tatty.HasBadge = openAsks.Count > 0;
                tatty.SetActivity(Doing());
                if (anything) tatty.Stir();
                if (question || finished != null) alertWaiting = true;
                if (question || finished != null) PopUp(activate: false);
                if (question) Asked();
                if (finished != null) Celebrate(finished == "big", quiet: question);
                effects.Asking(Waiting);
                if (openAsks.Count == 0 && (bubble.IsShown || AutoPopped) && !tuck.IsEnabled) tuck.Start();
                if (openAsks.Count > 0) tuck.Stop();
            }
            catch (Exception)
            {
                if (FollowNewServer()) return;
                if (++failures >= 3)
                {
                    poll.Stop();
                    // The Hub's server stopping (it is closed, or asked to) is no news; a project's window closing is.
                    if (project.Length > 0)
                    {
                        tray.ShowBalloonTip(3000, "Tatty", "Tatty's window closed. /tatty open brings me back.", Forms.ToolTipIcon.Info);
                        await Task.Delay(3500);
                    }
                    Quit();
                }
            }
            finally { polling = false; }
        }

        // Whether the rings should be pulsing: because something is waiting for an
        // answer, or because his menu was asked for them.
        private bool Waiting => openAsks.Count > 0 || demoPulse;

        private static string Tier(JsonElement ev) =>
            ev.TryGetProperty("tier", out var tier) ? tier.GetString() ?? "small" : "small";

        // Of two milestones in the same breath, the one worth the bigger fuss.
        private static string Louder(string? had, string tier) =>
            had == "big" || tier == "big" ? "big" : had ?? tier;

        // A section is finished: he jumps and wiggles, the confetti goes up, and
        // there is a flourish to hear. "big" is a plan signed off or a build
        // complete; everything else is the smaller version of all three. While a
        // question waits he keeps asking instead of jumping (Avatar.Perform), and
        // quiet leaves the flourish out when the question's chime has just played.
        private void Celebrate(bool big, bool quiet = false)
        {
            var out_ = Caller();
            if (out_ == null && PerchOn && !string.IsNullOrEmpty(calling) && perch!.Celebrate(calling, big))
            {
                // he stays on the perch and celebrates there
                if (!quiet) sounds.Play(big ? Sounds.Cue.Complete : Sounds.Cue.Milestone);
                return;
            }
            if (out_ == null && PerchOn) // news no Tatty on the perch owns: the chime, nobody acts it out
            {
                if (!quiet) sounds.Play(big ? Sounds.Cue.Complete : Sounds.Cue.Milestone);
                return;
            }
            var who = out_ ?? tatty;
            who.Celebrate(big);
            effects.PlaceOn(who);
            effects.Confetti(big);
            if (!quiet) sounds.Play(big ? Sounds.Cue.Complete : Sounds.Cue.Milestone);
        }

        // A question has arrived: a sharp double hop and a chime. The ring pulses
        // that go on until it is answered are started from the poll, which knows
        // how many are still open.
        private void Asked()
        {
            var who = Caller();
            if (who != null) who.Alert();
            else if (PerchOn) { if (!string.IsNullOrEmpty(calling)) perch!.Alert(calling); }
            else tatty.Alert();
            sounds.Play(Sounds.Cue.Question);
        }

        private async Task StopServer()
        {
            try { await http.PostAsync("/api/stop", new StringContent("{}", Encoding.UTF8, "application/json")); } catch (Exception) { }
            Quit();
        }

        // The Desktop shortcut and a taskbar pin start Tatty by running `tatty.sh
        // boot`, which finds this app already running and rings this event instead
        // of starting a second one (server.py's wake_companion).
        private void WatchForWake()
        {
            wake = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\tatty-companion-show" + Suffix);
            var handle = wake;
            new Thread(() =>
            {
                try { while (handle.WaitOne()) Dispatcher.BeginInvoke(new Action(() => PopUp(activate: true))); }
                catch (ObjectDisposedException) { }
            }) { IsBackground = true }.Start();

            // A server started on a newer Tatty rings this one (server.py's quit_companion) when it
            // has built that version's tray app, to start it in this one's place.
            leave = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\tatty-companion-quit" + Suffix);
            var asked = leave;
            new Thread(() =>
            {
                try { if (asked.WaitOne()) Dispatcher.BeginInvoke(new Action(() => Quit())); }
                catch (ObjectDisposedException) { }
            }) { IsBackground = true }.Start();
        }

        // Leaving for good. Tatty's windows refuse to be closed, because closing
        // one is how a person says "put it away", so they are told to stop first:
        // a refusal here would cancel the shutdown and leave the process running
        // with nothing to show for itself.
        private void Quit(int code = 0)
        {
            BubbleWindow.Quitting = true;
            Shutdown(code);
        }

        // ------------------------------------------------------------ choosing a folder

        private static Microsoft.Win32.OpenFolderDialog FolderDialog(string? start, string? title = null)
        {
            var dlg = new Microsoft.Win32.OpenFolderDialog { Title = string.IsNullOrEmpty(title) ? "Choose Tatty's root folder" : title };
            try
            {
                if (!string.IsNullOrEmpty(start) && Directory.Exists(start)) dlg.InitialDirectory = Path.GetFullPath(start);
            }
            catch (Exception) { }
            return dlg;
        }

        // The page asked (or the tray did): Windows' own folder dialog, in front
        // of the bubble; the choice goes back to the page, which sets the root.
        private void PickRoot(string? start) => PickFolder(start, null);

        // Any folder the page needs (the root, a feature's project): the arg of
        // "pick-folder" is {"title", "start"}. "picked:" (empty when cancelled) answers.
        private void PickFolder(string? start, string? title)
        {
            tuck.Stop();
            var dlg = FolderDialog(start, title);
            bubble.Post("picked:" + (dlg.ShowDialog(bubble) == true ? dlg.FolderName : ""));
        }

        private void PickFolderFromPage(string? arg)
        {
            var (start, title) = PickArgs(arg);
            PickFolder(start, title);
        }

        private static (string? Start, string? Title) PickArgs(string? arg)
        {
            string? start = null, title = null;
            try
            {
                using var doc = JsonDocument.Parse(arg ?? "{}");
                if (doc.RootElement.TryGetProperty("start", out var s)) start = s.GetString();
                if (doc.RootElement.TryGetProperty("title", out var t)) title = t.GetString();
            }
            catch (JsonException) { }
            return (start, title);
        }

        // A markdown document the page needs (a design document for the User
        // Stories board): Windows' own file dialog, answered like a folder with
        // "picked:" (empty when cancelled). The start may be a folder or a file in it.
        private static Microsoft.Win32.OpenFileDialog FileDialog(string? start, string? title)
        {
            var dlg = new Microsoft.Win32.OpenFileDialog
            {
                Title = string.IsNullOrEmpty(title) ? "Choose a document" : title,
                Filter = "Markdown documents (*.md)|*.md|All files (*.*)|*.*",
                CheckFileExists = true,
            };
            try
            {
                string? dir = !string.IsNullOrEmpty(start) && File.Exists(start) ? Path.GetDirectoryName(start) : start;
                if (!string.IsNullOrEmpty(dir) && Directory.Exists(dir)) dlg.InitialDirectory = Path.GetFullPath(dir);
            }
            catch (Exception) { }
            return dlg;
        }

        private void PickFileFromPage(string? arg)
        {
            tuck.Stop();
            var (start, title) = PickArgs(arg);
            var dlg = FileDialog(start, title);
            bubble.Post("picked:" + (dlg.ShowDialog(bubble) == true ? dlg.FileName : ""));
        }

        // TtCompanion.exe --pick-file [--start <dir>] [--out <file>] [--title <t>]:
        // the file dialog alone, for the window server when the page is in a
        // browser; the same as --pick-folder otherwise.
        private void PickFileAndExit(string[] args)
        {
            var owner = new Window
            {
                Width = 1, Height = 1, Left = -32000, Top = -32000, WindowStyle = WindowStyle.None,
                ShowInTaskbar = false, Topmost = true, AllowsTransparency = true,
                Background = System.Windows.Media.Brushes.Transparent,
            };
            owner.Show();
            owner.Activate();
            var dlg = FileDialog(Arg(args, "--start"), Arg(args, "--title"));
            bool chosen = dlg.ShowDialog(owner) == true;
            string? outFile = Arg(args, "--out");
            try
            {
                if (outFile != null) File.WriteAllText(outFile, chosen ? dlg.FileName : "");
            }
            catch (Exception) { }
            owner.Close();
            Shutdown(chosen ? 0 : 1);
        }

        // TtCompanion.exe --pick-folder [--start <dir>] [--out <file>]: just the
        // dialog, for the window server when the page is in a browser. Writes the
        // chosen folder (empty when cancelled) to --out. An invisible topmost
        // owner brings the dialog to the front even though another app has the focus.
        private void PickFolderAndExit(string[] args)
        {
            var owner = new Window
            {
                Width = 1, Height = 1, Left = -32000, Top = -32000, WindowStyle = WindowStyle.None,
                ShowInTaskbar = false, Topmost = true, AllowsTransparency = true,
                Background = System.Windows.Media.Brushes.Transparent,
            };
            owner.Show();
            owner.Activate();
            var dlg = FolderDialog(Arg(args, "--start"), Arg(args, "--title"));
            bool chosen = dlg.ShowDialog(owner) == true;
            string? outFile = Arg(args, "--out");
            try
            {
                if (outFile != null) File.WriteAllText(outFile, chosen ? dlg.FolderName : "");
            }
            catch (Exception) { }
            owner.Close();
            Shutdown(chosen ? 0 : 1);
        }

        // ------------------------------------------------------------ showing

        // Up in the corner, above everything, without taking the keyboard
        // (unless the person asked, from the tray).
        private void PopUp(bool activate)
        {
            tuck.Stop();
            perchPutAway = false;
            ShowPerch();
            // Who comes out: the Tatty popped out of the perch for what is calling, else the project's own
            // (when there is no perch, nobody is on it, or the news is no feature's), else nobody: the
            // bubble stands over the perch.
            var who = Caller();
            if (who == tatty && !tatty.IsVisible) tatty.Show();
            // the project's own Tatty, out for news of the project's, stands above his place on the perch
            if (who == tatty && !tattyPlaced) { if (PerchOn && perch!.SlotRect("") != null) StandAbove("", tatty); else PlaceTatty(); }
            if (who == tatty && PerchOn) perch!.SetOut("", true);
            if (who != tatty && tatty.IsVisible && PerchOn && perch!.HasSlots) Tuck(tatty);
            if (who != null) effects.PlaceOn(who);
            if (!bubble.IsVisible) bubble.Show();
            if (Native.IsMinimised(bubble)) bubble.Restore();
            if (!bubble.IsExpanded) PlaceBubble();
            if (who != null)
            {
                who.Poke(); // being brought out is something happening: wake up
                who.Hop();
            }
            bubble.Post("shown");
            if (activate) bubble.Activate();
        }

        // A click on Tatty. The full panel can sit behind other windows, so for it
        // the click first brings it to the front, and hides it only when it already is.
        private void ToggleBubble()
        {
            if (alertWaiting) { OpenAlert(); return; }
            if (Native.IsMinimised(bubble)) { bubble.Restore(); return; }
            if (bubble.IsShown && bubble.IsExpanded && !bubble.IsActive) { Native.BringToFront(bubble); return; }
            if (bubble.IsShown) { TuckAway(); return; }
            PopUp(activate: false);
        }

        // A click on Tatty while something is calling: not "away with the bubble"
        // but the full panel, on the page it is about -- which the page knows, and
        // is told to go to once the window is big enough to show it.
        private void OpenAlert()
        {
            alertWaiting = false;
            PopUp(activate: false);
            if (bubble.IsExpanded) Native.BringToFront(bubble); else bubble.SetExpanded(true);
            bubble.Activate();
            bubble.Post("open-alert");
        }

        // The taskbar button is always a way back to Tatty, never a way to put him
        // away: the x and the tray do that. A click that arrives while he is
        // already in front just gives him the focus, which is what it looked like
        // it would do anyway.
        private void OnProxyChosen()
        {
            if (Native.IsMinimised(bubble)) { bubble.Restore(); return; }
            if (!bubble.IsShown) { PopUp(activate: true); return; }
            Native.BringToFront(bubble);
        }

        // Out of sight until something happens. The bubble goes, and so does
        // Tatty -- unless the person has asked to keep him on the desktop, in
        // which case he stays out there on his own and gets on with his day
        // (Avatar.cs: that is when the fidgeting, the sitting and the sleeping
        // are there to be seen). The taskbar button stays either way, which is
        // the whole reason the proxy window exists.
        private void TuckAway() => Tuck(keepTatty: settings.StayVisible);

        // The x, the tray's "hide" and the taskbar's close are a person saying
        // "away with all of it", which outranks the setting.
        private void HideEverything() => Tuck(keepTatty: false);

        private void Tuck(bool keepTatty)
        {
            bubble.Hide();
            // the Tatty popped out for the news goes back on the perch; one popped out by hand stays, unless
            // it is "away with all of it", which puts the perch away too until something happens
            if (!string.IsNullOrEmpty(calling) && !poppedByHand.Contains(calling)) PutBack(calling);
            calling = null;
            if (!keepTatty)
            {
                foreach (var name in popped.Keys.ToList()) PutBack(name);
                if (perch != null && perch.IsVisible) { perchPutAway = true; perch.Hide(); }
            }
            if (keepTatty && !(PerchOn && perch!.HasSlots)) return;
            Tuck(tatty);
        }

        // The project's own Tatty steps away (the perch stands in for him, or everything is put away).
        private void Tuck(TattyWindow who)
        {
            who.Hide();
            effects.Clear();
            tattyPlaced = false;
            if (who == tatty) perch?.SetOut("", false);
        }

        // Another window came to the front. Tatty and the compact bubble are meant
        // to be seen, so they say "on top" again -- being topmost is only a
        // promise about the windows that were there first, and the next one to
        // declare itself topmost would otherwise sit over him.
        //
        // Never over the shell (Show desktop, the Start menu, the taskbar), never
        // over a window that has a whole monitor to itself (a game, a video, an
        // editor in full screen), and never while the full panel is out, because
        // then Tatty is an ordinary window taking his turn like the rest.
        private void OnForegroundChanged(IntPtr hwnd)
        {
            if (Native.IsOurs(hwnd) || Native.IsShellOrDesktop(hwnd) || Native.CoversItsMonitor(hwnd)) return;
            if (tatty.IsVisible) Native.KeepOnTop(tatty, true);
            if (perch != null && perch.IsVisible) Native.KeepOnTop(perch, true);
            foreach (var w in popped.Values) if (w.IsVisible) Native.KeepOnTop(w, true);
            if (bubble.IsShown && !bubble.IsExpanded) Native.KeepOnTop(bubble, true);
            if (effects.IsVisible) Native.KeepOnTop(effects, true); // after Tatty: the confetti is in front of him
        }

        private void TryTuck()
        {
            // Not while there's something to answer, the person is in it, it's the
            // full panel, or it's already down in the taskbar.
            if (openAsks.Count > 0 || bubble.IsExpanded || bubble.IsActive || bubble.IsMouseOver
                || tatty.IsMouseOver || popped.Values.Any(w => w.IsMouseOver) || (perch?.IsMouseOver ?? false) || Native.IsMinimised(bubble)) return;
            tuck.Stop();
            TuckAway();
        }

        private void OnPageMessage(string type) => OnPageMessage(type, null);

        private void OnPageMessage(string type, string? arg)
        {
            switch (type)
            {
                case "pick-root": PickRoot(arg); break;
                case "pick-folder": PickFolderFromPage(arg); break;
                case "pick-file": PickFileFromPage(arg); break;
                // The page is about to have the server open a new session's
                // window: let that window come to the front (Tatty has the focus now).
                case "allow-foreground": Native.AllowAnyForeground(); break;
                case "expand": bubble.SetExpanded(true); bubble.Activate(); break;
                // The person opened or dismissed what was calling, in the page itself.
                case "alert-cleared": alertWaiting = false; break;
                case "collapse": bubble.SetExpanded(false); PlaceBubble(); break;
                case "drag": bubble.Drag(); break;
                case "maximise": bubble.ToggleMaximise(); break;
                case "minimise": bubble.Minimise(); break;
                case "hide": HideEverything(); break;
                // The mode on the page (engineering, design, qa, production): Tatty
                // himself is drawn in its colour too.
                case "mode": SetAccent(arg); break;
                // What he looks like: the avatar chosen in the shop, in what he wears (AvatarArt.cs).
                case "avatar":
                    tatty.SetAvatar(arg);
                    if (!string.IsNullOrEmpty(arg)) { perchArt[""] = arg; perch?.SetArt("", arg); } // (his place on the perch too)
                    break;
                // A feature's look on the perch ({feature, art}), baked by the page (wallet.js's sendPerch).
                case "perch-look": PerchLook(arg); break;
            }
        }

        // TtAccent is what TattyFigure.xaml draws him with (App.xaml): swapping
        // the brush redraws him, because every use is a DynamicResource.
        private void SetAccent(string? mode)
        {
            var key = string.IsNullOrEmpty(mode) ? "TtAccentEngineering"
                : "TtAccent" + char.ToUpperInvariant(mode[0]) + mode.Substring(1);
            if (Resources[key] is Brush brush) Resources["TtAccent"] = brush;
        }

        private void PlaceTatty()
        {
            var wa = Native.WorkAreaUnderPointer();
            var r = Native.Rect(tatty);
            // Project 1 stands in the corner, 2 beside him, and so on, so Tattys don't stand on each other.
            int beside = Math.Max(number - 1, 0) * (r.Width + 8);
            Native.MoveTo(tatty, Math.Max(wa.Left, wa.Right - r.Width - 24 - beside), wa.Bottom - r.Height - 8);
            effects.PlaceOn(tatty); // the stage goes wherever he does
        }

        // The compact bubble beside Tatty (above him, or to his left if there's no
        // room). Twice: moving to another monitor can change the DPI, and with it
        // the size. The full panel is where the person put it (BubbleWindow).
        private void PlaceBubble()
        {
            PlaceBubbleOnce();
            Dispatcher.BeginInvoke(DispatcherPriority.Background, new Action(PlaceBubbleOnce));
        }

        private void PlaceBubbleOnce()
        {
            if (bubble.IsExpanded) return;
            var anchor = Caller();
            if (anchor != null && !anchor.IsVisible) anchor = null;
            if (HasAvatar && anchor == null && perch != null && perch.IsVisible)
            {
                // Nobody out: over the perch's right end.
                var p = Native.Rect(perch);
                var pa = Native.WorkAreaOf(perch);
                var bs = Native.Rect(bubble);
                // on the room side of it: above a bottom perch, below a top one, beside a side one
                int bx = Math.Clamp(p.Right - bs.Width, pa.Left, Math.Max(pa.Left, pa.Right - bs.Width)), by = Math.Max(pa.Top, p.Top - bs.Height - 6);
                if (perch.Edge == PerchEdge.Top) by = Math.Min(p.Bottom + 6, Math.Max(pa.Top, pa.Bottom - bs.Height));
                else if (perch.Edge == PerchEdge.Left || perch.Edge == PerchEdge.Right)
                {
                    bx = perch.Edge == PerchEdge.Left ? p.Right + 6 : p.Left - bs.Width - 6;
                    by = Math.Clamp(p.Bottom - bs.Height, pa.Top, Math.Max(pa.Top, pa.Bottom - bs.Height));
                }
                Native.MoveTo(bubble, Math.Clamp(bx, pa.Left, Math.Max(pa.Left, pa.Right - bs.Width)), by);
                return;
            }
            if (!HasAvatar || anchor == null)
            {
                // Nobody to stand beside: the corner of the screen the pointer is on, as Tatty himself would take.
                var area = Native.WorkAreaUnderPointer();
                var size = Native.Rect(bubble);
                Native.MoveTo(bubble, Math.Max(area.Left, area.Right - size.Width - 24), Math.Max(area.Top, area.Bottom - size.Height - 8));
                return;
            }
            var wa = Native.WorkAreaOf(anchor);
            var t = Native.Rect(anchor);
            var b = Native.Rect(bubble);
            // Off Tatty himself, not off his window: it keeps empty strips above
            // and below him to jump and sit in (TattyWindow's insets), and a
            // bubble floating over one of them would just look misplaced.
            double s = Native.Scale(anchor);
            int top = t.Top + (int)(TattyWindow.TopInset * s), bottom = t.Bottom - (int)(TattyWindow.BottomInset * s);
            int x = t.Right - b.Width, y = top - b.Height - 6;
            if (y < wa.Top) { x = t.Left - b.Width - 6; y = bottom - b.Height; }
            x = Math.Clamp(x, wa.Left, Math.Max(wa.Left, wa.Right - b.Width));
            y = Math.Clamp(y, wa.Top, Math.Max(wa.Top, wa.Bottom - b.Height));
            Native.MoveTo(bubble, x, y);
        }

        // ------------------------------------------------------------ the taskbar perch

        // What every project's tray app shares, followed as it changes: his menu's choices (avatar.json, which any of
        // them may save: the perch's size among them) and the Settings page's Taskbar perch slider (perchScale in Tatty's
        // settings.json). So a choice made in one project's menu, or on the Settings page, reaches every perch.
        private DateTime choicesAt, settingsAt;

        private void FollowShared()
        {
            try
            {
                var file = Settings.Where;
                var at = File.Exists(file) ? File.GetLastWriteTimeUtc(file) : DateTime.MinValue;
                if (at != choicesAt)
                {
                    bool first = choicesAt == default;
                    choicesAt = at;
                    if (!first) TakeChoices(Settings.Load());
                }
                var shared = Path.Combine(home, "settings.json");
                at = File.Exists(shared) ? File.GetLastWriteTimeUtc(shared) : DateTime.MinValue;
                if (at != settingsAt)
                {
                    settingsAt = at;
                    int pct = 100, labels = 100;
                    if (at != DateTime.MinValue)
                    {
                        using var doc = JsonDocument.Parse(File.ReadAllText(shared));
                        if (doc.RootElement.TryGetProperty("perchScale", out var v) && v.ValueKind == JsonValueKind.Number) pct = v.GetInt32();
                        if (doc.RootElement.TryGetProperty("perchLabelScale", out var lv) && lv.ValueKind == JsonValueKind.Number) labels = lv.GetInt32();
                    }
                    if (perch != null) { perch.Zoom = Math.Clamp(pct, 75, 250) / 100.0; perch.LabelZoom = Math.Clamp(labels, 50, 250) / 100.0; }
                }
            }
            catch (Exception) { } // half-written, or being written: the next look gets it
        }

        // Another project's tray app saved his menu's choices: this one follows them.
        private void TakeChoices(Settings now)
        {
            settings.Sound = sounds.Enabled = now.Sound;
            settings.Effects = effects.Enabled = now.Effects;
            settings.Lively = now.Lively;
            Motion.Chosen = now.Lively;
            settings.StayVisible = now.StayVisible;
            if (settings.PerchOwn != now.PerchOwn) { settings.PerchOwn = now.PerchOwn; if (perch != null) ShowPerch(); }
            if (settings.PerchEdge != now.PerchEdge || settings.PerchAlong != now.PerchAlong || settings.PerchScreen != now.PerchScreen)
            {
                settings.PerchEdge = now.PerchEdge; settings.PerchAlong = now.PerchAlong; settings.PerchScreen = now.PerchScreen;
                perch?.SetSpot(PerchEdgeOf(now.PerchEdge), now.PerchAlong, now.PerchScreen);
                StandPoppedAgain();
            }
            if (settings.Perch == now.Perch) return;
            settings.Perch = now.Perch;
            if (perch == null) return;
            if (now.Perch != "off") perch.Size = PerchSizeOf(now.Perch);
            ShowPerch();
            if (now.Perch == "off" && (bubble.IsShown || settings.StayVisible) && !tatty.IsVisible) { tatty.Show(); PlaceTatty(); }
            if (now.Perch != "off") _ = RefreshPerch();
        }

        private static PerchEdge PerchEdgeOf(string id) => id switch { "top" => PerchEdge.Top, "left" => PerchEdge.Left, "right" => PerchEdge.Right, _ => PerchEdge.Bottom };

        // The perch moved: whoever is popped out stands by his place again.
        private void StandPoppedAgain()
        {
            foreach (var (name, w) in popped) if (w.IsVisible) StandAbove(name, w);
            if (tattyPlaced && tatty.IsVisible && PerchOn && perch!.SlotRect("") != null) StandAbove("", tatty);
        }

        private static PerchSize PerchSizeOf(string id) => id switch { "small" => PerchSize.Small, "hidden" => PerchSize.Hidden, "hiddenactive" => PerchSize.HiddenActive, _ => PerchSize.Full };

        // Questions the person sent back to the perch for later (a popped-out Tatty put back while
        // they waited): they keep their badge, and the next question pops out instead.
        private readonly HashSet<string> later = new();

        // Who is on the perch: /api/perch (server.py's "the taskbar perch").
        private Dictionary<string, int>? decideSeen; // feature -> decisions waiting at the last look

        private static bool Alerted(TattyWindow w) { w.Alert(); return true; }

        private async Task RefreshPerch()
        {
            if (perch == null || perchFetching) return;
            perchFetching = true;
            perchStale = false;
            perchFetched = DateTime.UtcNow;
            try
            {
                var text = await http.GetStringAsync("/api/perch");
                using var doc = JsonDocument.Parse(text);
                var list = new List<PerchFeature>();
                foreach (var f in doc.RootElement.GetProperty("features").EnumerateArray())
                    list.Add(new PerchFeature
                    {
                        Name = Str(f, "name"), Title = Str(f, "title"), Stage = Str(f, "stage"),
                        Mode = Str(f, "mode"), Kind = Str(f, "kind"), Open = Str(f, "open"), Chip = Str(f, "chip"),
                        Tags = Strs(f, "tags"), Asks = Strs(f, "asks"),
                        Decide = f.TryGetProperty("decide", out var dc) && dc.ValueKind == JsonValueKind.Number ? dc.GetInt32() : 0,
                        Live = f.TryGetProperty("live", out var l) && l.ValueKind == JsonValueKind.True,
                        Pinned = f.TryGetProperty("pinned", out var p) && p.ValueKind == JsonValueKind.True,
                    });
                perched.Clear();
                perched.AddRange(list.Where(f => f.Name.Length > 0));
                ShowPerch();
                // new decisions for a feature: he acts it out where he stands (not for what was already waiting)
                bool firstLook = decideSeen == null;
                decideSeen ??= new Dictionary<string, int>();
                foreach (var f in perched)
                {
                    decideSeen.TryGetValue(f.Name, out int had);
                    if (!firstLook && f.Decide > had && perch != null && (!popped.TryGetValue(f.Name, out var pw) ? perch.Alert(f.Name) : Alerted(pw)))
                        sounds.Play(Sounds.Cue.Question);
                    decideSeen[f.Name] = f.Decide;
                }
                TellPerch();
            }
            catch (Exception) { }
            finally { perchFetching = false; }
        }

        private static string[] Strs(JsonElement ev, string name) =>
            ev.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Array
                ? v.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.String).Select(x => x.GetString() ?? "").ToArray()
                : Array.Empty<string>();

        // The perch as it should be now: its Tattys, their looks and what each is doing. It is out while
        // anyone is on it (unless everything was put away), and the project's own Tatty steps aside for it.
        private void ShowPerch()
        {
            if (perch == null) return;
            if (!PerchOn)
            {
                foreach (var name in popped.Keys.ToList()) PutBack(name);
                if (perch.IsVisible) perch.Hide();
                return;
            }
            var slots = PerchSlots();
            perch.Update(slots);
            foreach (var f in slots) if (perchArt.TryGetValue(f.Name, out var art)) perch.SetArt(f.Name, art);
            foreach (var gone in popped.Keys.Where(n => !perched.Any(f => f.Name == n)).ToList()) PutBack(gone);
            TellPerch();
            // a feature with no drawing yet: the page bakes them all again (now and then, in case it hasn't loaded)
            if (perched.Any(f => !perchArt.ContainsKey(f.Name)) && DateTime.UtcNow - looksAsked > TimeSpan.FromSeconds(15))
            {
                looksAsked = DateTime.UtcNow;
                bubble.Post("perch-looks");
            }
            bool want = perch.HasSlots && !perchPutAway;
            if (want && !perch.IsVisible) perch.Show();
            else if (!want && perch.IsVisible) perch.Hide();
            if (want && tatty.IsVisible) Tuck(tatty);
            else if (!perch.HasSlots && settings.StayVisible && !perchPutAway && !tatty.IsVisible) { tatty.Show(); PlaceTatty(); }
        }

        // Who stands on the perch: the project's own Tatty first ("", under the project's name), then the features.
        private List<PerchFeature> PerchSlots()
        {
            var all = new List<PerchFeature>();
            if (settings.PerchOwn) all.Add(new PerchFeature { Name = "", Title = projectName.Length > 0 ? projectName : "Tatty" });
            all.AddRange(perched);
            return all;
        }

        // What each Tatty on the perch (and each popped out) is doing: his feature's sessions only, and for the
        // project's own Tatty the sessions and questions no feature on the perch owns.
        private void TellPerch()
        {
            if (perch == null || !PerchOn) return;
            perch.SetDoing("", "idle", 0); // the project's own Tatty only leads to the home page: no news is his
            foreach (var f in perched)
            {
                int asks = openAsks.Count(id => PerchOfAsk(id) == f.Name) + f.Decide; // (a decision waits on him as a question does)
                var oops = f.Tags.Select(t => oopsOf.TryGetValue(t, out var u) ? u : DateTime.MinValue).DefaultIfEmpty(DateTime.MinValue).Max();
                // (other work, a review or a brainstorm, has no session telling what it does: busy while it runs)
                var state = f.IsFeature ? Doing(tag => f.Tags.Contains(tag), asks, oops) : asks > 0 ? "needs" : f.Live ? "thinking" : "idle";
                perch.SetDoing(f.Name, state, asks);
                if (popped.TryGetValue(f.Name, out var w)) { w.SetActivity(state); w.HasBadge = asks > 0; }
            }
        }

        // Which Tatty on the perch a session's (or a feature's) news is for: the feature whose sessions
        // include it, else the feature itself or the one it is an iteration of (<feature>-B1). Null: none.
        private string? PerchOf(string tag, string feature)
        {
            if (tag.Length > 0) foreach (var f in perched) if (f.Tags.Contains(tag)) return f.Name;
            if (feature.Length > 0)
                foreach (var f in perched)
                    if (feature == f.Name || feature.StartsWith(f.Name + "-", StringComparison.Ordinal)) return f.Name;
            return null;
        }

        private string? PerchOfAsk(string id)
        {
            if (askFrom.TryGetValue(id, out var a) && PerchOf(a.Tag, a.Feature) is string name) return name;
            return perched.FirstOrDefault(f => f.Asks.Contains(id))?.Name;
        }

        // The questions that may pop a Tatty out: open, and not sent back for later.
        private IEnumerable<string> Pending => askOrder.Where(id => openAsks.Contains(id) && !later.Contains(id));

        // Who acts out the news and has the bubble beside him: the Tatty popped out for what is calling,
        // else the project's own Tatty (no perch, nobody on it, or news no feature on it owns), else
        // nobody (the bubble stands over the perch).
        private TattyWindow? Caller()
        {
            if (!HasAvatar) return null;
            if (!PerchOn) return tatty;
            if (!string.IsNullOrEmpty(calling) && popped.TryGetValue(calling, out var w)) return w;
            return null; // the perch is on: the project's own Tatty never pops out or acts news out
        }

        // Whether a Tatty is out for the news, so the tuck's clock runs even with no bubble to tuck.
        private bool AutoPopped => !string.IsNullOrEmpty(calling) && !poppedByHand.Contains(calling);

        // The news is this feature's ("" : the project's own Tatty's): he is the one who acts it out, from
        // his place on the perch.
        private void CallFor(string name)
        {
            if (calling == name) return;
            if (!string.IsNullOrEmpty(calling) && !poppedByHand.Contains(calling)) PutBack(calling);
            calling = name;
            // He does not come out by himself: he stays on the perch and acts the news out there
            // (Asked, Celebrate, his badge and "needs" look). Popping out is the person's: right-click.
        }

        // His Tatty, full size, standing above his place on the perch (where it shows faintly meanwhile).
        private TattyWindow PopOut(string name)
        {
            if (perch != null && !perch.IsVisible && perch.HasSlots) { perchPutAway = false; ShowPerch(); }
            if (!popped.TryGetValue(name, out var w))
            {
                w = new TattyWindow(saved: false) { Icon = tatty.Icon, Title = tatty.Title };
                w.SetAvatar(perchArt.TryGetValue(name, out var art) ? art : AvatarArt.Saved());
                w.SetNumber(number);
                var f = perched.FirstOrDefault(x => x.Name == name);
                ModeAccent.Wear(w, f?.Mode ?? ""); // in the colour of the mode his work was started in, as on the perch
                w.ToolTip = $"{(f == null || f.IsFeature ? name : f.Title)}: click to open it, drag to move, right-click for more";
                w.Clicked += () => PoppedClicked(name);
                w.RightClicked += () => ShowFeatureMenu(name);
                w.Moved += () =>
                {
                    if (calling != name) return;
                    effects.PlaceOn(w);
                    if (bubble.IsShown && !bubble.IsExpanded) PlaceBubble();
                };
                popped[name] = w;
            }
            if (!w.IsVisible) { w.Show(); StandAbove(name, w); }
            perch?.SetOut(name, true);
            TellPerch();
            return w;
        }

        private void StandAbove(string name, TattyWindow w)
        {
            var t = Native.Rect(w);
            var slot = perch?.SlotRect(name);
            if (slot == null)
            {
                var area = Native.WorkAreaUnderPointer();
                Native.MoveTo(w, Math.Max(area.Left, area.Right - t.Width - 24), area.Bottom - t.Height - 8);
                return;
            }
            var r = slot.Value;
            var wa = Native.WorkAreaOf(perch!);
            int x = r.Left + r.Width / 2 - t.Width / 2;
            int y = r.Top - t.Height + (int)(TattyWindow.BottomInset * Native.Scale(w));
            // on another edge he stands on the room side of the perch: below it, or beside it
            switch (perch!.Edge)
            {
                case PerchEdge.Top: y = r.Bottom; break;
                case PerchEdge.Left: x = r.Right; y = r.Top + r.Height / 2 - t.Height / 2; break;
                case PerchEdge.Right: x = r.Left - t.Width; y = r.Top + r.Height / 2 - t.Height / 2; break;
            }
            Native.MoveTo(w, Math.Clamp(x, wa.Left, Math.Max(wa.Left, wa.Right - t.Width)), Math.Max(wa.Top, y));
        }

        private void PutBack(string name)
        {
            if (popped.Remove(name, out var w)) w.Close();
            poppedByHand.Remove(name);
            perch?.SetOut(name, false);
            if (calling == name) { calling = null; effects.Clear(); }
        }

        // Put back by the person: a question he was out for waits for later, with its badge.
        private void PutBackByHand(string name)
        {
            foreach (var id in openAsks.Where(id => PerchOfAsk(id) == name)) later.Add(id);
            bool wasCalling = calling == name;
            PutBack(name);
            if (wasCalling && bubble.IsShown && !bubble.IsExpanded) PlaceBubble();
        }

        private void PoppedClicked(string name)
        {
            if (calling == name && alertWaiting) { OpenAlert(); return; }
            OpenFeature(name);
        }

        // A Tatty on the perch (or popped out) clicked: the full panel, on his feature's page (or the page of
        // the work he stands for: a document review's document, a brainstorm…, /api/perch's "open").
        private void OpenFeature(string name)
        {
            perch?.Poke(name);
            PopUp(activate: false);
            if (bubble.IsExpanded) Native.BringToFront(bubble); else bubble.SetExpanded(true);
            bubble.Activate();
            var open = perched.FirstOrDefault(x => x.Name == name)?.Open ?? "";
            bubble.Post("go:" + (open.StartsWith('#') ? open : "#feature/" + Uri.EscapeDataString(name)));
        }

        // The project's own Tatty on the perch clicked: the full panel, on the home page.
        private void OpenHome()
        {
            perch?.Poke("");
            PopUp(activate: false);
            if (bubble.IsExpanded) Native.BringToFront(bubble); else bubble.SetExpanded(true);
            bubble.Activate();
            bubble.Post("go:#home");
        }

        // The project's own Tatty on the perch, on or off (his menu, the perch's Taskbar perch submenu).
        private void SetPerchOwn(bool on)
        {
            settings.PerchOwn = on;
            settings.Save();
            ShowPerch();
        }

        // A feature's look, from the page: {feature, art}.
        private void PerchLook(string? arg)
        {
            try
            {
                using var doc = JsonDocument.Parse(arg ?? "{}");
                string name = Str(doc.RootElement, "feature"), art = Str(doc.RootElement, "art");
                if (name.Length == 0 || art.Length == 0) return;
                perchArt[name] = art;
                perch?.SetArt(name, art);
                if (popped.TryGetValue(name, out var w)) w.SetAvatar(art);
            }
            catch (JsonException) { }
        }

        // A right-click on a Tatty on the perch, or on one popped out of it.
        private void ShowFeatureMenu(string name)
        {
            var f = perched.FirstOrDefault(x => x.Name == name);
            var m = new Forms.ContextMenuStrip();
            bool feature = f?.IsFeature ?? true;
            string head = !feature ? Clip(f!.Title, 60) : f != null && f.Title.Length > 0 ? $"{name} · {Clip(f.Title, 48)}" : name;
            m.Items.Add(new Forms.ToolStripMenuItem(head) { Enabled = false });
            m.Items.Add(new Forms.ToolStripSeparator());
            m.Items.Add(feature ? "Open the feature" : "Open it", null, (_, _) => OpenFeature(name));
            if (popped.ContainsKey(name)) m.Items.Add("Put back on the perch", null, (_, _) => PutBackByHand(name));
            else m.Items.Add("Pop out", null, (_, _) => { poppedByHand.Add(name); PopOut(name); });
            bool pinned = f?.Pinned ?? false;
            // (a pin is a feature's: other work leaves the perch on its own when it has been quiet a while)
            if (feature) m.Items.Add(pinned ? "Unpin" : "Pin: keep him until unpinned", null, async (_, _) => await PostPerch("/api/pin", new { feature = name, on = !pinned }));
            m.Items.Add("New look", null, async (_, _) => await PostPerch("/api/perch", new { action = "look", feature = name }));
            m.Items.Add(new Forms.ToolStripSeparator());
            m.Items.Add(PerchMenu(refresh: false));
            m.Closed += (_, _) => Dispatcher.BeginInvoke(DispatcherPriority.Background, new Action(m.Dispose));
            var at = Native.Pointer();
            m.Show(at.X, at.Y);
        }

        private async Task PostPerch(string path, object body)
        {
            try
            {
                using var r = await http.PostAsync(path, new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json"));
            }
            catch (Exception) { }
            perchStale = true;
        }

        // The perch's size, or none (the project's own Tatty, as before): in his menu and each perch Tatty's.
        private Forms.ToolStripMenuItem PerchMenu(bool refresh)
        {
            var m = new Forms.ToolStripMenuItem("Taskbar perch");
            foreach (var (id, words) in new[] { ("full", "Full size"), ("small", "Small"), ("hidden", "Hidden until pointed at"), ("hiddenactive", "Hidden until active"), ("off", "Off: one Tatty for the project") })
            {
                var item = new Forms.ToolStripMenuItem(words) { Checked = settings.Perch == id };
                item.Click += (_, _) => SetPerch(id);
                if (refresh) freshen += () => item.Checked = settings.Perch == id;
                m.DropDownItems.Add(item);
            }
            m.DropDownItems.Add(new Forms.ToolStripSeparator());
            var own = new Forms.ToolStripMenuItem("Show the main Tatty (opens the home page)") { Checked = settings.PerchOwn, CheckOnClick = true };
            own.CheckedChanged += (_, _) => { if (!telling && settings.PerchOwn != own.Checked) SetPerchOwn(own.Checked); };
            if (refresh) freshen += () => own.Checked = settings.PerchOwn;
            m.DropDownItems.Add(own);
            // where it stands: drag it to move it along an edge or to another; these snap it to one
            m.DropDownItems.Add(new Forms.ToolStripSeparator());
            var moveTo = new Forms.ToolStripMenuItem("Move to");
            foreach (var (id, words) in new[] { ("bottom", "Bottom edge"), ("top", "Top edge"), ("left", "Left edge"), ("right", "Right edge") })
            {
                var item = new Forms.ToolStripMenuItem(words) { Checked = settings.PerchEdge == id };
                item.Click += (_, _) => SetPerchSpot(id, -1, "");
                if (refresh) freshen += () => item.Checked = settings.PerchEdge == id;
                moveTo.DropDownItems.Add(item);
            }
            m.DropDownItems.Add(moveTo);
            m.DropDownItems.Add("Back beside the tray", null, (_, _) => SetPerchSpot("bottom", -1, ""));
            return m;
        }

        private void SetPerchSpot(string edge, double along, string screen)
        {
            settings.PerchEdge = edge; settings.PerchAlong = along; settings.PerchScreen = screen;
            settings.Save();
            perch?.SetSpot(PerchEdgeOf(edge), along, screen);
            StandPoppedAgain();
        }

        private void SetPerch(string id)
        {
            settings.Perch = id;
            settings.Save();
            if (perch == null) return;
            if (id != "off") perch.Size = PerchSizeOf(id);
            ShowPerch();
            if (id == "off" && (bubble.IsShown || settings.StayVisible) && !tatty.IsVisible) { tatty.Show(); PlaceTatty(); }
            if (id != "off") _ = RefreshPerch();
        }

        private static string Clip(string s, int n) => s.Length <= n ? s : s.Substring(0, n - 1) + "…";


        // ------------------------------------------------------------ his menu

        // A menu item that is on or off and remembers which, saved as soon as it
        // is clicked so a crash can't lose the choice. `telling` is on while the
        // menu is being brought up to date, because setting Checked raises the
        // same event a click does -- and opening a menu must not be mistaken for
        // choosing something in it.
        private bool telling;

        private Forms.ToolStripMenuItem Choice(string text, Func<bool> on, Action<bool> set)
        {
            var item = new Forms.ToolStripMenuItem(text) { Checked = on(), CheckOnClick = true };
            item.CheckedChanged += (_, _) => { if (telling) return; set(item.Checked); settings.Save(); };
            freshen += () => item.Checked = on();
            return item;
        }

        // What each choice in the menu should say by the time it is seen.
        private Action? freshen;

        // Tatty's menu, which the tray icon and a right-click on Tatty himself
        // both show: the same menu in both places, built once.
        private Forms.ContextMenuStrip MakeMenu()
        {
            var menu = new Forms.ContextMenuStrip();
            menu.Opening += (_, _) =>
            {
                telling = true;
                freshen?.Invoke();
                telling = false;
            };
            menu.Items.Add("Show Tatty", null, (_, _) => PopUp(activate: true));
            menu.Items.Add("Open full panel", null, (_, _) => { PopUp(activate: true); if (!bubble.IsExpanded) OnPageMessage("expand"); });
            // The Hub has a window of its own; this one is left as it is. (In the Hub's own window the
            // page shows it, in the full panel.)
            menu.Items.Add("Projects…", null, (_, _) =>
            {
                if (project.Length == 0) { PopUp(activate: true); if (!bubble.IsExpanded) OnPageMessage("expand"); }
                bubble.Post("hub"); // the page asks the server to show the Hub
            });
            menu.Items.Add("Hide until something happens", null, (_, _) => OnPageMessage("hide"));
            menu.Items.Add(new Forms.ToolStripSeparator());
            // The Hub has no Tatty (see HasAvatar), so nothing about him is on its menu.
            if (HasAvatar)
            {
                menu.Items.Add(PreviewMenu());
                menu.Items.Add(PerchMenu(refresh: true));
                menu.Items.Add(new Forms.ToolStripSeparator());
                // What Tatty is like to have around: whether he moves, whether he
                // makes a noise, whether he throws confetti, and whether he goes away
                // when there is nothing on. Animations starts as the OS's own answer
                // and is the person's for good as soon as they click it (Motion).
                menu.Items.Add(Choice("Animations", () => Motion.On, on =>
                {
                    settings.Lively = on;
                    Motion.Chosen = on;
                    if (on) tatty.Hop();
                }));
                menu.Items.Add(Choice("Sound", () => settings.Sound, on =>
                {
                    settings.Sound = sounds.Enabled = on;
                    if (on) sounds.Preview(Sounds.Cue.Blip); // so the choice is audible
                }));
                menu.Items.Add(Choice("Effects", () => settings.Effects, on => settings.Effects = effects.Enabled = on));
                menu.Items.Add(Choice("Keep Tatty on the desktop", () => settings.StayVisible, on =>
                {
                    settings.StayVisible = on;
                    if (!on || tatty.IsVisible || (PerchOn && perch!.HasSlots)) return; // (the perch is always out while anyone is on it)
                    tatty.Show();
                    PlaceTatty();
                }));
                menu.Items.Add(new Forms.ToolStripSeparator());
            }
            menu.Items.Add("Close Tatty's window", null, async (_, _) => await StopServer());
            menu.Items.Add("Quit Tatty", null, (_, _) => Quit());
            return menu;
        }

        // Right-clicked: his menu where the pointer is. Tatty himself never takes
        // the keyboard, but a menu must, or it could not be used -- which is the
        // same bargain the tray icon's makes.
        private void ShowMenu()
        {
            var at = Native.Pointer();
            menu.Show(at.X, at.Y);
        }

        private Forms.NotifyIcon MakeTray(Drawing.Icon face)
        {
            var icon = new Forms.NotifyIcon { Icon = face, Text = Dev ? "Tatty (DEV)" : "Tatty", ContextMenuStrip = menu, Visible = true };
            icon.MouseClick += (_, e) => { if (e.Button == Forms.MouseButtons.Left) ToggleBubble(); };
            return icon;
        }

        // ------------------------------------------------------------ previews

        // Everything Tatty can do, by name, to be watched on purpose: the
        // performances, the poses he holds, what the stage throws about him, the
        // noises, and the two whole reactions as they really happen. This is the
        // catalogue of his repertoire -- a new trick belongs here as well, or
        // nobody will know he has it.
        //
        // A preview cuts in and winds back the clock that decides when he
        // fidgets, so what was picked is what is seen (Avatar.Preview).
        private Forms.ToolStripMenuItem PreviewMenu()
        {
            var preview = new Forms.ToolStripMenuItem("Preview");
            var items = preview.DropDownItems;
            var noises = new List<Forms.ToolStripItem>();
            var overQuestion = new List<Forms.ToolStripItem>(); // what would play over a waiting question

            void Does(string what, Act act)
            {
                var item = items.Add(what, null, (_, _) => tatty.Preview(act));
                if (act != Act.Alert) overQuestion.Add(item);
            }
            void Holds(string what, Pose pose)
            {
                var item = items.Add(what, null, (_, _) => tatty.Preview(pose));
                if (pose != Pose.Stand) overQuestion.Add(item);
            }
            void Hears(string what, Sounds.Cue cue) => noises.Add(items.Add(what, null, (_, _) => sounds.Preview(cue)));
            void Line() => items.Add(new Forms.ToolStripSeparator());

            Does("Hop", Act.Hop);
            Does("Wake with a start", Act.Startle);
            Does("Alert: a question waiting", Act.Alert);
            Does("Dance, foot to foot", Act.Dance);
            Does("Stretch", Act.Stretch);
            Does("Look about", Act.LookAround);
            Does("Celebrate", Act.Celebrate);
            Does("Celebrate, the big one", Act.CelebrateBig);
            Line();
            Holds("Stand up", Pose.Stand);
            Holds("Sit down", Pose.Sit);
            Holds("Fall asleep (Z's and all)", Pose.Asleep);
            Line();
            items.Add("Confetti", null, (_, _) => effects.Confetti(big: false));
            items.Add("Confetti, the big one", null, (_, _) => effects.Confetti(big: true));
            // The pulses are a state and not a one-off: the poll would put them
            // out again a second later if it didn't know they were wanted.
            var pulse = new Forms.ToolStripMenuItem("Pulse for an answer") { CheckOnClick = true };
            pulse.CheckedChanged += (_, _) => { demoPulse = pulse.Checked; effects.Asking(Waiting); };
            freshen += () => pulse.Checked = demoPulse;
            items.Add(pulse);
            Line();
            Hears("Chime: a question", Sounds.Cue.Question);
            Hears("Flourish: a milestone", Sounds.Cue.Milestone);
            Hears("Fanfare: all done", Sounds.Cue.Complete);
            Hears("Blip", Sounds.Cue.Blip);
            Line();
            // The whole reaction, exactly as a real one arrives.
            items.Add("A work unit validated", null, (_, _) => Celebrate(big: false));
            items.Add("A build complete", null, (_, _) => Celebrate(big: true));
            items.Add("A question arriving", null, (_, _) => Asked());

            // Nothing moves while his animations are off, and nothing is heard
            // while his sound is: saying so is kinder than doing nothing. Nor does
            // anything play over a question waiting for an answer.
            freshen += () =>
            {
                foreach (Forms.ToolStripItem item in items) item.Enabled = Motion.On;
                if (openAsks.Count > 0) foreach (var item in overQuestion) item.Enabled = false;
                foreach (var noise in noises) noise.Enabled = sounds.Enabled;
                preview.Enabled = Motion.On || sounds.Enabled;
            };
            return preview;
        }

        // Tatty's face is a file, assets/tatty.ico (drawn by tools/make-icon), built
        // into the exe as a resource and as its file icon, so the shell shows the
        // same face when he isn't running.
        // A dev build's is the orange one with the DEV band (the plain one when this exe has none).
        private static Stream FaceStream() =>
            (Dev ? typeof(App).Assembly.GetManifestResourceStream("tatty-dev.ico") : null)
            ?? typeof(App).Assembly.GetManifestResourceStream("tatty.ico")!;

        // The tray's own copy, at the size the tray asks for.
        private static Drawing.Icon MakeIcon()
        {
            using var stream = FaceStream();
            return new Drawing.Icon(stream, Forms.SystemInformation.SmallIconSize);
        }

        // The face for the taskbar button and for Alt-Tab: every size in the file,
        // so WPF picks the one that suits the window's DPI (WM_SETICON, small and big).
        private static ImageSource WindowIcon() =>
            BitmapFrame.Create(FaceStream(), BitmapCreateOptions.None, BitmapCacheOption.OnLoad);
    }
}
