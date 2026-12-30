using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Shapes;
using System.Windows.Threading;

namespace TtCompanion
{
    // How big the Tattys on the perch are: Full (a little Tatty each, with his feature's ID above
    // him), Small (just the Tattys, smaller) or Hidden (ducked behind the taskbar's edge with only
    // the tops of their heads showing, rising while the pointer is over them) or HiddenActive (the same, but
    // a Tatty that is busy or has a question for you stays up while he is).
    internal enum PerchSize { Full, Small, Hidden, HiddenActive }

    // The screen edge the perch is anchored to. Dragging keeps it on one of them and slides it along.
    internal enum PerchEdge { Bottom, Top, Left, Right }

    // A feature (or other work: a document review, a brainstorm…) on the perch, as /api/perch tells it
    // (server.py's "the taskbar perch"). Mode: the one it was started in (engineering, design, production,
    // qa), whose colour he wears; Kind: "feature" or what else it is; Open: the page it opens on (a hash
    // route); Chip: the short name above him.
    internal sealed class PerchFeature
    {
        public string Name = "", Title = "", Stage = "", Mode = "", Kind = "", Open = "", Chip = "";
        public string[] Tags = Array.Empty<string>();
        public string[] Asks = Array.Empty<string>();
        public int Decide; // decisions and validation checks waiting on the person (Decisions Needed), beside the session questions
        public bool Live, Pinned;
        public bool IsFeature => Kind.Length == 0 || Kind == "feature";
    }

    // The colours of the modes (App.xaml's TtAccent<Mode>). TtAccent itself is the mode open in the page;
    // a Tatty for work started in a mode wears that mode's colour instead, by a TtAccent of his own.
    internal static class ModeAccent
    {
        public static void Wear(FrameworkElement e, string mode)
        {
            if (string.IsNullOrEmpty(mode)) { e.Resources.Remove("TtAccent"); return; }
            var key = "TtAccent" + char.ToUpperInvariant(mode[0]) + mode.Substring(1);
            if (Application.Current?.TryFindResource(key) is Brush b) e.Resources["TtAccent"] = b;
            else e.Resources.Remove("TtAccent");
        }
    }

    // The taskbar perch: the project's own Tatty (the slot named "", under the project's name) and a
    // little Tatty for each of the project's running (or pinned) features beside him, standing along
    // the top edge of the taskbar beside the tray, on a ledge in the project's colour with its number
    // at the end. So a project has its perch whether or not any feature is on it. Each wears his feature's look and does what his feature's sessions
    // are doing (App.xaml.cs). A click opens the feature, a right-click has his menu (Pop out, Pin,
    // New look); one with a question pops out full size above the perch (App.xaml.cs), and his
    // place on the perch shows faintly until he is back.
    //
    // Every open project has a perch of its own (each tray app draws its own): they line up leftwards
    // from the tray, project 1 nearest it, through a small file each in %LOCALAPPDATA%\Tatty\perch.
    //
    // A transparent window: only what is drawn takes the mouse, so the strip between and above the
    // Tattys is the desktop's as before.
    internal sealed class PerchWindow : Window
    {
        private const double LedgeH = 4, Gap = 3, Pill = 18, Pad = 3;
        private const double FullScale = 0.42, SmallScale = 0.27;

        public event Action<string>? Clicked;
        public event Action<string>? RightClicked;
        // The perch was dragged somewhere: its edge, how far along it (0..1) and the monitor's name.
        public event Action<PerchEdge, double, string>? Dropped;

