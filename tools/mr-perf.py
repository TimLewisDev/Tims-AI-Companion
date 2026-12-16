#!/usr/bin/env python3
"""mr-perf.py: measure how smooth the merge request page is (web/mrs.js, web/mr.js, web/chat.js) in a headless
browser at this machine's 4K-at-200% pixel load (1920x1080 CSS px, device scale 2, software raster, so the numbers
are pessimistic but compare run to run). It starts Tatty's own server on throwaway state, loads the page, stands the
page's api() in for a made-up request (many comment threads, recommendations, failing checks, a long working chat),
then runs scripted scenarios and reports, for each: main-thread time (script / layout / style recalc), frames the page
asked for, the longest gap between frames, how long a click took to reach a frame, and what the trace says was
painted and rastered. Nothing is written outside a temp folder; nothing is sent anywhere. Standard library only.

There is one page (#mrs/<key>); `mr` is it reached from a feature (its route finds the key), as the request's author,
with Make this change ticks; `mrs` is it from the Merge requests list, with the work session.

usage: mr-perf.py <browser exe> [--page mrs|mr|both] [--only a,b] [--threads 24] [--messages 80]
                  [--inject-css preset,...] [--out file.json] [--list]
       mr-perf.py --compare a.json b.json
--inject-css lays a what-if over the page first (see PRESETS), no app change.
"""

import base64
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
WT = HERE.parent


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, HERE / file)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


wb = load("wbperf", "whiteboard-perf.py")   # its Cdp client, connect() and trace()
pc = wb.pc

PRESETS = {
    "no-backdrop-motion": ".ag-ml { animation: none !important; }",
    "no-pulses": ".mr-page *, .mr-page *::before, .mr-page *::after { animation: none !important; }",
    "no-mr-motion": ".mr-page *, .mrs-page *, .mr-page *::before, .mrs-page *::before { animation: none !important; transition: none !important; }",
    "no-everything": "*, *::before, *::after { animation: none !important; transition: none !important; }",
}

# ------------------------------------------------------------------ the made-up requests

