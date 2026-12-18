using System;
using System.Windows;
using System.Windows.Input;

namespace TtCompanion
{
    // Tatty on the desktop: one TattyFigure in a window of his own. He lives his own small life
    // (Avatar.cs), and shows a badge when something waits for an answer. A click toggles the
    // bubble; a drag moves him (and the bubble).
    //
    // The project's own Tatty wears the shop's look, kept between runs (saved). A Tatty popped out
    // of the taskbar perch is one of these too, wearing his feature's look (PerchWindow, App.xaml.cs).
    public partial class TattyWindow : Window
    {
        // The strips of empty window above and below the drawing (TattyFigure's).
        public const double TopInset = TattyFigure.TopInset, BottomInset = TattyFigure.BottomInset;

        public event Action? Clicked;
        public event Action? Moved;
        public event Action? RightClicked;

        private readonly bool saved;

        public TattyWindow() : this(true) { }

        // saved: the project's own Tatty, in the look the shop last gave him (AvatarArt.Saved), and
        // every new look is kept for next time. A perch Tatty's look is his feature's and isn't kept.
        public TattyWindow(bool saved)
        {
            this.saved = saved;
            InitializeComponent();
            if (saved) Figure.ApplySaved();
            SourceInitialized += (_, _) => Native.MakeToolWindow(this, noActivate: true);
            MouseLeftButtonDown += OnMouseDown;
            // His own menu, the same one the tray icon has: everything about him
            // is where he is, rather than down in the corner of the screen.
            MouseRightButtonUp += (_, e) => { e.Handled = true; Figure.Poke(); RightClicked?.Invoke(); };
        }

        public void SetActivity(string state) => Figure.SetActivity(state);
        public void SetNumber(int number) => Figure.SetNumber(number);

        // What he looks like now, from the page (avatar.js's bake).
        public void SetAvatar(string? text)
        {
            if (Figure.SetAvatar(text) && saved) AvatarArt.Save(text!);
        }

        public bool HasBadge { set => Figure.HasBadge = value; }

        internal Pose Pose => Figure.Pose;
        internal event Action<Pose>? PoseChanged
        {
            add => Figure.PoseChanged += value;
            remove => Figure.PoseChanged -= value;
        }

        public void Poke() => Figure.Poke();
        public void Stir() => Figure.Stir();
        public void Hop() => Figure.Hop();
        public void Alert() => Figure.Alert();
        public void Celebrate(bool big) => Figure.Celebrate(big);
        internal void Preview(Act act) => Figure.Preview(act);
        internal void Preview(Pose pose) => Figure.Preview(pose);

        private void OnMouseDown(object sender, MouseButtonEventArgs e)
        {
            Figure.Poke();
            var before = Native.Rect(this);
            try { DragMove(); } catch (InvalidOperationException) { return; }
            var after = Native.Rect(this);
            if (Math.Abs(after.Left - before.Left) < 4 && Math.Abs(after.Top - before.Top) < 4) Clicked?.Invoke();
            else Moved?.Invoke();
        }
    }
}