        private sealed class Slot
        {
            public string Name = "";
            public PerchFeature F = new PerchFeature();
            public readonly Canvas Wrap = new Canvas { Cursor = Cursors.Hand };
            public readonly Canvas Mover = new Canvas();
            public readonly TranslateTransform Duck = new TranslateTransform();
            public readonly TattyFigure Fig = new TattyFigure();
            public readonly Border Chip = new Border { CornerRadius = new CornerRadius(4), Padding = new Thickness(3, 0, 3, 0) };
            public readonly TextBlock ChipText = new TextBlock { FontFamily = new FontFamily("Segoe UI"), FontSize = 9, FontWeight = FontWeights.Bold, Foreground = Brushes.White, TextTrimming = TextTrimming.CharacterEllipsis };
            public readonly Border Badge = new Border { Width = 14, Height = 14, CornerRadius = new CornerRadius(7), Background = new SolidColorBrush(Color.FromRgb(0xC6, 0x28, 0x28)), BorderBrush = Brushes.White, BorderThickness = new Thickness(1.5), Visibility = Visibility.Collapsed };
            public readonly TextBlock BadgeText = new TextBlock { FontFamily = new FontFamily("Segoe UI"), FontSize = 9, FontWeight = FontWeights.Bold, Foreground = Brushes.White, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
            public string Art = "";
            public string Doing = "idle";
            public int Asks;
            public bool Out;
        }

        private readonly Canvas stage = new Canvas { ClipToBounds = true };
        private readonly Rectangle ledge = new Rectangle { RadiusX = 2, RadiusY = 2, Opacity = 0.85 };
        private readonly Border pill = new Border { Width = Pill, Height = 14, CornerRadius = new CornerRadius(7) };
        private readonly TextBlock pillText = new TextBlock { FontFamily = new FontFamily("Segoe UI"), FontSize = 9, FontWeight = FontWeights.ExtraBold, Foreground = Brushes.White, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
        private readonly List<Slot> slots = new();
        private readonly DispatcherTimer place = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
        private readonly DispatcherTimer duck = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(700) };
        private readonly string id;
        private PerchSize size = PerchSize.Full;
        private int number;
        private bool risen;

        // id: the project's (with ".dev" for a dev build), for the line-up's file.
        public PerchWindow(string id)
        {
            this.id = id;
            Title = "Tatty's perch";
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            Topmost = true;
            ShowInTaskbar = false;
            ShowActivated = false;
            ResizeMode = ResizeMode.NoResize;
            Width = 60;
            Height = 60;
            Content = stage;
            ledge.SetResourceReference(Shape.FillProperty, "TtAccent");
            pill.SetResourceReference(Border.BackgroundProperty, "TtAccent");
            pill.Child = pillText;
            pill.ToolTip = "This project's Tatty, and one for each feature running or pinned";
            stage.Children.Add(ledge);
            stage.Children.Add(pill);
            SourceInitialized += (_, _) => Native.MakeToolWindow(this, noActivate: true);
            place.Tick += (_, _) => Place();
            duck.Tick += (_, _) => { duck.Stop(); Rise(false); };
            MouseEnter += (_, _) => { duck.Stop(); Rise(true); };
            MouseLeave += (_, _) => { if (Ducks) duck.Start(); };
            IsVisibleChanged += (_, _) => { if (IsVisible) { place.Start(); Place(); } else { place.Stop(); PerchLineup.Leave(this.id); } };
            Closed += (_, _) => PerchLineup.Leave(this.id);
            PreviewMouseLeftButtonDown += (_, _) => { pressed = true; dragging = false; justDragged = false; pressAt = Native.Pointer(); };
            PreviewMouseMove += (_, e) => DragMove(e);
            PreviewMouseLeftButtonUp += (_, e) =>
            {
                pressed = false;
                if (!dragging) return;
                dragging = false;
                justDragged = true;
                ReleaseMouseCapture();
                e.Handled = true;
                Dropped?.Invoke(edge, along, screenName);
            };
        }

        // ------------------------------------------------------------ where it stands

        private PerchEdge edge = PerchEdge.Bottom;
        private double along = -1;
        private string screenName = "";
        private bool pressed, dragging, justDragged;
        private System.Drawing.Point pressAt;
        private bool Vertical => edge == PerchEdge.Left || edge == PerchEdge.Right;

        public PerchEdge Edge => edge;