FIXTURE = r"""
(() => {
  const N = %(threads)d, M = %(messages)d;
  const KEY = 'gitlab-group_proj-5';
  const note = (id, author, body) => ({ id, author, body, created: '2026-12-01T10:00:00Z', url: '' });
  const para = 'The `WidgetFactory.Build()` call in src/core/widget_factory.cs allocates on every frame, so **please** hoist it out of `Update()`. See also the guard in `Guard.Check(x)` and the note above about fooBar_baz.';
  const threads = [];
  for (let i = 0; i < N; i++) {
    threads.push({ id: 'd' + i, url: 'https://host.example/mr/5#d' + i, path: 'src/dir' + (i %% 6) + '/file' + i + '.cs', line: 10 + i, resolved: i %% 9 === 8, resolvable: true, outdated: i %% 7 === 3, hunk: '',
      notes: [note('n' + i + 'a', 'sam', para + '\n\n- first point\n- second point with `code`\n\n```cs\nvar w = Factory.Build(x);\n```'), note('n' + i + 'b', 'me', 'Done, thanks. ' + para)] });
  }
  const files = [];
  for (let i = 0; i < 150; i++) files.push({ path: 'src/dir' + (i %% 12) + '/sub/file' + i + '.cs', status: i %% 5 ? 'modified' : 'added', add: 3 + i %% 40, del: i %% 17 });
  const mr = { provider: 'gitlab', kind: 'gitlab', id: '5', url: 'https://host.example/mr/5', title: 'Ship steering: combat shape for squadrons and gunships', description: 'Adds a **combat shape**.\n\n' + 'It is long. '.repeat(60),
    state: 'opened', draft: false, author: 'me', source: 'feature/x', target: 'main', sha: 'abcdef0123456789', pipeline: { status: 'failed', url: '' },
    assignees: ['me'], labels: ['bug', 'ui', 'ships'], milestone: 'Sprint 4', created: '2026-11-30T10:00:00Z', updated: '2026-12-02T10:00:00Z', commits: 9,
    reviewers: [{ name: 'sam', state: 'changes', at: '2026-12-01T10:00:00Z' }, { name: 'robin', state: 'approved', at: '' }, { name: 'kim', state: 'pending', at: '' }],
    approvals: { have: 1, need: 2 }, mergeable: { status: 'blocked', reasons: ['Comments are still unresolved.'] },
    checks: [{ name: 'unit-tests', status: 'failed', url: '', note: 'test' }, { name: 'lint', status: 'passed', url: '', note: 'check' }, { name: 'build', status: 'running', url: '', note: 'build' }],
    stats: { add: 4100, del: 900, files: files.length }, files, threads, fetched: 1 };
  window.__perf = { KEY, N, M, mr, sent: [] };

  // ---- the Merge requests page (mrs.js)
  const replies = {};
  for (let i = 0; i < N; i += 2) replies['d' + i] = { text: '', recommendation: { action: i %% 4 ? 'act' : 'rebut', summary: 'The guard is missing.', reasoning: 'Line 2 of `widget.cs` calls `Widget.Get()` with no null check.\n\n- one\n- two' } };
  window.__perf.one = { mr: { ...mr, author: 'me' }, why: '', state: { replies, pending: [], review: null, rereview: null, chats: [] }, busy: [], step: {}, repo: 'C:/work/repo', kind: 'gitlab', roles: ['author'], asked: false, snapshot: true, link: '',
    again: [], work: { branch: 'feature/x', target: 'main', repo: 'C:/work/repo', dir: 'C:/work/repo', current: 'feature/x', can: true, why: '', switch: false,
      state: { dirty: 2, conflicts: [], merging: false, rebasing: false, error: '' }, unpushed: [{ sha: 'abc1234', subject: 'x' }], behind: 0, onRemote: true, remote: 'origin' } };
  const msgs = [];
  for (let i = 0; i < M; i++) {
    msgs.push(i %% 2 ? { role: 'claude', ts: 100 + i, steps: ['Read widget.cs', 'Edit widget.cs'], text: 'I changed `widget.cs`:\n\n```diff\n-var a = 1;\n+var a = 2;\n```\n\n' + para + '\n\n1. one\n2. two\n3. three' } : { role: 'you', ts: 100 + i, text: 'Please do the next thing, number ' + i });
  }
  window.__perf.chat = { id: 'c-work', kind: 'mrwork', mr: KEY, feature: '', project: 'C:/work/repo', branch: 'feature/x', title: 'Working', busy: false, step: '', cost: 0, context: null, messages: msgs };
  window.__perf.listBox = { groups: { needs: [], mine: [], watching: [] }, counts: { total: 0, needsMe: 0, unread: 0 }, kind: 'gitlab', host: 'h', path: 'group/proj', repo: 'C:/work/repo', me: 'me', fetched: 1, unsupported: false, why: '', poll: 5, alerts: true, model: '', read: true };

  // ---- reached from a feature (mr.js finds the key): the same request with rich recommendations to tick
  const mstate = {};
  for (let i = 0; i < N; i += 2) mstate['d' + i] = { text: '', edited: false, selected: false, result: null, recommendation: { action: 'act', seen: 2, summary: 'The null guard is missing.', points: ['Line 2 of `widget.cs` calls `Widget.Get()` with no null check.', 'Nothing else guards it: see WidgetFactory.Build.'],
      change: { steps: ['Return early in `Widget.Get()`.', 'Add a test in tests/widget_test.cs.'], files: ['src/widget.cs', 'tests/widget_test.cs'] }, draftReply: 'Good catch.' } };
  window.__perf.featureOne = { ...window.__perf.one, feature: 'Demo', state: { replies: mstate, pending: [], review: null, rereview: null, chats: [], changes: null } };
  window.__perf.useFeature = () => { window.__perf.one = window.__perf.featureOne; };

  window.__perf.real = window.api;
  window.api = async (path, body) => {
    const p = window.__perf;
    if (path.startsWith('/api/mrs?')) return JSON.parse(JSON.stringify(p.listBox));
    if (path.startsWith('/api/mrs/one?')) { p.oneCalls = (p.oneCalls || 0) + 1; return JSON.parse(JSON.stringify(p.one)); }
    if (path.startsWith('/api/mrs/diff?') || path.startsWith('/api/mr/diff?')) return { path: 'x', binary: false, cut: false, threads: [], hunks: [{ oldStart: 1, oldLines: 3, newStart: 1, newLines: 4, lines: [' a', '-b', '+B', ' c', '+d'] }] };
    if (path === '/api/mrs/work/chat') return { chat: JSON.parse(JSON.stringify(p.chat)), reused: true };
    if (path.startsWith('/api/chat?')) { p.chatCalls = (p.chatCalls || 0) + 1; return JSON.parse(JSON.stringify(p.chat)); }
    if (path.startsWith('/api/mr/key?')) return { key: KEY, why: '', link: '' };
    if (path.startsWith('/api/mrs/state?')) { p.lights = (p.lights || 0) + 1; return { state: JSON.parse(JSON.stringify(p.one.state)), busy: [], step: {} }; }
    if (path === '/api/mrs/select') {
      const st = p.one.state.replies[body.tid] || (p.one.state.replies[body.tid] = { text: '', edited: false, selected: false, result: null, recommendation: null });
      st.selected = body.on; return { ok: true, waiting: false, reply: JSON.parse(JSON.stringify(st)) };
    }
    if (path.startsWith('/api/mrs/')) { p.sent.push([path, body]); return { ok: true }; }
    return p.real(path, body);
  };
  return 1;
})()
"""

# in-page helpers: a frame recorder, a click timer, a scripted scroll
HELPERS = r"""
(() => {
  const two = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.__h = {
    two,
    // click (or run fn) and report ms until the frame after the next one has begun, and the synchronous part
    async timed(fn) { const t0 = performance.now(); fn(); const sync = performance.now() - t0; await two(); return { sync: +sync.toFixed(1), total: +(performance.now() - t0).toFixed(1) }; },
    rec: null,
    start() { const ts = []; let on = true; const f = t => { if (!on) return; ts.push(t); requestAnimationFrame(f); }; requestAnimationFrame(f); this.rec = { ts, stop: () => { on = false; return ts; } }; },
    stop() {
      const ts = this.rec.stop(), gaps = ts.slice(1).map((t, i) => t - ts[i]).sort((a, b) => a - b);
      const q = x => gaps.length ? +gaps[Math.min(gaps.length - 1, Math.round(x * (gaps.length - 1)))].toFixed(1) : null;
      return { frames: ts.length, gapP50: q(0.5), gapP95: q(0.95), gapMax: q(1), over50: gaps.filter(g => g > 50).length };
    },
    sleep: ms => new Promise(r => setTimeout(r, ms)),
    scroller() { return document.scrollingElement; },
  };
  return 1;
})()
"""

METRICS = ["TaskDuration", "ScriptDuration", "LayoutDuration", "RecalcStyleDuration", "LayoutCount", "RecalcStyleCount", "Nodes"]


def metrics(p):
    got = p.call("Performance.getMetrics")["metrics"]
    return {m["name"]: m["value"] for m in got}


def diff(a, b):
    out = {}
    for k in METRICS:
        v = b.get(k, 0) - a.get(k, 0)
        out[k] = round(v * 1000, 1) if k.endswith("Duration") else round(v)
    return out


# ------------------------------------------------------------------ browser and server