        // Stand on an edge, this far along it (0..1; -1: the default, beside the tray) on this monitor.
        public void SetSpot(PerchEdge e, double a, string screen)
        {
            if (dragging) return;
            bool turn = e != edge;
            if (!turn && Math.Abs(a - along) < 0.0005 && screen == screenName) return;
            edge = e; along = a; screenName = screen;
            if (turn) Layout(); else Place();
        }

        // A press that moves far enough is a drag: the perch follows the pointer along whichever edge of the
        // monitor it is nearest, and is anchored to that one.
        private void DragMove(MouseEventArgs e)
        {
            if (!pressed || e.LeftButton != MouseButtonState.Pressed) return;
            var p = Native.Pointer();
            if (!dragging)
            {
                if (Math.Abs(p.X - pressAt.X) < 8 && Math.Abs(p.Y - pressAt.Y) < 8) return;
                dragging = true;
                CaptureMouse();
            }
            var (wa, name) = Native.WorkAreaAt(p);
            int dl = p.X - wa.Left, dr = wa.Right - p.X, dt = p.Y - wa.Top, db = wa.Bottom - p.Y;
            int near = Math.Min(Math.Min(dl, dr), Math.Min(dt, db));
            var to = near == db ? PerchEdge.Bottom : near == dt ? PerchEdge.Top : near == dl ? PerchEdge.Left : PerchEdge.Right;
            bool vertical = to == PerchEdge.Left || to == PerchEdge.Right;
            double k = Native.Scale(this);
            // after a turn the window is the other way round: size it for the new edge before working out where its end goes
            screenName = name;
            if (to != edge) { edge = to; Layout(); }
            int w = (int)Math.Ceiling(Width * k), h = (int)Math.Ceiling(Height * k);
            int offset = PerchLineup.OffsetFor(id, number, (int)(8 * k));
            int end = vertical ? p.Y + h / 2 + offset : p.X + w / 2 + offset;
            int from = vertical ? wa.Top : wa.Left, span = vertical ? wa.Height : wa.Width;
            along = Math.Clamp((end - from) / (double)Math.Max(1, span), 0.0, 1.0);
            Place();
        }

        public bool HasSlots => slots.Count > 0;
        public IEnumerable<string> Names => slots.Select(s => s.Name);

        public PerchSize Size
        {
            get => size;
            set { if (size == value) return; size = value; risen = false; Layout(); }
        }

        // How big the whole perch is drawn, from the Settings page's Taskbar perch slider (perchScale in Tatty's
        // settings.json, the same for every project): 1 is its own size, up to 2.5.
        public double Zoom
        {
            get => zoom;
            set
            {
                value = Math.Clamp(value, 0.5, 3);
                if (Math.Abs(zoom - value) < 0.001) return;
                zoom = value;
                stage.LayoutTransform = new ScaleTransform(zoom, zoom);
                Layout();
            }
        }

        private double zoom = 1;

        public void SetNumber(int n)
        {
            number = n;
            pillText.Text = n > 99 ? "99+" : n > 0 ? n.ToString() : "·";
            Place();
        }

        // The features to stand on the perch, in their order; a Tatty already standing keeps his
        // figure (and whatever he was in the middle of).
        public void Update(IReadOnlyList<PerchFeature> features)
        {
            var had = slots.ToDictionary(s => s.Name);
            var next = new List<Slot>();
            foreach (var f in features)
            {
                if (!had.TryGetValue(f.Name, out var s)) s = NewSlot(f.Name);
                s.F = f;
                next.Add(s);
            }
            foreach (var gone in slots.Where(s => !features.Any(f => f.Name == s.Name))) stage.Children.Remove(gone.Wrap);
            slots.Clear();
            slots.AddRange(next);
            foreach (var s in slots) Tell(s);
            Layout();
        }

        private Slot NewSlot(string name)
        {
            var s = new Slot { Name = name };
            s.Fig.ApplySaved(); // the project's own look until his feature's arrives
            s.Fig.HasBadge = false; // the perch's own badge is bigger than his would be at this size
            s.Mover.RenderTransform = s.Duck;
            s.Mover.Children.Add(s.Fig);
            s.Badge.Child = s.BadgeText;
            s.Mover.Children.Add(s.Badge);
            s.Chip.SetResourceReference(Border.BackgroundProperty, "TtAccent");
            s.Chip.Child = s.ChipText;
            s.Wrap.Children.Add(s.Mover);
            s.Wrap.Children.Add(s.Chip);
            ToolTipService.SetInitialShowDelay(s.Wrap, 250);
            s.Wrap.MouseLeftButtonUp += (_, e) => { e.Handled = true; if (justDragged) { justDragged = false; return; } Clicked?.Invoke(s.Name); };
            s.Wrap.MouseRightButtonUp += (_, e) => { e.Handled = true; s.Fig.Poke(); RightClicked?.Invoke(s.Name); };
            stage.Children.Add(s.Wrap);
            return s;
        }

        // The look his feature has (the page's bake of /api/perch's look). False when there's no such Tatty.
        public bool SetArt(string feature, string art)
        {
            var s = slots.FirstOrDefault(x => x.Name == feature);
            if (s == null) return false;
            if (s.Art != art && s.Fig.SetAvatar(art)) s.Art = art;
            return true;
        }

        public bool HasArt(string feature) => slots.Any(s => s.Name == feature && s.Art.Length > 0);

        // What his feature's sessions are doing (App.xaml.cs's Doing), and how many of its questions wait.
        public void SetDoing(string feature, string state, int asks)
        {
            var s = slots.FirstOrDefault(x => x.Name == feature);
            if (s == null) return;
            bool was = Up(s);
            s.Doing = state;
            s.Fig.SetActivity(state);
            if (s.Asks != asks) { s.Asks = asks; Tell(s); }
            else s.Wrap.ToolTip = Words(s);
            if (size == PerchSize.HiddenActive && was != Up(s)) Raise(animate: true);
        }

        // Popped out (App.xaml.cs stands him full size above the perch): his place shows faintly.
        public void SetOut(string feature, bool isOut)
        {
            var s = slots.FirstOrDefault(x => x.Name == feature);
            if (s == null || s.Out == isOut) return;
            s.Out = isOut;
            Tell(s);
        }

        // News for a Tatty that stays on the perch: he acts it out where he stands.
        public bool Alert(string feature)
        {
            var s = slots.FirstOrDefault(x => x.Name == feature);
            if (s == null || s.Out) return false;
            s.Fig.Alert();
            return true;
        }

        public bool Celebrate(string feature, bool big)
        {
            var s = slots.FirstOrDefault(x => x.Name == feature);
            if (s == null || s.Out) return false;
            s.Fig.Celebrate(big);
            return true;
        }

        public void Poke(string feature) => slots.FirstOrDefault(x => x.Name == feature)?.Fig.Poke();
        public void Stir() { foreach (var s in slots) s.Fig.Stir(); }

        // Where his figure is on the screen (physical pixels), for standing a popped-out Tatty above it.
        public System.Drawing.Rectangle? SlotRect(string feature)
        {
            var s = slots.FirstOrDefault(x => x.Name == feature);
            if (s == null || !IsVisible) return null;
            var r = Native.Rect(this);
            double k = Native.Scale(this) * zoom;
            int x = r.Left + (int)(Canvas.GetLeft(s.Wrap) * k);
            if (!Vertical && edge == PerchEdge.Bottom) return new System.Drawing.Rectangle(x, r.Top, (int)(SlotWidth * k), r.Height);
            return new System.Drawing.Rectangle(x, r.Top + (int)(Canvas.GetTop(s.Wrap) * k), (int)(SlotWidth * k), (int)(s.Wrap.Height * k));
        }