class Rig:
    def __init__(self, edge, inject, threads, messages):
        self.edge, self.inject, self.threads, self.messages = edge, inject, threads, messages
        self.tmp = Path(tempfile.mkdtemp(prefix="mrperf-"))
        self.server = self.browser = self.p = None
        self.profile = Path(tempfile.mkdtemp(prefix="mrperf-profile-"))   # the browser's own folder (about 230 MB a run): removed on close

    def start_server(self):
        t = self.tmp
        shutil.copytree(WT / "tools" / "fixtures" / "tatty-root", t / "root")
        env = dict(os.environ, TATTY_HOME=str(t / "home"), TATTY_ROOT=str(t / "root"), CLAUDE_CONFIG_DIR=str(t / "claude"), TT_EVENTS_HOME=str(t / "events"),
                   TT_WORKFLOW_HOME=str(t / "workflow"), LOCALAPPDATA=str(t / "localappdata"), TATTY_DRYRUN="1", TATTY_UPDATE_FIRST="100000",
                   TATTY_CLAUDE=str(t / "none-claude"), TT_CONFIG_DIR=str(t / "ttconfig"), TT_LLMS_HOME=str(t / "llms"),
                   TATTY_TOOLBOX=os.environ.get("TATTY_TOOLBOX", "P:/Claude/Tims-AI-Toolbox"))
        for d in ("localappdata", "claude/sessions", "home"):
            (t / d).mkdir(parents=True, exist_ok=True)
        self.server = subprocess.Popen([sys.executable, "-I", str(WT / "plugins/tatty/app/server.py"), "serve", "--cwd", str(t / "root")], env=env,
                                       stdout=open(t / "server.log", "w"), stderr=subprocess.STDOUT)
        for _ in range(100):
            f = t / "home" / "server.json"
            if f.exists():
                try:
                    return json.loads(f.read_text())["url"]
                except ValueError:
                    pass
            time.sleep(0.2)
        raise RuntimeError("the server never came up: see " + str(t / "server.log"))

    def open(self, url):
        port = 9100 + os.getpid() % 500
        flags = ["--no-first-run", "--no-default-browser-check", f"--user-data-dir={self.profile}", f"--remote-debugging-port={port}",
                 "--headless=new", "--disable-gpu", "--window-size=1920,1080", "--force-device-scale-factor=2",
                 "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling"]
        self.browser = subprocess.Popen([self.edge, *flags, "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.p, _, _ = wb.connect(port, url)
        if not self.p:
            raise RuntimeError("the browser's DevTools port never answered")
        p = self.p
        p.call("Runtime.enable")
        p.call("Performance.enable")
        p.ws.settimeout(60)
        try:
            p.call("Emulation.setFocusEmulationEnabled", enabled=True)
        except RuntimeError:
            pass
        p.call("Emulation.setDeviceMetricsOverride", width=1920, height=1080, deviceScaleFactor=2, mobile=False)
        p.call("Page.navigate", url=url)
        time.sleep(2.0)
        # a person's motion switch is on; this machine's headless browser says reduced motion, which the app ignores (style.css)
        p.js("localStorage.removeItem('tt-juice'); 1")
        return p

    def inject_css(self):
        css = " ".join(PRESETS[x] for x in self.inject)
        self.p.js("(() => { let s = document.getElementById('perf-inject'); if (!s) { s = document.createElement('style'); s.id = 'perf-inject'; document.head.append(s); } s.textContent = %s; return 1; })()" % json.dumps(css))

    def fixture(self):
        self.p.js(FIXTURE % {"threads": self.threads, "messages": self.messages})
        self.p.js(HELPERS)

    def close(self):
        for proc in (self.browser, self.server):
            if proc:
                proc.terminate()
                try:
                    proc.wait(10)
                except subprocess.TimeoutExpired:
                    proc.kill()
        shutil.rmtree(self.tmp, ignore_errors=True)
        for _ in range(10):   # (the browser's helper processes let go of the folder a moment after it exits)
            shutil.rmtree(self.profile, ignore_errors=True)
            if not self.profile.exists():
                break
            time.sleep(0.5)


def ready(p, expr, seconds=15):
    return wb.wait(p, expr, seconds)


# ------------------------------------------------------------------ what the trace says

NAMES = ["Paint", "RasterTask", "Layerize", "UpdateLayer", "Commit", "BeginMainThreadFrame", "UpdateLayoutTree", "Layout", "PrePaint"]


def summarise(events):
    pname, tname = {}, {}
    for e in events:
        if e.get("ph") == "M":
            if e.get("name") == "process_name":
                pname[e["pid"]] = e.get("args", {}).get("name", "")
            elif e.get("name") == "thread_name":
                tname[(e["pid"], e.get("tid"))] = e.get("args", {}).get("name", "")
    renderer = next((e["pid"] for e in events if e.get("ph") == "M" and e.get("name") == "thread_name" and e.get("args", {}).get("name") == "CrRendererMain"), None)
    gpu = {pid for pid, n in pname.items() if n.startswith("GPU")}
    out = {n: {"n": 0, "ms": 0.0} for n in NAMES}
    graster = {"n": 0, "ms": 0.0}
    drawn = 0
    for e in events:
        n = e.get("name")
        if e.get("pid") == renderer and n in out and e.get("ph") == "X":
            out[n]["n"] += 1
            out[n]["ms"] += e.get("dur", 0) / 1000
        elif e.get("pid") in gpu and n and "Raster" in n and e.get("ph") == "X":
            graster["n"] += 1
            graster["ms"] += e.get("dur", 0) / 1000
        if n in ("Display::DrawAndSwap", "DrawAndSwap") and e.get("ph") in ("X", "B", "b"):
            drawn += 1
        if n == "DrawFrame" and e.get("ph") in ("X", "B"):
            drawn += 0
    res = {k: {"n": v["n"], "ms": round(v["ms"], 1)} for k, v in out.items() if v["n"]}
    res["gpuRaster"] = {"n": graster["n"], "ms": round(graster["ms"], 1)}
    res["swaps"] = drawn
    return res


# ------------------------------------------------------------------ scenarios

def run_traced(p, js_expr, seconds=None):
    """js_expr (an async expression returning a value) while tracing; (value, metric deltas, trace summary)."""
    box = {}

    def body():
        m0 = metrics(p)
        box["v"] = p.js(js_expr) if js_expr else (time.sleep(seconds) or None)
        box["m"] = diff(m0, metrics(p))
    raw, events = wb.trace(p, body)
    return box.get("v"), box.get("m"), summarise(events)


def idle(p, seconds=4):
    p.js("window.__h.sleep(400)")
    return run_traced(p, None, seconds)


def untraced(p, js_expr):
    m0 = metrics(p)
    v = p.js(js_expr)
    return v, diff(m0, metrics(p))


CLICK_ALL = r"""
(async () => {
  const h = window.__h, out = [];
  for (const sel of %(tabs)s) {
    const b = document.querySelector(sel);
    if (!b) { out.push({ sel, error: 'missing' }); continue; }
    out.push({ sel, ...(await h.timed(() => b.click())) });
    await h.sleep(60);
  }
  return out;
})()
"""

SCROLL = r"""
(async () => {
  const h = window.__h, s = document.scrollingElement, start = s.scrollTop;
  h.start();
  const max = Math.max(1, s.scrollHeight - innerHeight);
  for (let i = 0; i < 90; i++) { s.scrollTop = Math.min(max, start + i * 70); await new Promise(r => requestAnimationFrame(r)); }
  for (let i = 0; i < 90; i++) { s.scrollTop = Math.max(0, s.scrollTop - 70); await new Promise(r => requestAnimationFrame(r)); }
  return h.stop();
})()
"""

# real mouse moves over the cards, from outside the page (DevTools input), so hover styles and transitions run
def hover(p, selector, count=40):
    pts = p.js("""(() => { const cs = [...document.querySelectorAll(%s)].filter(c => { const r = c.getBoundingClientRect(); return r.bottom > 60 && r.top < innerHeight - 20; }).slice(0, 8);
        return cs.map(c => { const r = c.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + Math.min(40, r.height / 2))]; }); })()""" % json.dumps(selector))
    if not pts:
        return {"error": "nothing to hover"}
    p.js("window.__h.start(); 1")
    t0 = time.time()
    for i in range(count):
        x, y = pts[i % len(pts)]
        p.call("Input.dispatchMouseEvent", type="mouseMoved", x=x, y=y)
        time.sleep(0.03)
    got = p.js("window.__h.stop()")
    got["wallMs"] = round((time.time() - t0) * 1000)
    return got


def scenarios_mrs(rig, phase):
    p = rig.p
    res = {}
    key = "gitlab-group_proj-5"
    p.js(f"location.hash = '#mrs/{key}/discussion'; 1")
    if not ready(p, "!!document.querySelector('.mrs-detail .mr-thread')"):
        return {"error": "the request page never drew"}
    p.js("window.__h.sleep(600)")
    if phase == "idle":   # a browser's first trace only: later ones leave it drawing next to nothing (see whiteboard-perf's Target)
        res["idle"] = dict(zip(("v", "main", "trace"), idle(p)))
        res["idle"].pop("v")
        return res
    tabs = [".mr-tabs [data-tab=files]", ".mr-tabs [data-tab=discussion]", ".mr-tabs [data-tab=overview]", ".mr-tabs [data-tab=review]", ".mr-tabs [data-tab=discussion]"] * 2
    v, m = untraced(p, CLICK_ALL % {"tabs": json.dumps(tabs)})
    res["tabs"] = {"clicks": v, "main": m, "totalP50": sorted(x["total"] for x in v if "total" in x)[len(v) // 2], "totalMax": max(x.get("total", 0) for x in v)}
    p.js("document.querySelector('.mr-tabs [data-tab=discussion]').click(); window.__h.sleep(300)")
    v, m = untraced(p, SCROLL)
    res["scroll"] = {**v, "main": m}
    p.js("document.scrollingElement.scrollTop = 0; window.__h.sleep(200)")
    res["hover"] = hover(p, ".mrs-detail .mr-thread")
    # opening the work session
    p.js("window.__perf.chatCalls = 0; 1")
    v, m = untraced(p, "(async () => { const h = window.__h; const r = await h.timed(() => document.querySelector('#mrs-work-open').click()); await h.sleep(500); return r; })()")
    res["workOpen"] = {**v, "main": m}
    res["workOpenOk"] = p.js("!!document.querySelector('#mrs-work .chat-msgs li')")
    # typing and the page's answers while a working turn runs: step events, then the turn's end
    v, m = untraced(p, """(async () => {
        const h = window.__h, ev = d => document.dispatchEvent(new CustomEvent('tt-event', { detail: d }));
        window.__perf.chat.busy = true; h.start();
        for (let i = 0; i < 40; i++) { ev({ type: 'chat', id: 'c-work', busy: true, step: 'Edit file ' + i }); await new Promise(r => setTimeout(r, 30)); }
        window.__perf.chat.busy = false; window.__perf.chat.messages.push({ role: 'claude', ts: 9999, steps: [], text: 'Done. `x`' });
        const t0 = performance.now();
        ev({ type: 'chat', id: 'c-work', busy: false, done: true }); ev({ type: 'mrs', key: 'gitlab-group_proj-5', work: true, done: true });
        await h.two(); await h.sleep(400);
        return { ...h.stop(), settleMs: +(performance.now() - t0).toFixed(1), oneCalls: window.__perf.oneCalls, chatCalls: window.__perf.chatCalls }; })()""")
    res["workTurn"] = {**v, "main": m}
    # events that touch the request while the session is open
    v, m = untraced(p, """(async () => {
        const h = window.__h, ev = d => document.dispatchEvent(new CustomEvent('tt-event', { detail: d }));
        window.__perf.oneCalls = 0; h.start();
        for (let i = 0; i < 6; i++) { ev({ type: 'mrs', key: 'gitlab-group_proj-5' }); await h.sleep(450); }
        return { ...h.stop(), oneCalls: window.__perf.oneCalls }; })()""")
    res["mrsEvents"] = {**v, "main": m}
    return res


def scenarios_mr(rig, phase):
    p = rig.p
    res = {}
    # the feature's route: it asks for the key and goes to the one page, as the request's author
    p.js("""(() => { window.__perf.useFeature(); location.hash = '#home'; const h = document.createElement('div'); h.id = 'mr-host'; document.body.append(h);
        window.mrPage({ name: 'Demo', merge: { branch: 'feature/x' } }, h); return 1; })()""")
    if not ready(p, "location.hash.startsWith('#mrs/') && !!document.querySelector('.mrs-detail .mr-hero')"):
        return {"error": "the page never drew"}
    p.js("document.querySelector('#mr-host') && document.querySelector('#mr-host').remove(); document.querySelector('.mr-tabs [data-tab=discussion]').click(); window.__h.sleep(700)")
    if not ready(p, "!!document.querySelector('.mrs-detail .mr-thread .mrs-tick')"):
        return {"error": "the discussion never drew"}
    if phase == "idle":
        res["idle"] = dict(zip(("v", "main", "trace"), idle(p)))
        res["idle"].pop("v")
        return res
    res["hover"] = hover(p, ".mrs-detail .mr-thread")
    v, m = untraced(p, SCROLL)
    res["scroll"] = {**v, "main": m}
    p.js("document.scrollingElement.scrollTop = 0; window.__h.sleep(200)")
    tabs = [".mr-tabs [data-tab=files]", ".mr-tabs [data-tab=overview]", ".mr-tabs [data-tab=discussion]"] * 3
    v, m = untraced(p, CLICK_ALL % {"tabs": json.dumps(tabs)})
    res["tabs"] = {"clicks": v, "main": m, "totalP50": sorted(x["total"] for x in v if "total" in x)[len(v) // 2], "totalMax": max(x.get("total", 0) for x in v)}
    # ticking Make this change on five comments, one after another
    p.js("window.__perf.lights = 0; window.__perf.oneCalls = 0; 1")
    v, m = untraced(p, """(async () => {
        const h = window.__h, out = [];
        const ticks = [...document.querySelectorAll('.mrs-detail .mr-thread .mrs-tick')].slice(0, 5);
        for (const t of ticks) { out.push(await h.timed(() => t.click())); await h.sleep(250); }
        return out; })()""")
    res["tick"] = {"clicks": v, "main": m, "totalMax": max(x["total"] for x in v) if v else None, "lights": p.js("window.__perf.lights"), "oneCalls": p.js("window.__perf.oneCalls")}
    # Show the resolved ones
    v, m = untraced(p, "(async () => window.__h.timed(() => document.querySelector('#mrs-all') && document.querySelector('#mrs-all').click()))()")
    res["showResolved"] = {**v, "main": m}
    return res


# ------------------------------------------------------------------ report

def row(name, r):
    if not isinstance(r, dict):
        return f"  {name}: {r}"
    bits = []
    m = r.get("main") or {}
    if m:
        bits.append(f"task {m.get('TaskDuration')}ms script {m.get('ScriptDuration')} layout {m.get('LayoutDuration')}x{m.get('LayoutCount')} style {m.get('RecalcStyleDuration')}x{m.get('RecalcStyleCount')}")
    for k in ("frames", "gapP50", "gapP95", "gapMax", "over50", "totalP50", "totalMax", "total", "sync", "settleMs", "oneCalls", "chatCalls", "wallMs"):
        if k in r:
            bits.append(f"{k} {r[k]}")
    t = r.get("trace")
    if t:
        bits.append("trace " + " ".join(f"{k}:{v['n']}/{v['ms']}ms" if isinstance(v, dict) else f"{k}:{v}" for k, v in t.items()))
    return f"  {name}: " + " | ".join(bits)


def report(res):
    for page, d in res.items():
        print(page)
        if "error" in d:
            print("  ", d["error"])
            continue
        for name, r in d.items():
            print(row(name, r))


def compare(a, b):
    A, B = json.load(open(a)), json.load(open(b))

    def num(d, *path):
        for k in path:
            if not isinstance(d, dict) or k not in d:
                return None
            d = d[k]
        return d
    rows = [("idle", ("idle", "main", "TaskDuration")), ("idle paint ms", ("idle", "trace", "Paint", "ms")), ("idle raster ms", ("idle", "trace", "RasterTask", "ms")),
            ("idle commits", ("idle", "trace", "Commit", "n")), ("tab click p50", ("tabs", "totalP50")), ("tab click max", ("tabs", "totalMax")),
            ("scroll gap p95", ("scroll", "gapP95")), ("scroll gap max", ("scroll", "gapMax")), ("hover gap p95", ("hover", "gapP95")), ("hover gap max", ("hover", "gapMax")),
            ("hover task ms", ("hover", "main", "TaskDuration")), ("tick max", ("tick", "totalMax")), ("work open", ("workOpen", "total")), ("work turn settle", ("workTurn", "settleMs")),
            ("work turn task", ("workTurn", "main", "TaskDuration")), ("mrs events task", ("mrsEvents", "main", "TaskDuration")), ("mrs events /one calls", ("mrsEvents", "oneCalls"))]
    for page in sorted(set(A) | set(B)):
        print(page)
        for label, path in rows:
            x, y = num(A.get(page, {}), *path), num(B.get(page, {}), *path)
            if x is None and y is None:
                continue
            print(f"  {label:24} {str(x):>10} -> {str(y):>10}")


def main(argv):
    if argv and argv[0] == "--compare":
        return compare(argv[1], argv[2]) or 0
    if "--list" in argv:
        print("pages: mrs, mr, both   css presets:", ", ".join(PRESETS))
        return 0
    if not argv:
        print(__doc__)
        return 2
    opt = lambda k, d: argv[argv.index(k) + 1] if k in argv else d
    page = opt("--page", "both")
    inject = [x for x in opt("--inject-css", "").split(",") if x]
    out = {}
    for which, fn in (("mrs", scenarios_mrs), ("mr", scenarios_mr)):
        if page not in (which, "both"):
            continue
        for phase in ("idle", "interact"):   # each in a browser of its own
            for attempt in range(3):         # (a trace's stream sometimes can't be read: that run is made again)
                rig = Rig(argv[0], inject, int(opt("--threads", 24)), int(opt("--messages", 80)))
                try:
                    url = rig.start_server()
                    rig.open(url)
                    rig.fixture()
                    if inject:
                        rig.inject_css()
                    if not wb.frames_flowing(rig.p):
                        out.setdefault(which, {})["error"] = "the page draws no frames"
                        break
                    out.setdefault(which, {}).update(fn(rig, phase))
                    break
                except RuntimeError as e:
                    print(f"{which} {phase}: {e} (try {attempt + 1})", file=sys.stderr)
                finally:
                    rig.close()
    report(out)
    if "--out" in argv:
        Path(opt("--out", "mr-perf.json")).write_text(json.dumps(out, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