        private void Tell(Slot s)
        {
            s.ChipText.Text = s.Name.Length == 0 ? s.F.Title : s.F.Chip.Length > 0 ? s.F.Chip : ChipOf(s.Name); // (the project's own Tatty: the project's name)
            // his figure and chip in the colour of the mode his work was started in (the project's own Tatty: the mode open)
            ModeAccent.Wear(s.Wrap, s.Name.Length == 0 ? "" : s.F.Mode);
            s.Badge.Visibility = s.Asks > 0 ? Visibility.Visible : Visibility.Collapsed;
            s.BadgeText.Text = s.Asks > 1 ? (s.Asks > 9 ? "9+" : s.Asks.ToString()) : "!";
            s.Wrap.Opacity = s.Out ? 0.3 : s.Name.Length == 0 || s.F.Live || s.Asks > 0 ? 1 : 0.8;
            s.Wrap.ToolTip = Words(s);
        }

        // A feature's ID for its chip: a folder named "<ID> - <title>" shows the ID (the title is in the tooltip).
        private static string ChipOf(string name)
        {
            int cut = name.IndexOf(" - ", StringComparison.Ordinal);
            return cut > 0 ? name.Substring(0, cut) : name;
        }

        private static readonly Dictionary<string, string> Doings = new()
        {
            ["needs"] = "Waiting for you", ["oops"] = "A step just failed", ["delegating"] = "Handing work to helpers",
            ["reading"] = "Reading", ["writing"] = "Writing", ["running"] = "Running a command", ["thinking"] = "Thinking",
            ["waiting"] = "Waiting on a command",
        };

        private static string Words(Slot s)
        {
            var f = s.F;
            if (s.Name.Length == 0) // the project's own Tatty
            {
                var own = new List<string> { $"{f.Title}: this project's Tatty" };
                own.Add(Doings.TryGetValue(s.Doing, out var o) ? o : "Features join him here while they run, or when pinned");
                if (s.Asks > 0) own.Add(s.Asks == 1 ? "A question waits for you" : $"{s.Asks} questions wait for you");
                own.Add("Click to open Tatty · right-click for his menu");
                return string.Join("\n", own);
            }
            string doing = Doings.TryGetValue(s.Doing, out var d) ? d : f.Live ? "Between turns" : f.Pinned ? "Pinned: no session running" : "Resting: no session running";
            var lines = new List<string> { !f.IsFeature ? f.Title : f.Title.Length > 0 ? $"{f.Name} · {f.Title}" : f.Name };
            lines.Add(f.Stage.Length > 0 ? $"{f.Stage} · {doing}" : doing);
            if (s.Asks > 0) lines.Add(s.Asks == 1 ? "A question waits for you" : $"{s.Asks} questions wait for you");
            if (s.Out) lines.Add("Popped out: right-click to put him back");
            lines.Add("Click to open it · right-click for more");
            return string.Join("\n", lines);
        }

        // ------------------------------------------------------------ layout

        private double Scale => size == PerchSize.Small ? SmallScale : FullScale;
        // Full size: wide enough for the widest chip (up to MaxSlot; a longer one ends in "…"), so chips never overlap.
        private const double MaxSlot = 84;
        private double chipRoom, chipH = 15;

        // The labels' size, from the Settings page's slider (perchLabelScale): 1 is their own size. Where they go
        // follows the edge: above each Tatty on the bottom, below on the top, and on a side beside him, on the room side.
        public double LabelZoom
        {
            get => labelZoom;
            set
            {
                value = Math.Clamp(value, 0.5, 3);
                if (Math.Abs(labelZoom - value) < 0.001) return;
                labelZoom = value;
                Layout();
            }
        }

        private double labelZoom = 1;
        private double MaxLabel => MaxSlot * labelZoom;
        private double FigW => 104 * Scale + 2;
        private bool Beside => Vertical && size == PerchSize.Full;
        private double ChipW => Math.Clamp(chipRoom, 20, MaxLabel);
        private double SlotWidth => Beside ? FigW + 3 + ChipW
            : size == PerchSize.Full ? Math.Clamp(chipRoom, Math.Max(104 * Scale, 52), MaxLabel) : FigW;
        // the label's height when it sits above or below him (it shares his row on a side)
        private double LabelRow => size == PerchSize.Full && !Vertical ? chipH : 0;
        private double FigTop => edge == PerchEdge.Bottom ? LabelRow : 0;
        private double SlotH => LabelRow + Feet * Scale;
        // His feet: the ground between them is 100 down his drawing (TattyFigure.xaml's Robot), and they
        // stand on the ledge; what is below them (room to sit into) goes behind the taskbar.
        private const double Feet = TattyFigure.TopInset + 100;
        private double StageHeight => SlotH + LedgeH;
        // Hidden: ducked so that only his antenna (or hat) and the top of his head show over the taskbar's edge
        // (on a side, he slides in behind the ledge instead, and only part of him shows).
        private bool Ducks => size == PerchSize.Hidden || size == PerchSize.HiddenActive;
        private double DuckBy => Ducks ? (Vertical ? 104 * Scale * 0.6 : (Feet - (TattyFigure.TopInset + 42)) * Scale) : 0;
        private Vector DuckVec => edge switch
        {
            PerchEdge.Bottom => new Vector(0, DuckBy),
            PerchEdge.Top => new Vector(0, -DuckBy),
            PerchEdge.Left => new Vector(-DuckBy, 0),
            _ => new Vector(DuckBy, 0),
        };

        private void Layout()
        {
            chipRoom = 0;
            chipH = 15 * labelZoom;
            foreach (var s in slots)
            {
                s.ChipText.FontSize = 9 * labelZoom;
                s.Chip.Padding = new Thickness(3 * labelZoom, 0, 3 * labelZoom, 0);
                s.ChipText.MaxWidth = double.PositiveInfinity;
                s.Chip.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
                chipRoom = Math.Max(chipRoom, s.Chip.DesiredSize.Width + 2);
                chipH = Math.Max(chipH, s.Chip.DesiredSize.Height);
            }
            double sc = Scale, slotH = StageHeight - LedgeH, n = slots.Count;
            double w, h, ox, x0, y0, stepX, stepY;
            double pillLeft, pillTop, ledgeLeft, ledgeTop, ledgeW, ledgeH;
            if (Vertical)
            {
                // a column against the wall: the ledge is the wall's side of it, the pill on top
                w = Pad + SlotWidth + Pad + LedgeH;
                h = Pad + 14 + Gap + n * (slotH + Gap) + Pad;
                ox = edge == PerchEdge.Left ? LedgeH + Pad : Pad;
                x0 = ox; y0 = Pad + 14 + Gap;
                stepX = 0; stepY = slotH + Gap;
                pillLeft = ox + (SlotWidth - Pill) / 2; pillTop = Pad;
                ledgeLeft = edge == PerchEdge.Left ? 0 : w - LedgeH + 1; ledgeTop = Pad;
                ledgeW = LedgeH - 1; ledgeH = h - Pad * 2;
            }
            else
            {
                w = Pad + Pill + Gap + n * (SlotWidth + Gap) + Pad;
                h = StageHeight;
                bool top = edge == PerchEdge.Top;
                x0 = Pad + Pill + Gap; y0 = top ? LedgeH : 0;
                stepX = SlotWidth + Gap; stepY = 0;
                pillLeft = Pad; pillTop = top ? LedgeH + 2 : h - LedgeH - 14 - 2;
                ledgeLeft = Pad; ledgeTop = top ? 1 : h - LedgeH;
                ledgeW = w - Pad * 2; ledgeH = LedgeH - 1;
            }
            Width = w * zoom;
            Height = h * zoom;
            stage.Width = w;
            stage.Height = h;
            Canvas.SetLeft(ledge, ledgeLeft);
            Canvas.SetTop(ledge, ledgeTop);
            ledge.Width = ledgeW;
            ledge.Height = ledgeH;
            Canvas.SetLeft(pill, pillLeft);
            // Hidden: they duck behind the ledge (the taskbar's edge), so it is drawn in front of them
            Panel.SetZIndex(ledge, Ducks ? 10 : 0);
            Panel.SetZIndex(pill, 11);
            Canvas.SetTop(pill, pillTop);
            double x = x0, y = y0;
            var duckTo = DuckVec;
            foreach (var s in slots)
            {
                // scaled as he is drawn, from his top left: as a LayoutTransform inside a Canvas, a figure added
                // once the perch was up kept his full-size layout box and was drawn centred in it, below the ledge
                s.Fig.RenderTransform = new ScaleTransform(sc, sc);
                s.Wrap.Width = SlotWidth;
                // (standing on the bottom edge the slot runs down through the ledge, as it always has)
                s.Wrap.Height = Vertical || edge == PerchEdge.Top ? slotH : h;
                Canvas.SetLeft(s.Wrap, x);
                Canvas.SetTop(s.Wrap, y);
                // (beside him on a side: the label on the room side, him against the wall)
                Canvas.SetLeft(s.Mover, Beside ? (edge == PerchEdge.Left ? 0 : SlotWidth - FigW) + (FigW - 104 * sc) / 2 : (SlotWidth - 104 * sc) / 2);
                Canvas.SetTop(s.Mover, FigTop);
                Canvas.SetLeft(s.Badge, 82 * sc - 7);
                Canvas.SetTop(s.Badge, (TattyFigure.TopInset + 22) * sc - 7);
                s.Chip.Visibility = size == PerchSize.Full ? Visibility.Visible : Visibility.Collapsed;
                double room = Beside ? ChipW : SlotWidth;
                s.ChipText.MaxWidth = Math.Max(4, room - 6 * labelZoom); // (its padding)
                s.Chip.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
                double cw = s.Chip.DesiredSize.Width;
                Canvas.SetLeft(s.Chip, Beside ? (edge == PerchEdge.Left ? FigW + 3 : ChipW - cw) : Math.Max(0, (SlotWidth - cw) / 2));
                Canvas.SetTop(s.Chip, Beside ? Math.Max(0, (TattyFigure.TopInset + 45) * sc - s.Chip.DesiredSize.Height / 2)
                    : edge == PerchEdge.Top ? Feet * sc : 0);
                s.Duck.BeginAnimation(TranslateTransform.XProperty, null);
                s.Duck.BeginAnimation(TranslateTransform.YProperty, null);
                var at = Up(s) ? new Vector(0, 0) : duckTo;
                s.Duck.X = at.X;
                s.Duck.Y = at.Y;
                x += stepX; y += stepY;
            }
            Place();
        }

        // Hidden: up they come while the pointer is over them, and back down a moment after it leaves.
        // HiddenActive: a Tatty that is busy, or has a question waiting, stays up as well.
        private void Rise(bool up)
        {
            risen = up && Ducks;
            Raise(animate: true);
        }

        // Whether this Tatty stands up out of his hiding place just now.
        private bool Up(Slot s) => !Ducks || risen || (size == PerchSize.HiddenActive && (s.Asks > 0 || (s.Doing != "idle" && s.Doing.Length > 0)));

        private void Raise(bool animate)
        {
            foreach (var s in slots)
            {
                var to = Up(s) ? new Vector(0, 0) : DuckVec;
                if (animate && Motion.On)
                {
                    var ease = new QuadraticEase();
                    var span = TimeSpan.FromMilliseconds(Up(s) ? 180 : 260);
                    s.Duck.BeginAnimation(TranslateTransform.XProperty, new DoubleAnimation(to.X, span) { EasingFunction = ease });
                    s.Duck.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(to.Y, span) { EasingFunction = ease });
                }
                else
                {
                    s.Duck.BeginAnimation(TranslateTransform.XProperty, null);
                    s.Duck.BeginAnimation(TranslateTransform.YProperty, null);
                    s.Duck.X = to.X; s.Duck.Y = to.Y;
                }
            }
        }

        // Where it stands: by default on the taskbar's top edge, its right end beside the tray (or at the work
        // area's bottom right when the taskbar is elsewhere); dragged, anchored to the edge chosen and this far
        // along it. Either way left of (or, up a side, above) the perches of the projects numbered before this one.
        public void Place()
        {
            if (!IsVisible) return;
            var (work, bottom, trayLeft) = Native.Taskbar();
            double k = Native.Scale(this);
            int w = (int)Math.Ceiling(Width * k), h = (int)Math.Ceiling(Height * k);
            PerchLineup.Say(id, number, Vertical ? h : w);
            int offset = PerchLineup.OffsetFor(id, number, (int)(8 * k));
            var wa = Native.WorkAreaNamed(screenName) ?? work;
            if (Vertical)
            {
                int end = (along < 0 ? wa.Bottom - 16 : wa.Top + (int)(along * wa.Height)) - offset;
                int y = Math.Clamp(end - h, wa.Top, Math.Max(wa.Top, wa.Bottom - h));
                Native.SetBounds(this, edge == PerchEdge.Left ? wa.Left : wa.Right - w, y, w, h);
                return;
            }
            int right = along < 0 && edge == PerchEdge.Bottom && screenName.Length == 0
                ? (bottom ? trayLeft - 6 : wa.Right - 16) - offset
                : (along < 0 ? wa.Right - 16 : wa.Left + (int)(along * wa.Width)) - offset;
            int left = Math.Clamp(right - w, wa.Left, Math.Max(wa.Left, wa.Right - w));
            Native.SetBounds(this, left, edge == PerchEdge.Top ? wa.Top : wa.Bottom - h, w, h);
        }
    }

    // The perches of the open projects, side by side: each says where it is (its number and width)
    // in a file of its own, and stands left of every fresh one numbered before it.
    internal static class PerchLineup
    {
        private static string Dir => System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Tatty", "perch");
        private static string FileOf(string id) => System.IO.Path.Combine(Dir, id + ".json");
        private static readonly Dictionary<string, (int, int)> said = new();
        private static DateTime lastSaid;

        public static void Say(string id, int number, int width)
        {
            if (said.TryGetValue(id, out var was) && was == (number, width) && DateTime.UtcNow - lastSaid < TimeSpan.FromSeconds(5)) return;
            try
            {
                Directory.CreateDirectory(Dir);
                File.WriteAllText(FileOf(id), JsonSerializer.Serialize(new { number, width, pid = Environment.ProcessId }));
                said[id] = (number, width);
                lastSaid = DateTime.UtcNow;
            }
            catch (Exception) { }
        }

        public static void Leave(string id)
        {
            said.Remove(id);
            try { File.Delete(FileOf(id)); } catch (Exception) { }
        }

        // The room the perches before this one take (physical pixels, with a gap after each).
        public static int OffsetFor(string id, int number, int gap)
        {
            int sum = 0;
            try
            {
                if (!Directory.Exists(Dir)) return 0;
                foreach (var file in Directory.GetFiles(Dir, "*.json"))
                {
                    var other = System.IO.Path.GetFileNameWithoutExtension(file);
                    if (other == id || DateTime.UtcNow - File.GetLastWriteTimeUtc(file) > TimeSpan.FromSeconds(20)) continue;
                    using var doc = JsonDocument.Parse(File.ReadAllText(file));
                    var r = doc.RootElement;
                    int n = r.GetProperty("number").GetInt32(), w = r.GetProperty("width").GetInt32(), pid = r.GetProperty("pid").GetInt32();
                    if (!Alive(pid)) continue;
                    if (n < number || (n == number && string.CompareOrdinal(other, id) < 0)) sum += w + gap;
                }
            }
            catch (Exception) { }
            return sum;
        }

        private static bool Alive(int pid)
        {
            try { using var p = Process.GetProcessById(pid); return !p.HasExited; }
            catch (Exception) { return false; }
        }
    }
}
