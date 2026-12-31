#!/usr/bin/env python3
"""features-check.py: walk Tatty's Features pages in a headless
Chromium browser (or a companion's WebView2, with `attach <port>`) the way a
person would: the Features page's table, one feature's overview (its sections
grouped, the card shown, documents, work units, timeline), a document, a [[wikilink]] inside it, Back,
the production mode's Jira board (from a sample board) and task boards
(check_tasks), and the design mode's User Stories board (check_stories). Uses
page-check.py's DevTools client. Standard library only.

usage: features-check.py <browser exe> <page url> [feature | --stories | --tasks | --export | --whiteboard | --notepad | --diagram | --tabs | --needs | --actions | --sections | --split | --chats | --settings | --archive | --stages | --review | --commit | --mr | --pool | --suggestions | --decide | --loading | --launcher | --modes | --debug | --diff | --documents | --brainstorm | --jira | --validate | --intake | --qa | --mrs | --viewers | --iterations]
       features-check.py attach <devtools port> [feature | --stories | --tasks | --export | --whiteboard | --notepad | --diagram | --tabs | --needs | --actions | --sections | --split | --chats | --settings | --archive | --stages | --review | --commit | --mr | --pool | --suggestions | --decide | --loading | --launcher | --modes | --debug | --diff | --documents | --brainstorm | --jira | --validate | --intake | --qa | --mrs | --viewers | --iterations]
--settings only the Settings page's connections, session and step models, and a model picker; it
changes a step's model and puts it back, so run it on a server with a throwaway TT_CONFIG_DIR;
--tabs only the workflow tabs on the Features page, from sample sessions (nothing is started);
--actions only the section list of a feature's page, from stand-in features (the page's api() stood in for: nothing is
started): a Start button per section, Quick start, Revise or start fresh, the units a plan revision may affect with Reopen
and Accept, a running section, going back from Review and Merge, and the attention strip (Decisions Needed, the break's
Continue, Skip and Stop and the section choice that follows, the unit gate, Commit);
--needs only what waits on the person, on a workflow tab and on the Overview (the page's api() stood in for: nothing is started or
written): the Needs-you banner above the session (a break's Continue, Skip and Stop, a question the session asked, gone when
answered), the Overview counting that question and putting its section under Needs you, the Active sessions panel whose status
opens the session, and the session's button back to the Overview;
--sections only the Features page's table, from sample live states (the page's api() stood in for: nothing is started);
--split only the documents split beside a workflow tab: it starts two sessions (no terminal opens), uses real mouse input and
writes nothing to the features, so a throwaway home is still best;
--chats only the side chat panel: side chats from selected text and from a code block in a workflow's reply, New chat,
History, another page, a reload; it starts a session (no terminal opens) and sends messages, and a section
already running answers 409, so run it on its own fresh throwaway root and home whose server has a stand-in claude (TATTY_CLAUDE), or every message is a real turn;
--archive only Archive, Restore and Delete on a feature it makes itself ("Walk archive"): real mouse and
keys on the split button, its menu, the Delete panel and the Archived section. It deletes a folder, so only ever on a
throwaway root;
--stages only the Stages button on a feature it makes itself ("Walk stages"): real mouse and keys on its menu,
leaving Scope, Plan and Review out and putting them back, and the section list's Needed switch. It writes the feature's stage profile, so a throwaway root only;
--review only the review step's Start panel (the page's api() stood in for: nothing is started);
--mrs only the Merge requests page: the inbox, a request's Files, Discussion and Review, and the confirm sheet (the page's api() stood in for: nothing is sent);
--commit only the Commit page and its card (the page's api() and confirm() stood in for: nothing is committed);
--intake      only the Engineering home's task box: the box and the card it draws (no slider, no Feature or Bug choice), Create and open
sending what the card shows and going to the new feature's page, and a bug's hint to start with Debug
(the page's api() stood in for: nothing is made);
--decide      only the Decide page and its overview line (the page's api() stood in for: nothing is written);
--debug       only Settings' Debug section (coins in and out, unlocks locked again) and the shop's line saying whose wallet it is (the page's api() stood in: nothing is written);
--iterations  only a feature's iterations: the Overview's strip and Needs you, the form, an iteration's page and its Bring, the
Features table's sub-rows (drawn from the fixture's Demo with made-up iterations; the page's api() stood in for: nothing is written);
--viewers     only the document viewers: every document of the fixture features (Demo, Draft, Lite, Bugfix and Views, copied in
from tools/fixtures/viewers) at Gist, Read and Everything with no page error, landing on items through /at/ links, the depth kept
per kind, the documents strip, the hover card, the Trace drawer and the right-click menu on an ID, a missing ID, and the plain
markdown when there is no viewer, no model or a viewer that fails (the page's api() and a viewer stood in for: nothing is written);
--modes       only the top bar's modes while in the shop: choosing one leaves it for that mode's home page (modes set on the page);
--launcher    only the Hub as a launcher that stays: Open on a card, a second project, a window closed elsewhere, the form left
alone (the page's api() stood in for: nothing is opened);
--suggestions only the Review step on the page: the Review row's chips, the attention strip's links and the Review page (the page's api() stood in for: nothing is written);
--diff only the Code Diff section: it puts T03 In Progress in the Demo feature's Task Status (and puts it back), starts a
session (no terminal opens) that reports one edit, and reports the rail item, the red and green cells, the progress bar
and the task's chip; a throwaway root and home only;
--qa only the QA mode: a bug drafted and saved, a feature taken to a plan with drafted areas, results, a failure raised as a bug,
and the dashboard (a throwaway root and home, a stand-in claude, a feature named T-0001; it writes bugs and plans);
--stories walks only the User Stories board (a root with a board under design/);
--diagram only a generated diagram, drawn from a sample graph in the page (its one write, a dragged box's place on the
project's diagram board, is taken back);
--tasks only the task boards (a root with a board under tasks/: the fixture's Sample);
--jira only the Jira board (drawn from a sample board, with the page's api() stood in for: nothing is fetched or started);
--export only Export to Tasks from the first User Stories board. It writes task
files, so only ever on a throwaway root.
--whiteboard only the whiteboard: a new blank board with text, a comment and a
line, then a story added on the first User Stories board. It writes too: a
throwaway root and home only.
--documents only design mode's Documents: a document made and written, a passage commented on, a review by a stand-in claude
(tools/fixtures/claude-design-review.sh, with TATTY_TOOLBOX at a toolbox that has tt-design-review), a suggestion accepted,
reworded and confirmed into the document, and the added text marked. It writes a document: a throwaway root and home only.
--brainstorm only design mode's Brainstorm: a brainstorm made and talked through with a stand-in claude
(tools/fixtures/claude-brainstorm.sh): the Overview written and sections proposed, its question settled in a thread,
edited in the tray and worked into the text, one section kept and written on the notepad, a
rewrite marked and undone, an edit of the person's own, Export into Documents, the list as Cards and Rows. It writes a
brainstorm and a document: a throwaway root and home only.
--notepad only a feature's notepad (the Demo feature's): real mouse and keys on the floating formatting bar, the preview
and its checkboxes, a reload, a save conflict. It writes Notepad.md: a throwaway root and home only.
Prints one JSON object of what it found at each step.
"""

import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

sys.dont_write_bytecode = True  # leave no __pycache__ in tools/
spec = importlib.util.spec_from_file_location("pagecheck", Path(__file__).with_name("page-check.py"))
pc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pc)


def wait(p, expr, tries=40):
    for _ in range(tries):
        if p.js(expr):
            return True
        time.sleep(0.25)
    return False


def open_doc(p, feature, kind):
    """Open the feature's document of this kind (View mode); False if it has none."""
    p.js("sessionStorage.removeItem('tt-doc-mode'); 1")
    p.js(f"location.hash = '#feature/' + encodeURIComponent({json.dumps(feature)}); 1")
    # this feature's rail, not the one still on screen from the last feature, with its documents (on a first visit
    # they come after the rest of the rail)
    wait(p, f"""(document.querySelector('#page-feature .fnav h3') || {{}}).textContent === {json.dumps(feature)}
                && !!document.querySelector('#page-feature .fnav > .fnav-item[href*="/doc/"]')""")
    found = p.js(f"""(() => {{ const a = [...document.querySelectorAll('#page-feature .fnav > .fnav-item')].find(a => (a.querySelector('span') || {{}}).textContent === {json.dumps(kind)});
                               if (!a) return false; a.click(); return true; }})()""")
    if found:
        wait(p, f"(document.querySelector('.doc-head h2') || {{}}).textContent === {json.dumps(kind)}")
    return found


def check_usage(p, feature):
    """The tokens-used widget: drawn from sample figures (nothing is started or
    changed), and, when the feature has a session to show, where it sits."""
    p.js(f"location.hash = '#feature/' + encodeURIComponent({json.dumps(feature)}); 1")
    wait(p, "!!document.querySelector('#page-feature .overview')")
    return p.js(r"""(() => {
      const full = usageWidget({ input: 1200, output: 340, cacheRead: 50000, cacheWrite: 800, model: 'm',
                                 context: { tokens: 150000, window: 200000 }, costUsd: 0.42 }).node;
      const small = usageWidget({ input: 1, output: 2, cacheRead: 0, cacheWrite: 0 }, { compact: true }).node;
      const none = usageWidget(null).node;
      const on = document.querySelector('.overview .usage');
      return { full: full.innerText.replace(/\s+/g, ' ').trim(), bar: full.querySelector('.bar').className, barWidth: full.querySelector('.bar span').style.width,
               compact: small.innerText.trim(), empty: none.innerText.replace(/\s+/g, ' ').trim(),
               onPage: on ? { text: on.innerText.replace(/\s+/g, ' ').trim(), before: (on.nextElementSibling || {innerText: ''}).innerText.split('\n')[0] } : null };
    })()""")


def check_hub(p):
    """The Hub page: a card for each project, the open one marked, a form to add another."""
    p.js("location.hash = '#hub'; 1")
    wait(p, "document.querySelectorAll('#page-hub .hub-card').length > 0 || !!document.querySelector('#page-hub .hub-new')")
    res = p.js("""({ cards: [...document.querySelectorAll('#page-hub .hub-card')].map(c => c.querySelector('strong').textContent + (c.classList.contains('hub-active') ? ' (open)' : '')),
                     form: !!document.querySelector('#page-hub .hub-new'), nav: !!document.querySelector('nav a[data-page=hub]'),
                     open: document.body.classList.contains('hub-open') })""")
    p.js("location.hash = '#home'; 1")
    return res


def leave_hub(p):
    """A launch shows the Hub first: open the project that is open (Continue), as a person would."""
    if p.js("!!document.querySelector('#page-hub .hub-card.hub-active .primary:not([disabled])') && document.body.classList.contains('hub-open')"):
        p.js("document.querySelector('#page-hub .hub-card.hub-active .primary').click(); 1")
        time.sleep(1)
        p.js("location.hash = '#home'; 1")


def check_doc_modes(p, feature="Draft"):
    """A Challenges document in View (its viewer, with the depth switch in the head) and Edit (the markdown, the
    viewer's switches gone), back to View, and a document of another kind in View (its own viewer). Edits nothing
    on disk."""
    res = {}
    F = "#page-feature .fmain"
    if not open_doc(p, feature, "Challenges"):
        return {"challenges": "no Challenges document in " + feature}
    wait(p, "!!document.querySelector('%s .doc-body > .dv')" % F)
    shown = "[...document.querySelectorAll('%s .doc-head :is(.dv-depth, .dv-reading, .dv-family)')].filter(n => !n.hidden).length" % F
    res["toggle"] = p.js("""({ buttons: [...document.querySelectorAll('%(F)s .doc-head .mode-toggle button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')),
                              depth: [...document.querySelectorAll('%(F)s .doc-head [data-depth]')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')),
                              aboveBody: document.querySelector('%(F)s .doc-head').nextElementSibling.className })""" % {"F": F})
    res["view"] = p.js("""({ viewer: document.querySelector('%(F)s .doc-body > .dv').className,
                             parts: [...document.querySelectorAll('%(F)s .doc-body [data-id]')].map(n => n.dataset.id),
                             markdown: !!document.querySelector('%(F)s .doc-body > .md'),
                             idlinks: document.querySelectorAll('%(F)s .doc-body a.idlink').length, shown: %(shown)s })""" % {"F": F, "shown": shown})
    # a link to CH1, folded away in its closed stage, opens the stage and lands on it
    p.js("goToTarget(document.querySelector('%s'), 'CH1'); 1" % F)
    wait(p, "!!document.querySelector('%s .target-flash')" % F)
    res["target"] = p.js("(document.querySelector('%s .target-flash') || { dataset: {} }).dataset.id || null" % F)
    p.js("[...document.querySelectorAll('%s .mode-toggle button')].find(b => b.textContent === 'Edit').click(); 1" % F)
    res["edit"] = p.js("""({ textarea: (document.querySelector('%(F)s .doc-body textarea') || {}).value?.slice(0, 40),
                            viewer: !!document.querySelector('%(F)s .doc-body .dv'), shown: %(shown)s,
                            headClass: document.querySelector('%(F)s .doc-head').className,
                            saveDisabled: (document.querySelector('%(F)s .ed-bar button') || {}).disabled,
                            remembered: sessionStorage.getItem('tt-doc-mode') })""" % {"F": F, "shown": shown})
    p.js("""(() => { const t = document.querySelector('#page-feature .doc-body textarea'); t.value += '\\nTyped in the check\\n'; t.dispatchEvent(new Event('input')); })()""")
    res["dirty"] = p.js("""({ saveDisabled: document.querySelector('#page-feature .ed-bar button').disabled, note: document.querySelector('#page-feature .ed-bar .small').textContent })""")
    p.js("[...document.querySelectorAll('#page-feature .ed-bar button')].find(b => b.textContent === 'Revert').click(); 1")
    res["reverted"] = p.js("document.querySelector('#page-feature .ed-bar button').disabled")
    p.js("[...document.querySelectorAll('%s .mode-toggle button')].find(b => b.textContent === 'View').click(); 1" % F)
    wait(p, "!!document.querySelector('%s .doc-body > .dv')" % F)
    res["viewAgain"] = p.js("""({ viewer: !!document.querySelector('%(F)s .doc-body > .dv'), shown: %(shown)s,
                                 headClass: document.querySelector('%(F)s .doc-head').className, remembered: sessionStorage.getItem('tt-doc-mode') })""" % {"F": F, "shown": shown})
    # a document of another kind: its own viewer
    other = next((k for k in ("Tech Plan", "Task Status") if open_doc(p, feature, k)), None)
    wait(p, "!!document.querySelector('%s .doc-body > :is(.dv, .md)')" % F)
    res["other"] = other and p.js("""({ kind: document.querySelector('%(F)s .doc-head h2').textContent,
                                       viewer: (document.querySelector('%(F)s .doc-body > .dv') || {}).className || '',
                                       markdown: !!document.querySelector('%(F)s .doc-body > .md') })""" % {"F": F})
    # the legacy hand-written shape and a document that isn't Challenges at all (views.js, for the hover cards)
    res["parse"] = p.js("""(() => { const a = parseChallenges('# T\\n\\n## Requirements\\n- **CH1** What if? Resolved: R1 says so.\\n- **CH2** Next?\\n');
                                   const b = parseChallenges('# Nothing\\n\\nJust prose.\\n');
                                   const c = parseChallenges('---\\ntags: x\\n---\\n\\r\\n# T\\r\\n\\r\\n## S — challenged 2026-01-02 @ `abc`\\r\\n\\r\\n### CH7 — Seven\\r\\n- **Severity:** minor · **Target:** R1\\r\\n- **Outcome:** Open\\r\\n');
                                   return { legacy: a && a.stages[0].items.map(i => i.n + ':' + i.fields.outcome), none: b,
                                            crlf: c && [c.stages[0].name, c.stages[0].date, c.stages[0].items[0].fields.severity, c.stages[0].items[0].fields.target] };
                                 })()""")
    return res


def check_breakdown(p, feature="Demo"):
    """A Task Breakdown in its viewer: the route of work units with a pill per task and the status from the Task
    Status, a task's card opened from its pill, the Table layout (a row per task, the search) and back, and a link
    to a task landing on it in either layout. Edits nothing on disk; the layout is put back."""
    F = "#page-feature .fmain"
    p.js("localStorage.removeItem('tt-dv-layout:Task Breakdown'); localStorage.removeItem('tt-dv-depth:Task Breakdown'); 1")
    if not open_doc(p, feature, "Task Breakdown"):
        return {"breakdown": "no Task Breakdown document in " + feature}
    res = {}
    wait(p, "!!document.querySelector('%s .bdv .bd-unit')" % F)
    st = "(n => (n.className.match(/\\bst-([\\w-]*)/) || [, '?'])[1])"
    res["view"] = p.js("""({ layout: [...document.querySelectorAll('%(F)s .doc-head [data-layout]')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')),
                             units: [...document.querySelectorAll('%(F)s .bdv .bd-unit')].map(u => u.dataset.id + ':' + %(st)s(u)),
                             pills: [...document.querySelectorAll('%(F)s .bdv .bd-pill')].map(b => b.dataset.task + ':' + %(st)s(b)) })""" % {"F": F, "st": st})
    p.js("document.querySelector('%s .bdv .bd-pill').click(); 1" % F)
    res["task"] = p.js("""(() => { const t = document.querySelector('%(F)s .bdv .bd-task-slot .bd-task');
                                   return t ? { id: t.dataset.id, title: t.querySelector('h4').textContent, facts: [...t.querySelectorAll('.dv-kv dt')].map(x => x.textContent),
                                                pill: (document.querySelector('%(F)s .bd-pill.on') || { dataset: {} }).dataset.task } : null; })()""" % {"F": F})
    p.js("(document.querySelector('%s .bdv .bd-pill.on') || { click() {} }).click(); 1" % F)
    res["taskClosed"] = p.js("!document.querySelector('%s .bdv .bd-task-slot .bd-task')" % F)
    # the Table layout, kept for the kind
    p.js("document.querySelector('%s .doc-head [data-layout=\"table\"]').click(); 1" % F)
    wait(p, "!!document.querySelector('%s .bdv.is-table')" % F)
    rows = "[...document.querySelectorAll('%s .bdv .bd-trow')].map(r => r.dataset.id)" % F
    res["table"] = p.js("""({ rows: %(rows)s, columns: [...document.querySelectorAll('%(F)s .bdv .dv-table th')].map(h => h.textContent),
                              stored: localStorage.getItem('tt-dv-layout:Task Breakdown') })""" % {"F": F, "rows": rows})
    search = "(q => { const s = document.querySelector('%s .bdv .dv-search'); s.value = q; s.dispatchEvent(new Event('input')); return 1; })" % F
    p.js(search + "('T03')")
    res["searched"] = p.js(rows)
    p.js(search + "('')")
    # a link to T03 lands on its row, then (in the Route layout) on its pill
    land = "(() => { goToTarget(document.querySelector('%s'), 'T03'); return 1; })()" % F
    flashed = "(n => n ? n.className.split(' ')[0] + ' ' + n.dataset.id : null)(document.querySelector('%s .target-flash'))" % F
    p.js(land)
    wait(p, "!!document.querySelector('%s .target-flash')" % F)
    res["landTable"] = p.js(flashed)
    p.js("document.querySelector('%s .doc-head [data-layout=\"route\"]').click(); 1" % F)
    wait(p, "!document.querySelector('%s .bdv.is-table')" % F)
    p.js(land)
    wait(p, "!!document.querySelector('%s .target-flash')" % F)
    res["landRoute"] = p.js(flashed)
    p.js("localStorage.removeItem('tt-dv-layout:Task Breakdown'); sessionStorage.removeItem('tt-doc-mode'); 1")
    return res


def check_ids(p, feature="Draft"):
    """Planning IDs as links (ids.js) and as chips (the viewers): in a document's plain markdown (shown when the
    feature's models can't be read: the page's api() stood in for), as chips in its viewer, in a question from a
    session working on the feature, the card a hovered link or chip shows, and following one to its item. Edits
    nothing on disk; the question is the page's own, never asked."""
    res = {}
    p.js("""(() => { window.__realApi = api;
                     api = (path, body) => path.startsWith('/api/doc/models') ? Promise.reject(new Error('stood in')) : window.__realApi(path, body);
                     dvModels.clear(); return 1; })()""")
    try:
        if not open_doc(p, feature, "Challenges"):
            return {"ids": "no Challenges document in " + feature}
        wait(p, "document.querySelectorAll('.fmain a.idlink').length > 0")
        res["doc"] = p.js("[...document.querySelectorAll('.fmain a.idlink')].map(a => a.textContent + '>' + a.dataset.file).join(' ')")
        res["markdown"] = p.js("!!document.querySelector('#page-feature .fmain .doc-body > .md')")
        # CH1 is its own heading, never CH10's
        res["target"] = p.js("""(() => { const m = el('div', {}, mdNode('### CH10 — ten\\n### CH1 — one\\n- **R4:** four'));
                                         const only10 = el('div', {}, mdNode('### CH10 — ten'));
                                         return { ch1: (findTarget(m, 'CH1') || {}).textContent, r4: (findTarget(m, '^r4') || {}).textContent,
                                                  ch1in10: findTarget(only10, 'CH1') }; })()""")
        # a hovered link shows its item's card
        p.js("""(() => { const a = [...document.querySelectorAll('.fmain a.idlink')].find(a => a.textContent === 'R2');
                         if (a) a.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); return 1; })()""")
        wait(p, "!!document.querySelector('.peek')")
        res["peek"] = p.js("(document.querySelector('.peek') || {}).innerText || ''")
        p.js("closePeek(); 1")
        # a wikilink's block id gets a card too (one whose text is the ID is already the ID's own link: one with other words)
        p.js("""(() => { const n = el('div', { class: 'ids-check' }, mdNode('See [[Draft - Tech Plan#^r1|the first one]].'));
                         document.querySelector('#page-feature .fmain .doc-body').append(n);
                         n.querySelector('a.doclink').dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); return 1; })()""")
        wait(p, "!!document.querySelector('.peek')")
        res["wikipeek"] = p.js("(document.querySelector('.peek') || {}).innerText || ''")
        p.js("closePeek(); document.querySelector('.ids-check').remove(); 1")
    finally:
        p.js("api = window.__realApi; dvModels.clear(); 1")
    # in the viewer the IDs are chips, with a card of their own
    open_doc(p, feature, "Challenges")
    wait(p, "!!document.querySelector('#page-feature .fmain .doc-body > .dv .dv-id')")
    res["chips"] = p.js("[...new Set([...document.querySelectorAll('#page-feature .fmain .dv-id')].map(a => a.dataset.ref + (a.classList.contains('dv-id-missing') ? '?' : '')))].join(' ')")
    p.js("(document.querySelector('#page-feature .fmain .dv-id:not(.dv-id-missing)') || document.body).dispatchEvent(new PointerEvent('pointerenter')); 1")
    wait(p, "!!document.querySelector('.dv-peek')")
    res["chipPeek"] = p.js("""(() => { const c = document.querySelector('.dv-peek');
                                      return c ? { text: c.innerText.replace(/\\s+/g, ' ').slice(0, 120), buttons: [...c.querySelectorAll('button')].map(b => b.textContent) } : null; })()""")
    p.js("K.closePeek(); 1")
    # a question from a session on this feature, with its IDs linked (and the answer key unchanged)
    p.js("""feed.append(questionCard({ type: 'ask', id: 'ids-check', source: 'check', feature: %s,
             questions: [{ question: 'Is CH1 settled by R1 and CD1?', options: [{ label: 'Yes', description: 'as P1 says' }, { label: 'No' }] }] })); 1""" % json.dumps(feature))
    wait(p, "document.querySelectorAll('#feed .card.ask:last-child a.idlink').length >= 4")
    res["question"] = p.js("""(() => { const c = document.querySelector('#feed .card.ask:last-child');
                                      return { links: [...c.querySelectorAll('a.idlink')].map(a => a.textContent), text: c.querySelector('.q .text').textContent }; })()""")
    p.js("""(() => { const a = [...document.querySelectorAll('#feed .card.ask:last-child a.idlink')].find(a => a.textContent === 'CD1');
                     a.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); })()""")
    wait(p, "!!document.querySelector('.peek')")
    res["rowpeek"] = p.js("(document.querySelector('.peek') || {}).innerText || ''")
    p.js("closePeek(); 1")
    p.js("""(() => { const a = [...document.querySelectorAll('#feed .card.ask:last-child a.idlink')].find(a => a.textContent === 'CH1');
                     a.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); })()""")
    wait(p, "!!document.querySelector('.peek .chcard')")
    res["chpeek"] = p.js("""(() => { const c = document.querySelector('.peek');
                                    return c ? { chips: [...c.querySelectorAll('.ch-top .chip')].map(x => x.textContent), text: c.innerText.slice(0, 120) } : null; })()""")
    p.js("closePeek(); 1")
    p.js("[...document.querySelectorAll('#feed .card.ask:last-child a.idlink')].find(a => a.textContent === 'R1').click(); 1")
    wait(p, "!!document.querySelector('.fmain .target-flash')")
    res["followed"] = {"hash": p.js("decodeURIComponent(location.hash)"),
                       "flash": p.js("(document.querySelector('.fmain .target-flash') || {}).textContent || ''"),
                       "picked": p.js("document.querySelectorAll('#feed .card.ask:last-child .opt.picked').length")}
    p.js("document.querySelector('#feed .card.ask:last-child').remove(); 1")
    return res


VIEWER_FEATURES = ("Demo", "Draft", "Lite", "Views", "Bugfix")  # with the Views fixture, every kind with a viewer


def check_viewers(p):
    """The document viewers (dv-*.js, drawn by dv-page.js) on the fixture features: every document the server has a
    model for, at Gist, Read and Everything, drawn by its viewer with no page error; landing on an item through an
    /at/ link (a tabbed viewer opening the tab that holds it, a folded section opening, a name it hasn't), and again
    on the same page; the depth kept per kind; the documents strip; the hover card, the Trace drawer and its Open link;
    a chip for an ID the documents don't define; the right-click menu on a chip; and the plain markdown when there is
    no viewer (a working note), the server couldn't read the model, there are no models at all, or the viewer throws
    (the page's api() and a viewer stood in for: nothing is written). Copy tools/fixtures/viewers/Views into the
    root's features first. Returns problems: what didn't hold."""
    res, problems = {}, []
    F = "#page-feature .fmain"
    p.js("""(() => { window.__errs = []; window.__warns = []; window.__flashes = [];
      if (!window.__dvHooks) {
        window.__dvHooks = 1;
        addEventListener('error', e => __errs.push(String(e.message) + ' @' + e.filename + ':' + e.lineno));
        addEventListener('unhandledrejection', e => __errs.push('rejection: ' + String(e.reason && (e.reason.stack || e.reason))));
        const warn = console.warn; console.warn = (...a) => { __warns.push(String(a[0])); warn.apply(console, a); };
        // what was flashed as landed on (the highlight goes once its animation ends)
        new MutationObserver(ms => { for (const m of ms) { const n = m.target;
          if (n.classList && n.classList.contains('target-flash') && !/target-flash/.test(m.oldValue || '')) __flashes.push(n.dataset.id || n.dataset.anchor || n.tagName); } })
          .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
      }
      for (const k of Object.keys(localStorage)) if (k.startsWith('tt-dv-')) localStorage.removeItem(k);
      sessionStorage.setItem('tt-doc-mode', 'view'); return 1; })()""")

    def show(feature, file, at=""):
        """Open a document's page from the feature's overview, as its link does; True once its head is drawn."""
        p.js("location.hash = '#feature/' + encodeURIComponent(%s); 1" % json.dumps(feature))
        wait(p, "!!document.querySelector('#page-feature .overview') && (document.querySelector('#page-feature .fnav h3') || {}).textContent === %s" % json.dumps(feature))
        p.js("window.__flashes = []; location.hash = featureHref(%s, %s, %s); 1" % (json.dumps(feature), json.dumps(file), json.dumps(at)))
        return wait(p, "!!document.querySelector('%s .doc-head') && !document.querySelector('#page-feature .overview')" % F)

    state = """(() => { const head = document.querySelector('%(F)s .doc-head'), body = document.querySelector('%(F)s .doc-body');
        const on = s => [...head.querySelectorAll(s)].filter(b => b.classList.contains('on')).map(b => b.dataset.depth || b.dataset.layout).join('');
        return { title: head.querySelector('h2').textContent, viewer: ((body && body.querySelector(':scope > .dv')) || {}).className || '',
                 markdown: !!(body && body.querySelector(':scope > .md')), depth: on('[data-depth]'), layout: on('[data-layout]'),
                 sticky: head.classList.contains('dv-head'), switches: [...head.querySelectorAll('.dv-depth')].filter(n => !n.hidden).length,
                 reading: (head.querySelector('.dv-reading:not([hidden])') || {}).textContent || '',
                 family: [...head.querySelectorAll('.dv-family:not([hidden]) a')].map(a => a.textContent + (a.classList.contains('on') ? '*' : '')).join(' '),
                 words: ((body && body.innerText) || '').split(/\\s+/).filter(Boolean).length,
                 idlinks: body ? body.querySelectorAll('a.idlink').length : 0 }; })()""" % {"F": F}
    depth = lambda d: p.js("(document.querySelector('%s .doc-head [data-depth=\"%s\"]') || { click() {} }).click(); 1" % (F, d))

    # every document of the fixture features, at each depth: its viewer, never the markdown, and no IDs linked over it
    sweep = []
    for feature in VIEWER_FEATURES:
        docs = p.js("api('/api/doc/models?name=' + encodeURIComponent(%s)).then(d => d.docs.map(x => [x.file, x.kind]), e => 'none: ' + e.message)" % json.dumps(feature))
        if not isinstance(docs, list):
            sweep.append({"feature": feature, "skipped": docs})
            continue
        for file, kind in docs:
            if not show(feature, file):
                problems.append(f"{feature} · {file}: never drawn")
                continue
            row = {"doc": f"{feature} · {kind}", "words": {}}
            for d in ("gist", "read", "full"):
                depth(d)
                s = p.js(state)
                row["words"][d] = s["words"]
                if not s["viewer"] or s["markdown"] or s["depth"] != d or s["idlinks"] or not s["sticky"]:
                    problems.append(f"{feature} · {kind} at {d}: {s}")
            row.update(reading=s["reading"], family=s["family"], layout=s["layout"])
            if not s["reading"].startswith("≈ ") or "the file ≈" not in s["reading"]:
                problems.append(f"{feature} · {kind}: reading line {s['reading']!r}")
            sweep.append(row)
    res["sweep"] = sweep
    if not any(r.get("doc", "").startswith("Views") for r in sweep):
        problems.append("no Views feature: copy tools/fixtures/viewers/Views into the root's features")

    # landing on an item through its link
    landed = {}
    cases = (("Demo", "Demo - Task Breakdown.md", "T02"), ("Demo", "Demo - Tech Plan.md", "R2"), ("Draft", "Draft - Tech Plan.md", "R1"),
             ("Draft", "Draft - Challenges.md", "CH1"), ("Views", "Views - Future Iterations.md", "FI2"), ("Lite", "Lite - Lite Brief.md", "acceptance"),
             ("Views", "Views - Ticket.md", "ABC-7"), ("Demo", "Demo - Tech Plan.md", "Z9"))
    where = """({ flashed: window.__flashes.slice(), missing: (document.querySelector('%(F)s .doc-head .at-missing') || {}).textContent || '',
                  tab: ((document.querySelector('%(F)s .dv-tabs .on') || {}).textContent || '').replace(/\\d+$/, ''),
                  clear: (() => { const n = document.querySelector('%(F)s .target-flash'), h = document.querySelector('%(F)s .doc-head');
                                  return n && h ? Math.round(n.getBoundingClientRect().top - h.getBoundingClientRect().bottom) >= 0 : null; })() })""" % {"F": F}
    for feature, file, at in cases:
        show(feature, file, at)
        wait(p, "window.__flashes.length > 0 || !!document.querySelector('%s .doc-head .at-missing')" % F)
        got = landed[f"{feature} · {file} at {at}"] = p.js(where)
        if at == "Z9":
            if got["flashed"] or "isn't in this document" not in got["missing"]:
                problems.append(f"an unknown name: {got}")
        elif at not in got["flashed"] or got["missing"] or got["clear"] is False:
            problems.append(f"{feature} · {file} at {at}: {got}")
        elif file.endswith(" - Ticket.md"):  # a linked ticket's key opens its tab (its label, without the count)
            tab = got["onTab"] = p.js("(b => b ? b.firstChild.textContent : '')(document.querySelector('%s .dv-tabs .on'))" % F)
            if tab != at:
                problems.append(f"{feature} · {file} at {at}: on the tab {tab!r}")
    # the same page, another item: no redraw, just the landing
    show("Demo", "Demo - Task Breakdown.md", "T02")
    wait(p, "window.__flashes.length > 0")
    p.js("document.querySelector('%s .doc-head').dataset.kept = 1; window.__flashes = []; location.hash = featureHref('Demo', 'Demo - Task Breakdown.md', 'T04'); 1" % F)
    wait(p, "window.__flashes.length > 0")
    got = landed["Demo · Task Breakdown, then T04"] = {**p.js(where), "redrawn": p.js("!document.querySelector('%s .doc-head[data-kept]')" % F)}
    if "T04" not in got["flashed"] or got["redrawn"]:
        problems.append(f"a second landing on the same page: {got}")
    res["landing"] = landed

    # the depth is kept per kind (the sweep left every kind at Everything), Read when none is kept
    show("Demo", "Demo - Task Breakdown.md")
    depth("gist")
    show("Demo", "Demo - Tech Plan.md")
    plan = p.js(state)["depth"]
    show("Demo", "Demo - Task Breakdown.md")
    kept = {"breakdown": p.js(state)["depth"], "plan": plan, "stored": p.js("localStorage.getItem('tt-dv-depth:Task Breakdown')")}
    p.js("for (const k of Object.keys(localStorage)) if (k.startsWith('tt-dv-')) localStorage.removeItem(k); 1")
    show("Demo", "Demo - Task Status.md")
    kept["noneKept"] = p.js(state)["depth"]
    res["depthKept"] = kept
    if kept != {"breakdown": "gist", "plan": "full", "stored": "gist", "noneKept": "read"}:
        problems.append(f"depth per kind: {kept}")

    # the documents strip: this document marked, another one a click away
    show("Demo", "Demo - Task Breakdown.md")
    fam = {"strip": p.js(state)["family"]}
    p.js("[...document.querySelectorAll('%s .doc-head .dv-family a')].find(a => a.textContent === 'Status').click(); 1" % F)
    wait(p, "(document.querySelector('%s .doc-head h2') || {}).textContent === 'Task Status'" % F)
    fam["opened"] = p.js("(document.querySelector('%s .doc-head h2') || {}).textContent" % F)
    fam["strip after"] = p.js(state)["family"]
    res["family"] = fam
    if fam["strip"] != "Plan Breakdown* Status" or fam["opened"] != "Task Status" or fam["strip after"] != "Plan Breakdown Status*":
        problems.append(f"documents strip: {fam}")

    # a chip: its hover card, its Trace drawer, a chip in the drawer traced in turn, and the drawer's Open link
    show("Demo", "Demo - Tech Plan.md")
    p.js("([...document.querySelectorAll('%s .dv-tabs button')].find(b => b.textContent.startsWith('Requirements')) || { click() {} }).click(); 1" % F)
    chip = "document.querySelector('%s .doc-body .dv-id[data-ref=\"R1\"]')" % F
    p.js(chip + ".dispatchEvent(new PointerEvent('pointerenter')); 1")
    wait(p, "!!document.querySelector('.dv-peek')")
    trace = {"card": p.js("""(c => c && { text: c.innerText.replace(/\\s+/g, ' ').slice(0, 80), buttons: [...c.querySelectorAll('button')].map(b => b.textContent) })(document.querySelector('.dv-peek'))""")}
    p.js("K.closePeek(); " + chip + ".click(); 1")
    drawer = "(t => t && !t.hidden ? t.querySelector('.dv-tr-head .chip').textContent + ' | ' + t.innerText.replace(/\\s+/g, ' ').slice(0, 160) : null)(document.querySelector('%s .dv-trace'))" % F
    trace["drawer"] = p.js(drawer)
    p.js("[...document.querySelectorAll('%s .dv-trace .dv-id')].find(a => /^T\\d/.test(a.dataset.ref)).click(); 1" % F)
    trace["traced"] = p.js(drawer)
    p.js("document.querySelector('%s .dv-trace .dv-act').click(); 1" % F)
    wait(p, "(document.querySelector('%s .doc-head h2') || {}).textContent === 'Task Breakdown' && window.__flashes.length > 0" % F)
    trace["opened"] = {"doc": p.js("(document.querySelector('%s .doc-head h2') || {}).textContent" % F), "flashed": p.js("window.__flashes.slice()"),
                       "hash": p.js("decodeURIComponent(location.hash).replace(/^#feature\\//, '')")}
    show("Demo", "Demo - Tech Plan.md")
    trace["keptOnReturn"] = p.js(drawer)
    p.js("document.querySelector('%s .dv-trace .x').click(); 1" % F)
    trace["closed"] = p.js("document.querySelector('%s .dv-trace').hidden" % F)
    res["trace"] = trace
    if (not trace["card"] or "Trace its links" not in trace["card"]["buttons"] or not (trace["drawer"] or "").startswith("R1")
            or not (trace["traced"] or "").startswith("T0") or trace["opened"]["doc"] != "Task Breakdown" or not trace["closed"]):
        problems.append(f"trace: {trace}")

    # the right-click menu on a chip: the ways to open its item, and its trace
    p.js("""(a => { const r = a.getBoundingClientRect();
                    a.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 4, clientY: r.y + 4 })); })(%s); 1""" % chip)
    wait(p, "!!document.querySelector('.linkmenu')")
    menu = res["menu"] = p.js("({ head: (document.querySelector('.linkmenu-head') || {}).textContent, items: [...document.querySelectorAll('.linkmenu button')].map(b => b.textContent + (b.disabled ? ' (off)' : '')) })")
    p.js("[...document.querySelectorAll('.linkmenu button')].find(b => b.textContent === 'Trace its links').click(); 1")
    menu["traced"] = p.js(drawer)
    p.js("document.querySelector('%s .dv-trace .x').click(); 1" % F)
    if menu["items"] != ["Open", "Open in side panel (off)", "Open in main panel", "Trace its links"] or not (menu["traced"] or "").startswith("R1"):
        problems.append(f"menu: {menu}")

    # an ID the documents don't define: a chip that says so, and a trace that says so
    show("Views", "Views - Future Iterations.md")
    missing = {"chips": p.js("[...document.querySelectorAll('%s .doc-body .dv-id-missing')].map(a => a.dataset.ref + ': ' + a.title)" % F)}
    p.js("document.querySelector('%s .doc-body .dv-id-missing').click(); 1" % F)
    missing["trace"] = p.js("((document.querySelector('%s .dv-trace:not([hidden])') || {}).innerText || '').replace(/\\s+/g, ' ')" % F)
    p.js("(document.querySelector('%s .dv-trace .x') || { click() {} }).click(); 1" % F)
    res["missingId"] = missing
    if not missing["chips"] or "isn't defined in this feature's documents" not in missing["trace"]:
        problems.append(f"missing ID: {missing}")

    # the plain markdown: a working note with no viewer, a model the server couldn't read, no models, a viewer that throws
    fall = {}
    show("Demo", ".tt/Demo - Task Status/step-log.md")
    fall["no viewer"] = p.js(state)
    try:
        p.js("""(() => { window.__realApi = api;
                         api = (path, body) => window.__realApi(path, body).then(d => path.startsWith('/api/doc/models') ? { ...d, errors: { 'Tech Plan': 'ValueError: stood in' } } : d);
                         dvModels.clear(); return 1; })()""")
        show("Demo", "Demo - Tech Plan.md")
        fall["model error"] = p.js(state)
        show("Demo", "Demo - Task Breakdown.md")
        fall["model error, another kind"] = p.js(state)
        p.js("api = (path, body) => path.startsWith('/api/doc/models') ? Promise.reject(new Error('stood in')) : window.__realApi(path, body); dvModels.clear(); 1")
        show("Demo", "Demo - Task Breakdown.md")
        fall["no models"] = p.js(state)
        p.js("api = window.__realApi; dvModels.clear(); window.__render = DV.viewers['Lite Brief'].render; DV.viewers['Lite Brief'].render = () => { throw new Error('stood in'); }; 1")
        show("Lite", "Lite - Lite Brief.md")
        fall["viewer throws"] = p.js(state)
        p.js("DV.viewers['Lite Brief'].render = window.__render; 1")
        show("Lite", "Lite - Lite Brief.md")
        p.js("DV.viewers['Lite Brief'].render = () => { throw new Error('stood in'); }; 1")
        depth("gist")
        fall["viewer throws on a redraw"] = p.js(state)
    finally:
        p.js("api = window.__realApi; dvModels.clear(); if (window.__render) DV.viewers['Lite Brief'].render = window.__render; 1")
    res["fallback"] = {k: {x: v[x] for x in ("title", "viewer", "markdown", "sticky", "switches", "idlinks")} for k, v in fall.items()}
    for k, v in fall.items():
        viewer = k == "model error, another kind"
        if bool(v["viewer"]) != viewer or v["markdown"] == viewer or v["sticky"] != viewer or (v["switches"] > 0) != viewer:
            problems.append(f"fallback, {k}: {v}")
    if not fall["model error"]["idlinks"]:
        problems.append("fallback: the markdown's IDs aren't linked")

    res["warnings"] = p.js("window.__warns.slice()")
    if sum("Lite Brief viewer failed" in w for w in res["warnings"]) != 2:
        problems.append(f"warnings: {res['warnings']}")
    res["pageErrors"] = p.js("window.__errs.slice()")
    if res["pageErrors"]:
        problems.append(f"page errors: {res['pageErrors']}")
    p.js("for (const k of Object.keys(localStorage)) if (k.startsWith('tt-dv-')) localStorage.removeItem(k); sessionStorage.removeItem('tt-doc-mode'); 1")
    res["problems"] = problems
    return res


def check_sections(p):
    """The Features page's table, drawn from the real feature list with sample live states (the page's api() is
    stood in for; nothing is started): live features first, a feature moving to the top when its live state changes,
    a row's parts (its glyph per section, sections done, session, documents), the filter chips (Live, and back to
    All), the search box, the header buttons, and no sideways overflow of the page with many features or in a
    narrow window (the table scrolls in its own box)."""
    res = {}
    rows = "[...document.querySelectorAll('#page-home .ag-frow')].map(r => r.dataset.name)"
    try:
        p.js("""(() => {
          window.__real = { api };
          window.__liveNames = null; // the first listed feature, once the list is known
          window.__liveAll = false; window.__copies = 0;
          api = async (path, body) => {
            const d = await window.__real.api(path, body);
            if (path !== '/api/features') return d;
            window.__names = d.features.map(f => f.name);
            if (!window.__liveNames) window.__liveNames = window.__names.slice(-1);
            let list = d.features;
            if (window.__copies) {
              list = [];
              for (let i = 0; i < window.__copies; i++) list.push({ ...d.features[0], name: d.features[0].name + ' copy ' + i });
              window.__liveNames = list.filter((_, i) => i % 2 === 0).map(f => f.name);
            }
            return { ...d, features: list.map(f => ({ ...f, live: (window.__liveAll || window.__liveNames.includes(f.name)) ? { name: f.name + ' : Build', status: 'running', tag: 's-' + f.name } : null })) };
          };
          featureFilter = 'all'; featureSearch = '';
          location.hash = '#home'; renderHome(); return 1; })()""")
        wait(p, "!!window.__names && !!document.querySelector('#page-home #feature-table .ag-frow.live')")
        res["liveFirst"] = p.js(f"""({{ rows: {rows}, live: [...document.querySelectorAll('#page-home .ag-frow.live')].map(r => r.dataset.name),
            listedLast: window.__names[window.__names.length - 1] }})""")
        res["rowParts"] = p.js("""[...document.querySelectorAll('#page-home .ag-frow')].slice(0, 2).map(r => ({
            name: r.querySelector('.ag-fname b').textContent, title: r.querySelector('.ag-fname span').textContent,
            glyphs: [...r.querySelectorAll('td.ag-gc')].map(td => td.title || '·'), done: r.querySelector('.ag-mini b').textContent,
            session: (r.querySelector('.ag-livechip') || {}).textContent || '', docs: r.children[r.children.length - 2].textContent,
            href: r.querySelector('a.ag-fname').getAttribute('href') }))""")
        p.js("window.__liveNames = [window.__names[1]]; renderHome(true); 1")
        wait(p, f"{rows}[0] === window.__names[1]")
        res["move"] = p.js(f"({{ first: {rows}[0], second: window.__names[1] }})")
        p.js("document.querySelector('#page-home .ag-fchip[data-filter=\"live\"]').click(); 1")
        res["liveFilter"] = p.js(f"({{ rows: {rows}, on: document.querySelector('#page-home .ag-fchip.on').dataset.filter }})")
        p.js("document.querySelector('#page-home .ag-fchip[data-filter=\"all\"]').click(); 1")
        p.js("(() => { const s = document.querySelector('#feature-search'); s.value = window.__names[0].slice(0, 3); s.dispatchEvent(new Event('input')); })(); 1")
        res["search"] = p.js(f"({{ typed: document.querySelector('#feature-search').value, rows: {rows} }})")
        p.js("(() => { const s = document.querySelector('#feature-search'); s.value = 'no such feature at all'; s.dispatchEvent(new Event('input')); })(); 1")
        res["noMatch"] = p.js("({ rows: document.querySelectorAll('#page-home .ag-frow').length, empty: !document.querySelector('#page-home .ag-fempty').hidden })")
        p.js("(() => { const s = document.querySelector('#feature-search'); s.value = ''; s.dispatchEvent(new Event('input')); })(); 1")
        res["buttons"] = p.js("""(() => {
          const texts = [...document.querySelectorAll('#page-home .fhead button')].map(b => b.textContent);
          const btn = [...document.querySelectorAll('#page-home .fhead button')].find(b => b.textContent.startsWith('New feature'));
          btn.click();
          const opened = !!document.querySelector('#page-home .fhead + .new-feature');
          btn.click();
          return { texts, opened, closed: !document.querySelector('#page-home .new-feature') }; })()""")
        p.js("window.__copies = 40; renderHome(true); 1")
        wait(p, "document.querySelectorAll('#page-home .ag-frow').length >= 40")
        fit = """(() => { const h = document.querySelector('#page-home');
          return { overflow: h.scrollWidth > h.clientWidth, rows: h.querySelectorAll('.ag-frow').length }; })()"""
        res["many"] = {"normal": p.js(fit)}
        p.call("Emulation.setDeviceMetricsOverride", width=480, height=900, deviceScaleFactor=1, mobile=False)
        time.sleep(0.5)
        res["many"]["narrow"] = p.js(fit)
        p.call("Emulation.clearDeviceMetricsOverride")
    finally:
        try:
            p.call("Emulation.clearDeviceMetricsOverride")
        except Exception:
            pass
        p.js("if (window.__real) { api = window.__real.api; } featureFilter = 'all'; featureSearch = ''; location.hash = '#home'; 1")
    return res


def check_tabs(p):
    """The workflow tabs, drawn from two sample sessions in the page (nothing is
    started; the page's api() and confirm() are stood in for while it runs): the
    Features tab and a tab for each session with its status dot, the tab on screen
    and its panel, × asking before it stops a session that is going and not for an
    ended one, the closed tab gone, and a tab that is not there."""
    res = {}
    p.js("""(() => {
      window.__real = { api, confirm };
      window.__asked = []; window.__posted = [];
      window.__sample = [
        { tag: 's-t1', feature: 'Demo', name: 'Demo : Workflow', status: 'running', started: Date.now() / 1000 - 60, project: 'p', command: '/tt-workflow', usage: null },
        { tag: 's-t2', feature: 'Draft', name: 'Draft : Workflow', status: 'ended', started: Date.now() / 1000 - 120, project: 'p', command: '/tt-workflow', usage: null }];
      window.confirm = m => { window.__asked.push(m); return true; };
      api = async (path, body) => {
        if (path === '/api/sessions') return window.__sample;
        if (path === '/api/session/stop') { window.__posted.push(body.tag); window.__sample = window.__sample.filter(s => s.tag !== body.tag); return { ok: true, killed: true, said: '' }; }
        return window.__real.api(path, body);
      };
      location.hash = '#home'; return 1; })()""")
    wait(p, "!!document.querySelector('#page-home .wtabs .wtab[data-tag]')")
    tabs = """[...document.querySelectorAll('#page-home .wtabs .wtab')].map(t => t.innerText.trim() + (t.classList.contains('on') ? ' *' : '') + ' ' + [...t.querySelectorAll('.wdot')].map(d => d.className.replace('wdot ', '')).join(''))"""
    res["onList"] = p.js(tabs)
    # A question from that session: a toast with Go, which lands on the question's
    # card on its tab (scrolled to, flashed) and takes the toast away.
    p.js("""(() => {
      if (companion) document.body.classList.add('expanded');
      onEvent({ type: 'ask', id: 'zz9', tag: 's-t1', feature: 'Demo', source: 'Demo : Workflow', ts: Date.now() / 1000,
                link: '#workflows/s-t1/ask/zz9', questions: [{ question: 'Which way?', options: ['Left', 'Right'] }] });
      return 1; })()""")
    res["toast"] = {"text": p.js("(document.querySelector('#toasts .toast') || {innerText: ''}).innerText.replace(/\\s+/g, ' ')")}
    p.js("document.querySelector('#toasts .toast .go-btn').click(); 1")
    wait(p, "!!document.querySelector('#page-home .live-questions .card.nudge')")
    res["goLands"] = {"hash": p.js("location.hash"), "toasts": p.js("document.querySelectorAll('#toasts .toast').length"),
                      "card": p.js("document.querySelector('#page-home .live-questions .card.nudge').innerText.replace(/\\s+/g, ' ').slice(0, 60)"),
                      "inView": p.js("(r => r.bottom > 0 && r.top < innerHeight)(document.querySelector('#page-home .live-questions .card.nudge').getBoundingClientRect())")}
    # The panel's order, then the answer: the card flies to "Previously answered" as a
    # small box titled by the question, opened and closed by a click; a second answer
    # lands above the first; a declined one says so when opened.
    res["order"] = p.js("""[...document.querySelectorAll('#page-home .card.live > *')].map(n => n.className.split(' ')[0])
                            .filter(c => ['live-questions', 'live-say', 'activity', 'live-answered'].includes(c))""")
    # the history reads newest first: what arrives later is above what arrived before
    p.js("""onEvent({ type: 'activity', kind: 'prompt', tag: 's-t1', text: 'first thing', ts: Date.now() / 1000 });
            onEvent({ type: 'activity', kind: 'prompt', tag: 's-t1', text: 'second thing', ts: Date.now() / 1000 }); 1""")
    res["historyNewestFirst"] = p.js("[...document.querySelectorAll('#page-home .card.live ol.activity .act')].map(r => r.innerText.replace(/\\\\s+/g, ' ').trim()).filter(t => /thing/.test(t))")
    # How the history reads: no caption between the message box and the list, the newest row is marked, a row arriving now is
    # animating and lit, older rows are fainter, and a fade rising from the foot shows while there is more below and goes at the end.
    res["noCaption"] = p.js("!document.querySelector('#page-home .card.live .act-head') && document.querySelector('#page-home .card.live .live-say').nextElementSibling.classList.contains('activity')")
    p.js("onEvent({ type: 'activity', kind: 'prompt', tag: 's-t1', text: 'arriving now', ts: Date.now() / 1000 }); 1")
    res["arrival"] = p.js("""(() => { const li = document.querySelector('#page-home .card.live ol.activity > .act'); return { text: li.innerText.replace(/\\\\s+/g, ' ').trim(),
        animating: li.getAnimations().length > 0, lit: li.classList.contains('fresh'), marked: getComputedStyle(li).boxShadow !== 'none' }; })()""")
    p.js("for (let n = 0; n < 40; n++) onEvent({ type: 'activity', kind: 'prompt', tag: 's-t1', text: 'older ' + n, ts: Date.now() / 1000 }); 1")
    time.sleep(0.6)
    res["fadeAndAge"] = p.js("""(() => { const l = document.querySelector('#page-home .card.live ol.activity'); const rows = [...l.querySelectorAll(':scope > .act')];
        const after = getComputedStyle(l, '::after');
        const r = { moreBelow: l.classList.contains('more'), fadeHeight: after.height, opacity: [0, 5, 8, 12].map(n => getComputedStyle(rows[n]).opacity) };
        l.scrollTop = l.scrollHeight; return r; })()""")
    time.sleep(0.3)
    res["fadeGoesAtEnd"] = p.js("document.querySelector('#page-home .card.live ol.activity').classList.contains('more')")
    p.js("document.querySelector('#page-home .card.live ol.activity').scrollTop = 0; 1")
    # questions waiting for the person: the panel's button appears (pulsing) with the count, the rail's item pulses; none: both go
    p.js("""window.__f0 = featureCache.get('Demo');
            featureCache.set('Demo', { docList: [], notes: [], ...(window.__f0 || {}), name: 'Demo', decide: { open: 2, apply: 0, kinds: ['challenge'] } }); 1""")
    res["decideButton"] = p.js("""(() => { const b = document.querySelector('#page-home .live-decide'); if (!b) return null; const cs = getComputedStyle(b);
        return { hidden: b.hidden, text: b.textContent, href: b.getAttribute('href'), pulse: cs.animationName, display: cs.display }; })()""")
    res["railPulse"] = p.js("""(() => { const nav = featureNav(featureCache.get('Demo'), null, false, { side: true }); document.body.append(nav);
        const a = nav.querySelector('.fnav-item.decide-pulse'); const r = a ? { text: a.innerText.replace(/\\\\s+/g, ' ').trim(), anim: getComputedStyle(a).animationName } : null;
        const onIt = featureNav(featureCache.get('Demo'), null, false, { decide: true }).querySelector('.decide-pulse');
        nav.remove(); return { ...r, notWhenOpen: !onIt }; })()""")
    p.js("featureCache.set('Demo', { ...featureCache.get('Demo'), decide: null }); 1")
    res["decideButtonGone"] = p.js("(() => { const b = document.querySelector('#page-home .live-decide'); return { hidden: b.hidden, display: getComputedStyle(b).display }; })()")
    p.js("if (window.__f0) featureCache.set('Demo', window.__f0); else featureCache.delete('Demo'); 1")
    p.js("onEvent({ type: 'answered', id: 'zz9', tag: 's-t1', answers: { 'Which way?': 'Left' } }); 1")
    res["flight"] = {"ghost": p.js("!!document.querySelector('.abox-ghost')")}
    wait(p, "!document.querySelector('.abox-ghost')")
    boxes = "[...document.querySelectorAll('#page-home .live-answered .abox .abox-title')].map(t => t.textContent)"
    body = "getComputedStyle(document.querySelector('#page-home .abox-body')).display"
    res["answeredBox"] = {"boxes": p.js(boxes), "active": p.js("getComputedStyle(document.querySelector('#page-home .live-questions')).display"),
                          "bodyClosed": p.js(body), "spacers": p.js("document.querySelectorAll('.abox-spacer').length")}
    p.js("document.querySelector('#page-home .abox-head').click(); 1")
    res["opened"] = {"expanded": p.js("document.querySelector('#page-home .abox-head').getAttribute('aria-expanded')"), "body": p.js(body),
                     "answer": p.js("document.querySelector('#page-home .abox-body .answer').textContent")}
    p.js("document.querySelector('#page-home .abox-head').click(); 1")
    res["closed"] = {"expanded": p.js("document.querySelector('#page-home .abox-head').getAttribute('aria-expanded')"), "body": p.js(body)}
    p.js("""(() => {
      onEvent({ type: 'ask', id: 'zz8', tag: 's-t1', feature: 'Demo', source: 'Demo : Workflow', ts: Date.now() / 1000,
                link: '#workflows/s-t1/ask/zz8', questions: [{ question: 'Which colour?', options: ['Red', 'Blue'] }] });
      onEvent({ type: 'answered', id: 'zz8', tag: 's-t1', declined: true }); return 1; })()""")
    wait(p, "document.querySelectorAll('#page-home .live-answered .abox').length === 2 && !document.querySelector('.abox-ghost')")
    p.js("document.querySelector('#page-home .abox-head').click(); 1")
    res["second"] = {"boxes": p.js(boxes), "declined": p.js("document.querySelector('#page-home .abox-body').innerText.trim()")}
    p.js("location.hash = '#home'; 1")
    wait(p, "!!document.querySelector('#page-home .wtab[data-tag]')")
    p.js("location.hash = '#workflows/s-t1'; 1")
    wait(p, "!!document.querySelector('#page-home .live-head')")
    res["redrawn"] = {"boxes": p.js(boxes), "ghost": p.js("!!document.querySelector('.abox-ghost')")}
    res["onTab"] = {"tabs": p.js(tabs), "panel": p.js("document.querySelector('#page-home .live-head h4').textContent"),
                    "open": p.js("document.querySelector('#page-home .live-head button').textContent")}
    p.js("document.querySelector('#page-home .wtab[data-tag=\"s-t1\"] .x').click(); 1")
    wait(p, "location.hash === '#home' && !document.querySelector('#page-home .wtab[data-tag=\"s-t1\"]')")
    res["afterStop"] = {"asked": p.js("window.__asked.length"), "posted": p.js("window.__posted"), "tabs": p.js(tabs), "hash": p.js("location.hash")}
    p.js("document.querySelector('#page-home .wtab[data-tag=\"s-t2\"] .x').click(); 1")
    wait(p, "!document.querySelector('#page-home .wtab[data-tag]')")
    res["afterDismiss"] = {"asked": p.js("window.__asked.length"), "posted": p.js("window.__posted"), "tabs": p.js(tabs)}
    p.js("location.hash = '#workflows/s-nope'; 1")
    wait(p, "!!document.querySelector('#page-home .wtabs') && /isn.t here/.test(document.querySelector('#page-home').innerText)")
    res["gone"] = p.js("document.querySelector('#page-home').innerText.replace(/\\s+/g, ' ').trim()")
    # A tab clicked while the list of features is still loading must not have the list drawn
    # over it later (the list's 30s refresh timer must not be armed by the stale route), and
    # the tab's own link must redraw it if the page is ever out of step with the hash.
    p.js("""(() => {
      window.__sample = [{ tag: 's-t1', feature: 'Demo', name: 'Demo : Workflow', status: 'running', started: Date.now() / 1000 - 60, project: 'p', command: '/tt-workflow', usage: null }];
      window.__log = []; window.__timers = []; window.__realSI = window.setInterval;
      window.setInterval = (f, ms, ...a) => { if (ms === 30000) window.__timers.push(f); return window.__realSI(f, ms, ...a); };
      const was = api;
      window.__beforeSlow = was;
      api = async (path, body) => {
        if (path !== '/api/features') return was(path, body);
        await new Promise(r => setTimeout(r, 1500));  // the list is slow to load
        const got = await was(path, body); window.__log.push('features-loaded'); return got; };
      location.hash = '#home'; return 1; })()""")
    time.sleep(0.3)
    p.js("location.hash = '#workflows/s-t1'; 1")
    wait(p, "!!document.querySelector('#page-home .live-head')")
    wait(p, "window.__log.includes('features-loaded')")
    time.sleep(0.5)  # the stale route's next lines have run by now
    res["staleList"] = {"timersArmed": p.js("window.__timers.length"), "stillOnTab": p.js("!!document.querySelector('#page-home .live-head')"),
                        "hash": p.js("location.hash")}
    p.js("document.querySelector('#page-home .wf-body').replaceChildren(); 1")  # out of step with the hash
    p.js("document.querySelector('#page-home .wtab[data-tag=\"s-t1\"] a').click(); 1")
    wait(p, "!!document.querySelector('#page-home .live-head')")
    res["tabLinkRedraws"] = p.js("!!document.querySelector('#page-home .live-head')")
    p.js("window.setInterval = window.__realSI; api = window.__beforeSlow; 1")
    p.js("api = window.__real.api; window.confirm = window.__real.confirm; location.hash = '#home'; 1")
    return res


def check_split(p):
    """The documents split beside a workflow tab, with a real session (started
    without opening a terminal) whose reply cites CH1 and R1 of the Draft feature:
    following a link opens it in the pane instead of leaving the workflow, tabs of
    its own (one per document, none twice), a link inside the pane stays there, the
    divider dragged with the mouse and moved with keys, the pane kept across another
    workflow tab and a reload, an unsaved edit asked about, and the pane closing with
    its last tab. Links elsewhere still navigate."""
    res = {}
    p.call("Emulation.setDeviceMetricsOverride", width=1400, height=900, deviceScaleFactor=1, mobile=False)
    HEAD = "((document.querySelector('.dpane .doc-head h2') || {}).textContent || '')"
    panes = """[...document.querySelectorAll('.dpane .wtab')].map(t => t.innerText.replace(/\\s+/g, ' ').trim() + (t.classList.contains('on') ? ' *' : ''))"""
    sizes = """(() => { const l = document.querySelector('.split-left'), s = document.querySelector('.split');
                 return l && s ? { left: Math.round(l.getBoundingClientRect().width), whole: Math.round(s.getBoundingClientRect().width),
                                   saved: localStorage.getItem('tt-split') } : null; })()"""
    p.js("window.confirm = m => { window.__asked.push(m); return window.__yes; }; window.__asked = []; window.__yes = true; location.hash = '#home'; 1")
    wait(p, "!!document.querySelector('#page-home .wtabs')")
    p.js("""window.__t = null; api('/api/root').then(r => Promise.all([
            api('/api/start', { name: 'Draft', section: 'explore', project: r.root }),
            api('/api/start', { name: 'Demo', section: 'build', project: r.root })])).then(([a, b]) => {
              window.__t = [a.tag, b.tag];
              return api('/api/hello', { session: 'sess-d', tag: a.tag }).then(() => api('/api/activity', { tag: a.tag, kind: 'reply',
                text: 'The question is CH1, the requirement it concerns is R1, and the proposal is P1.' }));
            }); 1""")
    wait(p, "!!window.__t")
    tag = p.js("window.__t[0]")
    other = p.js("window.__t[1]")
    p.js(f"location.hash = '#workflows/' + encodeURIComponent('{tag}'); 1")
    wait(p, "document.querySelectorAll('.act.reply a.idlink').length >= 3")
    res["before"] = {"pane": p.js("!!document.querySelector('.dpane')"), "divider": p.js("!!document.querySelector('.split-div')"), "sizes": p.js(sizes)}
    click_link = lambda text: p.js(f"[...document.querySelectorAll('.act.reply a.idlink')].find(a => a.textContent === '{text}').click(); 1")
    click_link("CH1")
    wait(p, "!!document.querySelector('.dpane .doc-head') && !!document.querySelector('.dpane .target-flash')")
    res["ch1"] = {"hash": p.js("location.hash === '#workflows/' + encodeURIComponent(window.__t[0])"), "tabs": p.js(panes),
                  "doc": p.js(HEAD),
                  "flash": p.js("(document.querySelector('.dpane .target-flash') || { innerText: 'gone' }).innerText.slice(0, 50)"),
                  "workflowStill": p.js("!!document.querySelector('.split-left .live-head')")}
    click_link("R1")
    wait(p, "document.querySelectorAll('.dpane .wtab').length === 2 && /Plan/.test(HEAD)".replace("HEAD", HEAD))
    res["r1"] = {"tabs": p.js(panes), "doc": p.js(HEAD)}
    click_link("CH1")
    wait(p, "/Challenges/.test(HEAD)".replace("HEAD", HEAD))
    res["ch1Again"] = {"tabs": p.js(panes), "hash": p.js("location.hash === '#workflows/' + encodeURIComponent(window.__t[0])")}
    # right-clicking a link: our menu (not the browser's), Open / Open in side panel / Open in main panel
    menu = """[...document.querySelectorAll('.linkmenu button')].map(b => b.textContent + (b.disabled ? ' (off)' : ''))"""

    def right_click(target):
        prevented = p.js(f"""(() => {{ const a = {target}; const r = a.getBoundingClientRect();
                              return !a.dispatchEvent(new MouseEvent('contextmenu', {{ bubbles: true, cancelable: true, clientX: r.x + 4, clientY: r.y + 4 }})); }})()""")
        wait(p, "!!document.querySelector('.linkmenu')")
        return prevented

    reply_link = lambda text: f"[...document.querySelectorAll('.act.reply a.idlink')].find(a => a.textContent === '{text}')"
    prevented = right_click(reply_link("P1"))
    res["menuClosedDoc"] = {"prevented": prevented, "items": p.js(menu), "focused": p.js("document.activeElement.textContent")}
    p.js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1")
    res["menuEsc"] = p.js("!document.querySelector('.linkmenu')")
    right_click(reply_link("CH1"))
    res["menuOpenDoc"] = p.js(menu)
    p.js("[...document.querySelectorAll('.linkmenu button')].find(b => b.textContent === 'Navigate to').click(); 1")
    res["navigateTo"] = {"menuGone": p.js("!document.querySelector('.linkmenu')"), "tabs": p.js(panes), "doc": p.js(HEAD),
                         "hash": p.js("location.hash === '#workflows/' + encodeURIComponent(window.__t[0])")}
    right_click(reply_link("P1"))
    p.js("[...document.querySelectorAll('.linkmenu button')].find(b => b.textContent === 'Open in main panel').click(); 1")
    wait(p, "location.hash.startsWith('#feature/Draft/doc/')")
    res["mainPanel"] = {"hash": p.js("decodeURIComponent(location.hash)"), "pane": p.js("!!document.querySelector('.dpane')")}
    # off a workflow tab there is no side panel to open in
    p.js("location.hash = '#feature/Draft/doc/' + encodeURIComponent('Draft - Challenges.md'); 1")
    link = "document.querySelector('#page-feature .fmain :is(a.dv-id:not(.dv-id-missing), a.dv-doclink, a.doclink)')"
    wait(p, "!!" + link)
    right_click(link)
    res["menuOffWorkflow"] = p.js(menu)
    p.js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1")
    p.js(f"location.hash = '#workflows/' + encodeURIComponent('{tag}'); 1")
    wait(p, "document.querySelectorAll('.dpane .wtab').length === 2")
    res["afterMenus"] = {"tabs": p.js(panes), "doc": p.js(HEAD)}
    # right-clicking a tab of the pane: Tatty's menu, with the ways to use that document and to close tabs (not the browser's)
    prevented = right_click("document.querySelector('.dpane .wtab:not(.on)')")
    res["paneTabMenu"] = {"prevented": prevented, "head": p.js("document.querySelector('.linkmenu-head').textContent"), "items": p.js(menu)}
    p.js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1")
    # a link in the pane's document (its documents strip) opens in the pane (its target is a tab already: that one comes up)
    p.js("(document.querySelector('.dpane .dv-family a[title=\"Tech Plan\"]') || [...document.querySelectorAll('.dpane a.doclink:not(.idlink)')].find(a => /Tech Plan/.test(a.dataset.doc))).click(); 1")
    wait(p, "/Plan/.test(HEAD)".replace("HEAD", HEAD))
    res["wikilink"] = {"tabs": p.js(panes), "hash": p.js("location.hash === '#workflows/' + encodeURIComponent(window.__t[0])")}
    # the divider: dragged with the mouse, moved with keys, reset, and kept to the minimums
    box = p.js("(() => { const r = document.querySelector('.split-div').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()")
    start = p.js(sizes)
    drag(p, box["x"], box["y"], box["x"] - 150, box["y"])
    time.sleep(0.2)
    res["drag"] = {"from": start["left"], "to": p.js(sizes), "now": p.js("document.querySelector('.split-div').getAttribute('aria-valuenow')")}
    box = p.js("(() => { const r = document.querySelector('.split-div').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()")
    drag(p, box["x"], box["y"], 5, box["y"])
    time.sleep(0.2)
    res["dragFarLeft"] = p.js(sizes)
    p.js("document.querySelector('.split-div').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); 1")
    res["arrowRight"] = p.js(sizes)
    p.js("document.querySelector('.split-div').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); 1")
    res["reset"] = p.js(sizes)
    # another workflow tab and back: the pane and its tabs stay
    p.js(f"location.hash = '#workflows/' + encodeURIComponent('{other}'); 1")
    wait(p, f"!!document.querySelector('.split-left .wtab.on[data-tag=\"{other}\"]')")
    res["otherTab"] = {"tabs": p.js(panes), "workflow": p.js("document.querySelector('.split-left .live-head h4').textContent")}
    p.js(f"location.hash = '#workflows/' + encodeURIComponent('{tag}'); 1")
    wait(p, f"!!document.querySelector('.split-left .wtab.on[data-tag=\"{tag}\"]')")
    res["back"] = {"tabs": p.js(panes), "doc": p.js(HEAD)}
    # a reload keeps the tabs and the divider
    p.js("location.reload(); 1")
    time.sleep(2)
    wait(p, "document.querySelectorAll('.dpane .wtab').length === 2 && !!document.querySelector('.dpane .doc-head')")
    res["reload"] = {"tabs": p.js(panes), "sizes": p.js(sizes)}
    # an unsaved edit is asked about before its tab closes
    p.js("window.confirm = m => { window.__asked.push(m); return window.__yes; }; window.__asked = []; window.__yes = false; 1")
    p.js("[...document.querySelectorAll('.dpane .mode-btn')].find(b => b.textContent === 'Edit').click(); 1")
    wait(p, "!!document.querySelector('.dpane textarea.doc-edit')")
    p.js("(() => { const t = document.querySelector('.dpane textarea.doc-edit'); t.value += '\\nunsaved'; t.dispatchEvent(new Event('input', { bubbles: true })); })(); 1")
    p.js("document.querySelector('.dpane .wtab.on .x').click(); 1")
    res["dirtyClose"] = {"asked": p.js("window.__asked"), "tabs": p.js(panes)}
    p.js("window.__yes = true; document.querySelector('.dpane .wtab.on .x').click(); 1")
    wait(p, "document.querySelectorAll('.dpane .wtab').length === 1")
    wait(p, HEAD + " !== ''")
    res["afterDiscard"] = {"tabs": p.js(panes), "doc": p.js(HEAD)}
    # the last tab closes the pane and its divider
    p.js("document.querySelector('.dpane .wtab .x').click(); 1")
    wait(p, "!document.querySelector('.dpane')")
    res["closed"] = {"pane": p.js("!!document.querySelector('.dpane')"), "divider": p.js("!!document.querySelector('.split-div')"), "sizes": p.js(sizes),
                     "stored": p.js("sessionStorage.getItem('tt-docpane')")}
    # the documents rail beside the workflow: its documents open in the side panel, and it collapses to a button
    rail = "document.querySelector('#page-home .frail')"
    labels = "[...document.querySelectorAll('#page-home .frail .fnav-item')].map(a => a.querySelector('span').textContent)"
    state = f"""(() => {{ const r = {rail}, n = r.querySelector('.fnav'), t = r.querySelector('.rail-toggle');
                  return {{ collapsed: r.classList.contains('collapsed'), navShown: getComputedStyle(n).display !== 'none', railWidth: Math.round(r.getBoundingClientRect().width),
                           split: Math.round(document.querySelector('.split').getBoundingClientRect().width), toggle: t.textContent + ' | ' + t.title,
                           stored: localStorage.getItem('tt-rail') }}; }})()"""
    res["rail"] = {"items": p.js(labels), "state": p.js(state)}
    p.js("[...document.querySelectorAll('#page-home .frail .fnav-item')].find(a => a.querySelector('span').textContent === 'Challenges').click(); 1")
    wait(p, "!!document.querySelector('.dpane .doc-head')")
    res["railOpen"] = {"hashStays": p.js(f"location.hash === '#workflows/' + encodeURIComponent('{tag}')"), "tabs": p.js(panes),
                       "marked": p.js("[...document.querySelectorAll('#page-home .frail .fnav-item.on')].map(a => a.querySelector('span').textContent)")}
    p.js("document.querySelector('#page-home .rail-toggle').click(); 1")
    res["railCollapsed"] = p.js(state)
    p.js("location.reload(); 1")
    time.sleep(2)
    wait(p, f"!!{rail} && !!document.querySelector('.dpane .doc-head')")
    res["railAfterReload"] = p.js(state)
    p.js("document.querySelector('#page-home .rail-toggle').click(); 1")
    res["railExpanded"] = p.js(state)
    p.js("document.querySelector('.dpane .wtab .x').click(); 1")
    wait(p, "!document.querySelector('.dpane')")
    p.js("location.hash = '#feature/Draft'; 1")
    wait(p, "!!document.querySelector('#page-feature .frail .fnav')")
    res["railOnFeaturePage"] = {"toggle": p.js("!!document.querySelector('#page-feature .frail .rail-toggle')"),
                                "items": p.js("[...document.querySelectorAll('#page-feature .fnav-item')].map(a => a.querySelector('span').textContent)"),
                                "stillNavigates": p.js("document.querySelector('#page-feature .fnav-item[href*=\"/doc/\"]').getAttribute('href')")}
    # elsewhere a link still navigates
    p.js("location.hash = '#home'; 1")
    res["offWorkflow"] = p.js("(() => { const was = location.hash; return { opened: openInPane('Draft', 'Draft - Challenges.md', 'CH1'), unchanged: location.hash === was }; })()")
    return res


def check_chats(p):
    """Chats, in the side chat panel ("Ask Claude", after the session badge), with a real session (started
    without opening a terminal) whose reply holds a sentence and a code block: right-clicking selected text offers
    "Ask about this in the side chat", which opens a side chat in the panel holding the text and its context, sent
    in front of the first message with what is on screen; a code block's own "Ask about it"; the workflow still
    taking its activity meanwhile; no chat "+" or chat tab on the workflow strip or the documents pane; the panel
    staying open on another page, and over a reload; New chat; History; an old #chats/<id> link; and a chat closed
    from History. The server needs a stand-in claude (TATTY_CLAUDE) for the answers."""
    res = {}
    p.call("Emulation.setDeviceMetricsOverride", width=1400, height=900, deviceScaleFactor=1, mobile=False)
    menu = """[...document.querySelectorAll('.linkmenu button')].map(b => b.textContent + (b.disabled ? ' (off)' : ''))"""
    on = "document.querySelector('#sidechat .chat').dataset.chat"
    p.js("window.confirm = m => { (window.__asked = window.__asked || []).push(m); return true; }; localStorage.removeItem('tt-sidechat'); location.hash = '#home'; 1")
    wait(p, "!!document.querySelector('#page-home .wtabs') && !!document.querySelector('#sidechat-btn')")
    res["button"] = p.js("({ afterBadge: document.getElementById('mod').nextElementSibling.id, text: document.querySelector('#sidechat-btn').innerText.trim(), closed: document.querySelector('#sidechat').hidden })")
    p.js("""window.__t = null; api('/api/root').then(r => api('/api/start', { name: 'Draft', section: 'explore', project: r.root })).then(a => {
              window.__t = a.tag;
              return api('/api/hello', { session: 'sess-chat', tag: a.tag }).then(() => api('/api/activity', { tag: a.tag, kind: 'reply',
                text: 'Run the checks first.\\n\\n```bash\\nbash tools/test-tatty.sh\\n```\\n\\nThen retry the upload when they pass.' }));
            }); 1""")
    wait(p, "!!window.__t")
    tag = p.js("window.__t")
    p.js(f"location.hash = '#workflows/' + encodeURIComponent('{tag}'); 1")
    wait(p, "!!document.querySelector('.act.reply .codeblock')")
    res["codeBar"] = p.js("[...document.querySelectorAll('.act.reply .code-actions button')].map(b => b.textContent)")
    res["noChatPlus"] = p.js("document.querySelectorAll('.wtab-add, .wtab.chat').length")
    # a right-click with nothing selected shows nothing: the browser's menu is never Tatty's
    res["noSelection"] = p.js("""(() => { getSelection().removeAllRanges(); const e = document.querySelector('.act.reply .md p');
                                 return { prevented: !e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
                                          menu: !!document.querySelector('.linkmenu') }; })()""")
    prevented = p.js("""(() => {
        const para = [...document.querySelectorAll('.act.reply .md p')].find(x => x.textContent.includes('retry the upload'));
        const tn = [...para.childNodes].find(n => n.nodeType === 3 && n.textContent.includes('retry the upload'));
        const i = tn.textContent.indexOf('retry the upload'), r = document.createRange();
        r.setStart(tn, i); r.setEnd(tn, i + 'retry the upload'.length);
        getSelection().removeAllRanges(); getSelection().addRange(r);
        const b = para.getBoundingClientRect();
        return !para.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: b.x + 4, clientY: b.y + 4 })); })()""")
    wait(p, "!!document.querySelector('.linkmenu')")
    res["selectionMenu"] = {"prevented": prevented, "items": p.js(menu)}
    p.js("[...document.querySelectorAll('.linkmenu button')].find(b => b.textContent === 'Ask about this in the side chat').click(); 1")
    wait(p, "!document.querySelector('#sidechat').hidden && !!document.querySelector('#sidechat .chat .chat-context')")
    res["sideChat"] = {"hashStays": p.js(f"location.hash === '#workflows/' + encodeURIComponent('{tag}')"),
                       "workflowStill": p.js("!!document.querySelector('.split-left .live-head')"),
                       "pagePushed": p.js("document.querySelector('#page-home').getBoundingClientRect().right <= document.querySelector('#sidechat').getBoundingClientRect().left + 1"),
                       "summary": p.js("document.querySelector('#sidechat .chat-summary').textContent"),
                       "selected": p.js("document.querySelector('#sidechat .chat-selected').textContent"),
                       "around": p.js("(document.querySelector('#sidechat .chat-around pre') || {}).textContent || ''"),
                       "sees": p.js("document.querySelector('.sdc-sees').textContent"),
                       "focused": p.js("document.activeElement === document.querySelector('#sidechat .chat-box')")}
    p.js("(() => { document.querySelector('#sidechat .chat-box').value = 'Why retry?'; document.querySelector('#sidechat .chat-form').requestSubmit(); })(); 1")
    wait(p, "!!document.querySelector('#sidechat .chat-msg.claude')")
    res["answered"] = {"messages": p.js("[...document.querySelectorAll('#sidechat .chat-msg')].map(m => m.innerText.replace(/\\s+/g, ' ').trim())"),
                       "contextSent": p.js("document.querySelector('#sidechat .chat-context').classList.contains('sent')"),
                       "workflowRows": p.js("document.querySelectorAll('.split-left .act').length")}
    first = p.js(on)
    # the workflow carries on meanwhile
    p.js(f"api('/api/activity', {{ tag: '{tag}', kind: 'reply', text: 'The upload went through.' }}); 1")
    wait(p, "document.querySelectorAll('.split-left .act.reply').length === 2")
    res["workflowGoesOn"] = p.js("[...document.querySelectorAll('.split-left .act.reply')].map(r => r.innerText.replace(/\\s+/g, ' ').trim().slice(0, 40))")
    # a code block's own button: another side chat, in the panel
    p.js("document.querySelector('.split-left .act.reply .code-ask').click(); 1")
    wait(p, f"{on} !== {json.dumps(first)} && !!document.querySelector('#sidechat .chat-context')")
    res["codeChat"] = {"summary": p.js("document.querySelector('#sidechat .chat-summary').textContent"),
                       "selected": p.js("document.querySelector('#sidechat .chat-selected').textContent"),
                       "kind": p.js("document.querySelector('#sidechat .chat-context summary strong').textContent")}
    # another page: the panel stays, and says what it sees
    p.js("location.hash = '#tasks'; 1")
    time.sleep(0.8)
    res["otherPage"] = {"open": p.js("!document.querySelector('#sidechat').hidden"), "sees": p.js("document.querySelector('.sdc-sees').textContent")}
    # New chat: a main chat of the project's own
    p.js("document.querySelector('.sdc-new').click(); 1")
    wait(p, "!!document.querySelector('#sidechat .chat-head h3') && !document.querySelector('#sidechat .chat-context')")
    res["newChat"] = {"head": p.js("document.querySelector('#sidechat .chat-head').innerText.replace(/\\s+/g, ' ').trim()")}
    # a reload keeps the panel open
    p.js("location.reload(); 1")
    time.sleep(2)
    wait(p, "!!document.querySelector('#sidechat .chat-head h3')")
    res["afterReload"] = {"open": p.js("!document.querySelector('#sidechat').hidden")}
    # History: the project's chats that have something in them; picking one shows it
    p.js("document.querySelector('.sdc-hist-btn').click(); 1")
    wait(p, "document.querySelectorAll('.sdc-hist-row').length >= 1")
    res["history"] = p.js("[...document.querySelectorAll('.sdc-hist-row .sdc-hist-title')].map(n => n.textContent)")
    p.js(f"[...document.querySelectorAll('.sdc-hist-pick')].find(b => b.title.startsWith('Side chat')).click(); 1")
    wait(p, "!!document.querySelector('#sidechat .chat-msg.claude')")
    res["picked"] = p.js("[...document.querySelectorAll('#sidechat .chat-msg')].map(m => m.innerText.replace(/\\s+/g, ' ').trim())")
    # an old #chats/<id> link opens the panel on that chat
    p.js(f"document.querySelector('.sdc-new').click(); 1")
    wait(p, f"{on} !== {json.dumps(first)}")
    p.js(f"location.hash = '#chats/{first}'; 1")
    wait(p, f"location.hash === '#home' && {on} === {json.dumps(first)}")
    res["oldLink"] = p.js("location.hash")
    # × in History closes a chat
    p.js("document.querySelector('.sdc-hist-btn').click(); 1")
    wait(p, "document.querySelectorAll('.sdc-hist-row').length >= 1")
    before = p.js("document.querySelectorAll('.sdc-hist-row').length")
    p.js(f"[...document.querySelectorAll('.sdc-hist-row')].find(r => r.querySelector('.sdc-hist-pick.on')).querySelector('.sdc-hist-x').click(); 1")
    time.sleep(1)
    res["closed"] = {"before": before, "after": p.js("document.querySelectorAll('.sdc-hist-row').length"), "onShow": p.js(on) != first}
    p.js("location.hash = '#home'; 1")
    return res


def check_jira(p):
    """The Jira board, drawn from a sample board in the page with the page's api() stood in for by a small
    Jira (nothing is fetched from Jira, nothing started), and real mouse input: its columns, a ticket's
    panel (Start, which makes the feature and opens its page, and the folder the work is done in), Esc, the column menu (move, hide,
    show), a card dragged to another status (a move in Jira, shown where it was dropped until Jira has
    made it) and within one status (only a place), and the nav item shown in the production mode only."""
    res = {}
    p.call("Emulation.setDeviceMetricsOverride", width=1400, height=900, deviceScaleFactor=1, mobile=False)
    was = p.js("({ modes: installedModes, mode: currentMode })")
    p.js("setInstalledModes(['engineering', 'production']); applyMode('engineering'); 1")
    res["navInEngineering"] = p.js("!document.querySelector('.pnav a[data-page=jira]').classList.contains('hidden')")
    p.js("location.hash = '#jira'; 1")
    # the page's own (empty) board first, so the sample isn't drawn over by it
    wait(p, "currentMode === 'production' && !!document.querySelector('#page-jira.on .tasks-page')")
    res["mode"] = p.js("currentMode")
    res["navInProduction"] = p.js("!document.querySelector('.pnav a[data-page=jira]').classList.contains('hidden')")
    p.js("""(() => {
      const t = (key, status, cat, type) => ({ key, id: key, summary: 'Sample ' + key, title: 'Sample ' + key, type, status, statusCategory: cat,
                                              priority: 'P3', parent: { key: 'S-9', summary: 'The epic' }, url: 'https://example.atlassian.net/browse/' + key });
      const issues = [t('S-1', 'Closed', 'done', 'Task'), t('S-2', 'Open', 'todo', 'Bug'), t('S-3', 'In Review', 'inprogress', 'Story'),
                      t('S-4', 'Open', 'todo', 'Story'), t('S-5', 'Closed', 'done', 'Task')];
      const cols = [['open', 'Open', 'todo'], ['in review', 'In Review', 'inprogress'], ['in progress', 'In Progress', 'inprogress'], ['closed', 'Closed', 'done']];
      const st = { order: cols.map(c => c[0]), hidden: [], where: Object.fromEntries(issues.map(i => [i.key, i.status.toLowerCase()])),
                   seq: issues.map(i => i.key), busy: [], moves: [], starts: [], layouts: [], reorders: [] };
      const name = id => cols.find(c => c[0] === id)[1];
      const view = () => ({ fetchedAt: Date.now() / 1000 - 60, site: 'example.atlassian.net', jql: 'assignee = currentUser()',
        usage: { seconds: 0.8 }, connected: true, details: {}, busy: st.busy, since: {}, started: { 'S-4': 'S-4 - Sample S-4' }, project: '', workdir: '', cached: [],
        issues, workflows: {},
        columns: st.order.filter(id => !st.hidden.includes(id)).map(id => ({ id, name: name(id), cat: cols.find(c => c[0] === id)[2],
          tasks: st.seq.filter(k => st.where[k] === id).map(k => issues.find(i => i.key === k)) })),
        hidden: st.hidden.map(id => ({ id, name: name(id), count: st.seq.filter(k => st.where[k] === id).length })) });
      window.__jira = st;
      window.__apiWas = api;
      window.__jiraFinish = () => {  // Jira has made the move the page asked for
        const key = st.busy[0].slice(5), to = st.moves[st.moves.length - 1][1];
        st.where[key] = to.toLowerCase(); st.busy = [];
        document.dispatchEvent(new CustomEvent('tt-event', { detail: { type: 'jira', job: 'move:' + key, busy: false, ok: true, key, message: key + ' is ' + to + ' in Jira.' } }));
      };
      api = async (path, body) => {
        if (path === '/api/jira') return view();
        if (path === '/api/jira/layout') {
          st.layouts.push(body);
          const shown = st.order.filter(id => !st.hidden.includes(id)), i = shown.indexOf(body.status);
          if (body.op === 'move') { const j = st.order.indexOf(shown[i + body.dir]); const k = st.order.indexOf(body.status); [st.order[k], st.order[j]] = [st.order[j], st.order[k]]; }
          if (body.op === 'hide') st.hidden.push(body.status);
          if (body.op === 'show') st.hidden = st.hidden.filter(id => id !== body.status);
          return view();
        }
        if (path === '/api/jira/reorder') {
          st.reorders.push(body);
          const same = st.where[body.key] === body.to;
          st.seq = st.seq.filter(k => k !== body.key);
          const at = body.before ? st.seq.indexOf(body.before) : -1;
          st.seq.splice(at < 0 ? st.seq.length : at, 0, body.key);
          if (!same) st.pendingKey = body.key;
          return view();
        }
        if (path === '/api/jira/move') { st.busy = ['move:' + body.key]; st.moves.push([body.key, body.to]); return view(); }
        if (path === '/api/jira/start') { st.starts.push(body); return { ok: true, feature: body.feature, link: '#feature/' + body.feature }; }
        if (path.startsWith('/api/jira/issue?')) return { key: path.split('=')[1], cached: false };
        return window.__apiWas(path, body);
      };
      jiraNow = view();
      jiraDetail.set('S-2', { key: 'S-2', description: '### Steps\\n\\n1. Open it', labels: ['ui'], transitions: [{ id: '1', name: 'Go', to: 'In Progress' }], fetchedAt: Date.now() / 1000 });
      drawJira(); })(); 1""")
    centre = lambda sel: p.js(f"(() => {{ const n = document.querySelector({json.dumps(sel)}); if (!n) return null; const r = n.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }})()")
    settle = lambda: (time.sleep(0.6), wait(p, "!document.querySelector('.tghost')"))
    names = "[...document.querySelectorAll('#jira-board .tcol h3')].map(h => h.firstChild.textContent.trim())"
    cards = "[...document.querySelectorAll('#jira-board .tcol')].map(c => c.dataset.col + ':' + [...c.querySelectorAll('.tcard')].map(x => x.dataset.id).join(','))"
    res["columns"] = p.js(names)
    res["cards"] = p.js(cards)
    res["startedCard"] = p.js("(document.querySelector('.tcard[data-id=S-4] .jstarted') || {}).textContent || ''")
    # a card opens on a click
    a = centre(".tcard[data-id=S-2]")
    click(p, a[0], a[1])
    wait(p, "!!document.querySelector('.tpanel')")
    res["panel"] = p.js("""({ title: (document.querySelector('.tpanel h3') || {}).textContent,
                             desc: (document.querySelector('.tpanel .jdesc h3') || {}).textContent,
                             link: (document.querySelector('.jticket-head a') || {}).href,
                             name: (document.querySelector('#jira-feature') || {}).value,
                             moveTo: [...document.querySelectorAll('.jmove-to')].map(b => b.textContent),
                             start: (document.querySelector('#jira-start') || {}).disabled,
                             workdirPicker: !!document.querySelector('#jira-workdir') })""")
    # Start, with the project and the folder the work is done in set: the feature is made and its page opens
    p.js("""(() => { jiraNow.project = '/work/project'; jiraNow.workdir = '/work/other'; showTicket('S-2'); })(); 1""")
    p.js("document.querySelector('#jira-start').click(); 1")
    wait(p, "__jira.starts.length > 0")
    res["start"] = p.js("__jira.starts[0]")
    wait(p, "location.hash.startsWith('#feature/')")
    res["opened"] = p.js("decodeURIComponent(location.hash)")
    p.js("location.hash = '#jira'; 1")
    wait(p, "!document.querySelector('.tpanel')")
    # Esc closes the panel
    a = centre(".tcard[data-id=S-2]")
    click(p, a[0], a[1])
    wait(p, "!!document.querySelector('.tpanel')")
    p.js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); 1")
    res["closedByEsc"] = p.js("!document.querySelector('.tpanel') && !document.querySelector('.tshade')")
    a = centre(".tcard[data-id=S-3]")
    click(p, a[0], a[1])
    wait(p, "!!document.querySelector('.tpanel')")
    res["notLoaded"] = p.js("""({ load: (document.querySelector('#jira-load') || {}).textContent, start: !!document.querySelector('#jira-start') })""")
    p.js("closeTicket(); 1")

    # the column menu: only moving and hiding (the statuses are Jira's)
    p.js("document.querySelector('.tcol[data-col=\"in review\"] .tcol-menu').click(); 1")
    res["menu"] = p.js("[...document.querySelectorAll('.tmenu button')].map(b => b.textContent + (b.disabled ? ' (off)' : ''))")
    p.js("[...document.querySelectorAll('.tmenu button')].find(b => b.textContent === 'Move right').click(); 1")
    wait(p, "__jira.layouts.length === 1")
    time.sleep(0.3)
    res["movedRight"] = p.js(names)
    p.js("document.querySelector('.tcol[data-col=\"closed\"] .tcol-menu').click(); [...document.querySelectorAll('.tmenu button')].find(b => b.textContent === 'Hide').click(); 1")
    wait(p, "__jira.layouts.length === 2")
    time.sleep(0.3)
    res["hidden"] = {"columns": p.js(names), "shown": p.js("[...document.querySelectorAll('.thidden')].map(b => b.textContent)")}
    p.js("document.querySelector('.thidden').click(); 1")
    wait(p, "__jira.layouts.length === 3")
    time.sleep(0.3)
    res["shownAgain"] = p.js(names)
    res["layoutCalls"] = p.js("__jira.layouts")

    # a card dragged to another status: a move in Jira, shown where it was dropped until it is made
    a, b = centre(".tcard[data-id=S-2]"), centre(".tcol[data-col='in progress'] .tcards")
    drag(p, a[0], a[1], b[0], b[1])
    settle()
    wait(p, "__jira.moves.length > 0")
    res["dropped"] = {"moves": p.js("__jira.moves"), "cards": p.js(cards),
                      "moving": p.js("document.querySelector('.tcard[data-id=S-2]').classList.contains('tmoving')"),
                      "noted": p.js("(document.querySelector('.jprogress') || {}).textContent || ''")}
    p.js("__jiraFinish(); 1")
    wait(p, "!document.querySelector('.tcard.tmoving')")
    res["made"] = {"cards": p.js(cards), "said": p.js("(document.querySelector('.jira-notes .home-note') || {}).textContent || ''")}

    # a card dragged within its status: only its place, and no move in Jira
    a, b = centre(".tcard[data-id=S-5]"), centre(".tcard[data-id=S-1]")
    drag(p, a[0], a[1], b[0], b[1] - 12)  # onto the top half of the first card: before it
    settle()
    time.sleep(0.3)
    res["reordered"] = {"cards": p.js(cards), "reorders": p.js("__jira.reorders.length"), "moves": p.js("__jira.moves.length")}

    # a refresh running: what it is doing, and for how long
    p.js("jiraNow.busy = ['board']; jiraNow.since = { board: Date.now() / 1000 - 5 }; drawJira(); 1")
    res["progress"] = p.js("(document.querySelector('#jira-progress') || {}).textContent || ''")
    res["refreshDisabled"] = p.js("document.querySelector('#jira-refresh').disabled")
    # a page whose script didn't load says so, rather than staying blank
    p.js("window.renderJiraWas = renderJira; renderJira = undefined; route(); 1")
    res["staleServer"] = p.js("document.querySelector('#page-jira').textContent.slice(0, 40)")
    p.js("renderJira = window.renderJiraWas; api = window.__apiWas; 1")
    p.js(f"setInstalledModes({json.dumps(was['modes'])}); applyMode({json.dumps(was['mode'])}); jiraNow = null; jiraDetail.clear(); location.hash = '#home'; 1")
    return res


def mouse(p, kind, x, y, button="left", **extra):
    held = {"left": 1, "right": 2, "middle": 4}[button]
    p.call("Input.dispatchMouseEvent", type=kind, x=x, y=y, button=button, buttons=held if kind != "mouseReleased" else 0,
           clickCount=1, **extra)


def drag(p, x0, y0, x1, y1, button="left"):
    mouse(p, "mousePressed", x0, y0, button)
    for i in range(1, 6):
        mouse(p, "mouseMoved", x0 + (x1 - x0) * i / 5, y0 + (y1 - y0) * i / 5, button)
    mouse(p, "mouseReleased", x1, y1, button)


def check_stories(p):
    """The User Stories board, with real mouse input: the boards list, a board's
    notes and group panel, panning, zooming, a group in focus (with and without
    reduced motion), a card opened and its edit form, and a note dragged and
    dragged back. Changes nothing in the stories document. The view is drawn the
    way whiteboard.js's "drawing" says: a pan leaves the content as it was drawn
    (contentSame), and once a zoom or an ease settles the camera is back at
    scale(1) with the content drawn at the zoom shown (crisp, settledAfterEase)."""
    res = {}
    p.call("Emulation.setDeviceMetricsOverride", width=1400, height=900, deviceScaleFactor=1, mobile=False)
    p.js("location.hash = '#designs'; 1")
    wait(p, "document.querySelectorAll('#page-designs .board-card, #page-designs .empty-state').length > 0")
    res["list"] = p.js("[...document.querySelectorAll('#page-designs .board-card')].map(c => c.innerText.replace(/\\s+/g, ' ').trim())")
    res["newPanel"] = check_new_panel(p, "designs", "#new-board", "#new-board-form")
    if not res["list"]:
        return {**res, "board": "no board to open"}
    p.js("document.querySelector('#page-designs .board-card').click(); 1")
    wait(p, "document.querySelectorAll('#board .scard').length > 0")
    time.sleep(0.5)
    res["board"] = p.js("""({ cards: document.querySelectorAll('#board .scard').length,
                             proposed: document.querySelectorAll('#board .scard.proposed').length,
                             colours: [...new Set([...document.querySelectorAll('#board .scard')].map(c => (c.className.match(/\\bg(\\d|u)\\b/) || [''])[0]))],
                             groups: [...document.querySelectorAll('#group-panel .grow')].map(g => g.innerText.replace(/\\s+/g, ' ').trim()),
                             panelPinned: getComputedStyle(document.querySelector('#group-panel')).position,
                             zoom: document.querySelector('.zoom-pct').textContent,
                             noteBg: getComputedStyle(document.querySelector('#board .scard')).backgroundColor })""")
    box = p.js("(() => { const r = document.querySelector('#board').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
    bx, by = box[0] + 30, box[1] + box[3] - 60  # the board's bottom-left, clear of notes and the panel
    t0 = p.js("document.querySelector('#board-world').style.transform")
    c0 = p.js("document.querySelector('#board .wbcontent').style.transform")
    drag(p, bx + 40, by - 20, bx + 140, by - 70)  # the left button on the background moves nothing
    res["leftDrag"] = {"still": p.js("document.querySelector('#board-world').style.transform") == t0}
    drag(p, bx + 40, by - 20, bx + 140, by - 70, "middle")
    res["pan"] = {"before": t0, "after": p.js("document.querySelector('#board-world').style.transform"),
                  "contentSame": p.js("document.querySelector('#board .wbcontent').style.transform") == c0}
    # the middle button over a note moves the view, not the note
    n = p.js("(() => { const n = document.querySelector('#board .scard'); const r = n.getBoundingClientRect(); return [r.left + 40, r.top + 30, n.style.left, n.style.top]; })()")
    t1 = p.js("document.querySelector('#board-world').style.transform")
    drag(p, n[0], n[1], n[0] - 60, n[1] - 40, "middle")
    res["panOverNote"] = {"viewMoved": p.js("document.querySelector('#board-world').style.transform") != t1,
                          "noteStill": p.js("[document.querySelector('#board .scard').style.left, document.querySelector('#board .scard').style.top]") == n[2:4]}
    res["contextMenu"] = p.js("(() => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.querySelector('#board .scard').dispatchEvent(e); return e.defaultPrevented ? 'board' : 'browser'; })()")
    p.call("Input.dispatchMouseEvent", type="mouseWheel", x=box[0] + box[2] / 2, y=box[1] + box[3] / 2, deltaX=0, deltaY=-240)
    t = time.time()
    settled = wait(p, "!document.querySelector('#board-world').classList.contains('moving')", tries=20)
    res["wheel"] = {"zoom": p.js("document.querySelector('.zoom-pct').textContent"),
                    "transform": p.js("document.querySelector('#board-world').style.transform"),
                    "settled": settled, "settledMs": round((time.time() - t) * 1000),
                    "crisp": p.js("""(() => { const w = document.querySelector('#board-world'), c = document.querySelector('#board .wbcontent');
                                       const z = parseFloat(c.style.transform.slice(6)) * 100;
                                       return w.style.transform.endsWith('scale(1)') && Math.round(z) + '%' === document.querySelector('.zoom-pct').textContent; })()"""),
                    "layer": p.js("getComputedStyle(document.querySelector('#board-world')).willChange")}
    # a group in focus: once as this machine has it (reduced motion: a jump), once with motion
    for media in ("reduce", "no-preference"):
        p.call("Emulation.setEmulatedMedia", features=[{"name": "prefers-reduced-motion", "value": media}])
        before = p.js("document.querySelector('#board-world').style.transform")
        p.js("(() => { const g = document.querySelector('#group-panel .grow:not(.on) .gname'); if (g) g.click(); return 1; })()")
        res["focus-" + media] = p.js(f"""({{ group: (document.querySelector('#group-panel .grow.on') || {{}}).dataset ? document.querySelector('#group-panel .grow.on').dataset.group : '',
                                            hl: document.querySelectorAll('#board .scard.hl').length,
                                            dimmed: document.querySelectorAll('#board .scard.dim').length,
                                            frame: !document.querySelector('.gframe').hidden,
                                            easing: document.querySelector('#board-world').classList.contains('easing'),
                                            moved: document.querySelector('#board-world').style.transform !== {json.dumps(before)} }})""")
        if media == "no-preference":  # the ease over, the camera back at scale(1) and the content sharp
            time.sleep(0.6)
            res["focus-" + media]["settledAfterEase"] = p.js("""(w => !w.classList.contains('easing') && w.style.transform.endsWith('scale(1)'))(document.querySelector('#board-world'))""")
        p.js("document.querySelector('#group-panel .grow.on .gname') && document.querySelector('#group-panel .grow.on .gname').click(); 1")
    res["unfocus"] = p.js("document.querySelectorAll('#board .scard.hl, #board .scard.dim').length")
    p.js("document.querySelector('#board-fit').click(); 1")
    time.sleep(0.5)
    # a note dragged, then dragged back (its place is Tatty's own, not the document's)
    c = p.js("(() => { const n = document.querySelector('#board .scard'); const r = n.getBoundingClientRect(); return [n.dataset.id, r.left + 30, r.top + 20, n.style.left, n.style.top]; })()")
    drag(p, c[1], c[2], c[1] + 80, c[2] + 50)
    moved = p.js(f"(() => {{ const n = document.querySelector('#board .scard[data-id={json.dumps(c[0])}]'); return [n.style.left, n.style.top]; }})()")
    drag(p, c[1] + 80, c[2] + 50, c[1], c[2])
    res["drag"] = {"id": c[0], "from": c[3:5], "moved": moved, "overlay": p.js("!document.querySelector('#card-overlay').hidden")}
    # a click (no movement) opens the note
    mouse(p, "mousePressed", c[1], c[2])
    mouse(p, "mouseReleased", c[1], c[2])
    wait(p, "!document.querySelector('#card-overlay').hidden")
    res["open"] = p.js("""({ hash: decodeURIComponent(location.hash), title: (document.querySelector('.ocard .otitle') || {}).textContent || '',
                            criteria: document.querySelectorAll('.ocard .ocrit li').length,
                            proposedButtons: !!document.querySelector('#card-accept') })""")
    p.js("document.querySelector('#card-edit').click(); 1")
    res["edit"] = p.js("""({ title: (document.querySelector('#edit-title') || {}).value || '', group: (document.querySelector('#edit-group') || {}).value || '',
                            criteria: document.querySelectorAll('#edit-criteria input').length,
                            groupsOffered: [...document.querySelectorAll('#edit-group option')].map(o => o.value) })""")
    p.js("[...document.querySelectorAll('.oedit button')].find(b => b.textContent === 'Cancel').click(); 1")
    p.js("document.querySelector('.oclose').click(); 1")
    res["closed"] = {"overlay": p.js("document.querySelector('#card-overlay').hidden"), "hash": p.js("decodeURIComponent(location.hash)")}
    return res


def check_export(p):
    """Export to Tasks, clicked through: the panel on the first User Stories board
    (its accepted stories ticked, the boards offered), two of them exported, the
    task IDs on their notes, the backlog they land in, one task's panel, and the
    panel again without them. Writes task files: a throwaway root only."""
    res = {}
    p.js("location.hash = '#designs'; 1")
    wait(p, "document.querySelectorAll('#page-designs .board-card').length > 0")
    p.js("document.querySelector('#page-designs .board-card').click(); 1")
    if not wait(p, "!!document.querySelector('#export-tasks')"):
        return {"export": "no Export to Tasks button"}
    design = p.js("location.hash")
    p.js("document.querySelector('#export-tasks').click(); 1")
    wait(p, "!!document.querySelector('#export-go')")
    panel = """({ rows: [...document.querySelectorAll('#export-list .xrow')].map(r => r.innerText.replace(/\\s+/g, ' ').trim()),
                 groups: [...document.querySelectorAll('#export-list legend')].map(l => l.textContent),
                 ticked: document.querySelectorAll('#export-list input:checked').length,
                 boards: [...document.querySelectorAll('#export-board option')].map(o => o.textContent),
                 button: (document.querySelector('#export-go') || {}).textContent || '' })"""
    res["panel"] = p.js(panel)
    p.js("[...document.querySelectorAll('#export-list input')].slice(2).forEach(c => c.click()); 1")
    res["picked"] = p.js("document.querySelector('#export-go').textContent")
    p.js("document.querySelector('#export-go').click(); 1")
    wait(p, "!!document.querySelector('#export-open')")
    res["done"] = p.js("(document.querySelector('.xcard p') || {}).textContent || ''")
    wait(p, "document.querySelectorAll('#board .stask').length >= 2")
    res["chips"] = p.js("[...document.querySelectorAll('#board .stask')].map(c => c.closest('.scard').dataset.id + ':' + c.textContent)")
    p.js("document.querySelector('#export-open').click(); 1")
    wait(p, "document.querySelectorAll('#page-taskboard .trow').length > 0")
    res["backlog"] = {"hash": p.js("decodeURIComponent(location.hash)"), "mode": p.js("currentMode"),
                      "rows": p.js("[...document.querySelectorAll('#page-taskboard .trow')].map(r => r.dataset.id + ' ' + r.getAttribute('aria-label'))")}
    p.js("location.hash += '/task/' + document.querySelector('#page-taskboard .trow').dataset.id; 1")
    wait(p, "!!document.querySelector('.tpanel .tsection')")
    res["task"] = p.js("""({ sections: [...document.querySelectorAll('.tpanel .tsection h4')].map(h => h.textContent),
                            facts: [...document.querySelectorAll('.tpanel .jfacts dt')].map(d => d.textContent),
                            labels: (document.querySelector('#task-labels') || {}).value || '' })""")
    p.js(f"location.hash = {json.dumps(design)}; 1")
    wait(p, "!!document.querySelector('#export-tasks')")
    p.js("document.querySelector('#export-tasks').click(); 1")
    wait(p, "!!document.querySelector('#export-go') || !!document.querySelector('.xcard p')")
    time.sleep(0.3)
    res["again"] = p.js(panel)
    p.js("document.querySelector('.xcard .oclose').click(); 1")
    return res


def click(p, x, y):
    mouse(p, "mousePressed", x, y)
    mouse(p, "mouseReleased", x, y)


def key(p, name, code):
    for kind in ("keyDown", "keyUp"):
        p.call("Input.dispatchKeyEvent", type=kind, key=name, code=name, windowsVirtualKeyCode=code)


DIAGRAM_VIEW = {
    "units": [{"id": "WU1", "label": "WU1"}, {"id": "WU2", "label": "WU2"}],
    "groups": [{"id": "a:Game", "label": "Game", "parent": "", "level": 0},
               {"id": "n:Game/G.Core", "label": "G.Core", "parent": "a:Game", "level": 1},
               {"id": "n:Game/G.Lib", "label": "G.Lib", "parent": "a:Game", "level": 1}],
    "nodes": [
        {"id": "G.Core.Engine", "label": "Engine", "kind": "class", "stereo": "MonoBehaviour", "group": "n:Game/G.Core", "state": "changed",
         "units": ["WU1"], "file": "Assets/Engine.cs", "line": 3, "summary": "Runs the game loop.",
         "members": [{"sig": "public void Tick()", "vis": "public", "kind": "method", "state": "added"}, {"sig": "private int _n", "vis": "private", "kind": "field"}]},
        {"id": "G.Core.Added", "label": "Added", "kind": "class", "stereo": "class", "group": "n:Game/G.Core", "state": "added",
         "units": ["WU2"], "file": "Assets/Added.cs", "line": 1, "members": [{"sig": "public int A", "vis": "public", "kind": "field", "state": "added"}]},
        {"id": "G.Lib.Pool", "label": "Pool", "kind": "class", "stereo": "static", "group": "n:Game/G.Lib", "state": "unchanged",
         "units": [], "file": "Assets/Pool.cs", "line": 1, "members": []}],
    "edges": [
        {"id": "a", "from": "G.Core.Added", "to": "G.Core.Engine", "kind": "inherits", "state": "added", "units": ["WU2"]},
        {"id": "b", "from": "G.Core.Engine", "to": "G.Lib.Pool", "kind": "uses", "state": "added", "units": ["WU1"]},
        {"id": "c", "from": "G.Core.Engine", "to": "G.Lib.Pool", "kind": "dataflow", "state": "added", "units": ["WU1"], "label": "spare objects"}],
    "gedges": [],
}


def check_diagram(p):
    """A generated diagram (diagram.js on the whiteboard, read-only) drawn from a sample review graph in the
    page itself, with real mouse input: the class boxes and their states, group frames, the links (a data flow
    with its words), a work unit turned off and on (its added class goes and comes back where it was), the hover
    card with its summary, a box dragged (its frame stretches, only its own links move), zoomed out until the
    groups go solid and back in, and a double-click that adds nothing. Its one write is the dragged box's
    place, kept on a diagram board of the project (POST /api/whiteboard kind diagram, ref project)."""
    res = {}
    try:
        p.call("Emulation.setDeviceMetricsOverride", width=1400, height=900, deviceScaleFactor=1, mobile=False)
        p.js("location.hash = '#mode'; 1")
        time.sleep(0.3)
        p.js("(() => { const box = document.createElement('div'); box.id = 'dgwalk'; box.className = 'dgwalk';"
             " box.style.cssText = ''; Object.assign(box.style, { position: 'fixed', left: '0', top: '0', width: '1400px', height: '900px', zIndex: 40, display: 'flex', background: 'var(--bg)' });"
             f" const d = makeDiagram({{ view: {json.dumps(DIAGRAM_VIEW)}, board: {{ data: {{}}, ref: 'project' }}, scope: 'feature', id: 'dgw' }});"
             " Object.assign(d.element.style, { flex: '1' }); box.append(d.element); document.body.append(box); window.__dg = d; return 1; })()")
        wait(p, "document.querySelectorAll('#dgw .dgcard').length >= 3")
        time.sleep(0.5)
        res["boxes"] = p.js("[...document.querySelectorAll('#dgw .dgcard')].map(n => n.querySelector('.dgname').textContent + ':' + [...n.classList].find(c => c.startsWith('dg-')))")
        res["frames"] = p.js("[...document.querySelectorAll('#dgw .dgframe-label')].map(n => n.textContent)")
        res["lines"] = p.js("document.querySelectorAll('#dgw .wbline.host').length")
        res["inherits"] = p.js("!!document.querySelector('#dgw .wbline.host.k-inherits .wbstroke[marker-end]')")
        res["flowWords"] = p.js("[...document.querySelectorAll('#dgw .wblabel.host.k-dataflow')].map(t => t.textContent)")
        res["noTools"] = p.js("!document.querySelector('#dgw .wbtools')")
        at = "(id => { const n = document.querySelector(`#dgw [data-wb=\"${id}\"]`); if (!n) return null; const r = n.getBoundingClientRect(); return [r.left + r.width / 2, r.top + 20]; })"
        # the unchanged type a change links to is in a closed, greyed group: a click opens it
        res["quietTile"] = p.js("!!document.querySelector('#dgw [data-wb=\"g:n:Game/G.Lib\"].dg-quiet')")
        x, y = p.js(at + "('g:n:Game/G.Lib')")
        click(p, x, y)
        res["opened"] = wait(p, "!!document.querySelector('#dgw [data-wb=\"c:G.Lib.Pool\"].dg-unchanged')")
        p.js("document.querySelector('#dgw-fit').click(); 1")
        time.sleep(0.6)
        before = p.js(at + "('c:G.Core.Added')")
        p.js("[...document.querySelectorAll('#dgwalk .dgunit')].find(b => b.textContent === 'WU2').click(); 1")
        time.sleep(0.3)
        res["unitOff"] = p.js("!document.querySelector('#dgw [data-wb=\"c:G.Core.Added\"]') && document.querySelectorAll('#dgw .wbline.host.k-inherits').length === 0")
        p.js("[...document.querySelectorAll('#dgwalk .dgunit')].find(b => b.textContent === 'WU2').click(); 1")
        time.sleep(0.3)
        res["unitBackInPlace"] = p.js(at + "('c:G.Core.Added')") == before
        p.js("[...document.querySelectorAll('#dgwalk .dgunit')].find(b => b.textContent === 'WU1').click(); 1")
        time.sleep(0.3)
        res["changedLooksUnchangedWithItsUnitOff"] = p.js("document.querySelector('#dgw [data-wb=\"c:G.Core.Engine\"]').classList.contains('dg-unchanged')")
        p.js("[...document.querySelectorAll('#dgwalk .dgunit')].find(b => b.textContent === 'WU1').click(); 1")
        time.sleep(0.3)
        # the hover card
        x, y = p.js(at + "('c:G.Core.Engine')")
        p.call("Input.dispatchMouseEvent", type="mouseMoved", x=x - 40, y=y - 40, button="none", buttons=0)
        p.call("Input.dispatchMouseEvent", type="mouseMoved", x=x, y=y, button="none", buttons=0)
        res["hover"] = wait(p, "!!document.querySelector('.dgpeek') && document.querySelector('.dgpeek').innerText.includes('Runs the game loop.')")
        res["hoverLinksStandOut"] = p.js("document.querySelectorAll('#dgw .wbline.host.dg-near').length >= 1")
        p.call("Input.dispatchMouseEvent", type="mouseMoved", x=5, y=890, button="none", buttons=0)
        wait(p, "!document.querySelector('.dgpeek')")
        # a drag: the frame stretches, the line to it moves, the other line is the same node untouched
        lib_frame = "(() => { const f = [...document.querySelectorAll('#dgw .dgframe')].find(n => n.querySelector('.dgframe-label').textContent.includes('G.Lib')); return f ? f.style.top : ''; })()"
        frame0 = p.js(lib_frame)
        p.js("window.__ln = [...document.querySelectorAll('#dgw .wbline.host')]; window.__d0 = __ln.map(g => g.querySelector('.wbstroke').getAttribute('d')); 1")
        x, y = p.js(at + "('c:G.Lib.Pool')")
        # mid-drag: the line that doesn't touch the box is the same node, its path as it was
        mouse(p, "mousePressed", x, y)
        for i in range(1, 6):
            mouse(p, "mouseMoved", x + 2 * i, y + 32 * i)
        time.sleep(0.2)
        res["otherLinesUntouched"] = p.js("(() => { const g = __ln.find(g => g.classList.contains('k-inherits')); const i = __ln.indexOf(g);"
                                          " return !!g && g.isConnected && g.querySelector('.wbstroke').getAttribute('d') === __d0[i]; })()")
        res["ownLinesFollow"] = p.js("(() => { const g = __ln.find(g => g.classList.contains('k-uses')); const i = __ln.indexOf(g);"
                                     " return !!g && g.isConnected && g.querySelector('.wbstroke').getAttribute('d') !== __d0[i]; })()")
        mouse(p, "mouseReleased", x + 10, y + 160)
        time.sleep(0.4)
        res["dragged"] = p.js("JSON.stringify(__dg.board.cardAt('c:G.Lib.Pool'))")
        res["frameFollows"] = frame0 != p.js(lib_frame)  # (its one box moved: the frame round it went too)
        server = p.js("(async () => JSON.stringify((await api('/api/whiteboard?kind=diagram&ref=project')).cards['c:G.Lib.Pool'] || null))()")
        res["dragKept"] = server not in (None, "null")
        # zoom out: the groups go solid; in again: the classes are back
        for _ in range(12):
            p.js("(() => { const b = document.querySelector('#dgw'); const r = b.getBoundingClientRect(); b.dispatchEvent(new WheelEvent('wheel', { deltaY: 400, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true })); return 1; })()")
            time.sleep(0.05)
        time.sleep(0.6)
        res["zoomedOut"] = p.js("document.querySelector('#dgw .zoom-pct').textContent")
        res["solid"] = p.js("document.querySelectorAll('#dgw .dgsolid').length > 0 && document.querySelectorAll('#dgw .dgcard').length === 0")
        for _ in range(14):
            p.js("(() => { const b = document.querySelector('#dgw'); const r = b.getBoundingClientRect(); b.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true })); return 1; })()")
            time.sleep(0.05)
        time.sleep(0.6)
        res["zoomedIn"] = p.js("document.querySelectorAll('#dgw .dgcard').length === 3 && document.querySelectorAll('#dgw .dgsolid').length === 0")
        # read-only: a double-click on the background writes nothing
        p.js("document.querySelector('#dgw-fit').click(); 1")
        time.sleep(0.6)
        r = p.js("(() => { const r = document.querySelector('#dgw').getBoundingClientRect(); return [r.left + 20, r.bottom - 120]; })()")
        p.call("Input.dispatchMouseEvent", type="mousePressed", x=r[0], y=r[1], button="left", buttons=1, clickCount=2)
        p.call("Input.dispatchMouseEvent", type="mouseReleased", x=r[0], y=r[1], button="left", buttons=0, clickCount=2)
        time.sleep(0.3)
        res["dblclickAddsNothing"] = p.js("!document.querySelector('#dgw .wbtext')")
        res["errors"] = p.js("window.__errs || []")
        p.js("(async () => { await api('/api/whiteboard', { kind: 'diagram', ref: 'project', cards: { 'c:G.Lib.Pool': null } }); document.querySelector('#dgwalk').remove(); return 1; })()")
    except Exception as e:  # report how far it got
        res["error"] = str(e)[:400]
    return res


def check_whiteboard(p):
    """The whiteboard, with real mouse and keys: a new blank board, a text field
    written by the Text tool, a second by double-click, a comment pinned to the
    first, a line between the two texts with a label, the first text dragged
    (its comment and the line follow), all of it again after a reload, then the
    second text deleted (its line with it). Then on the first User Stories
    board, a story added with the Story tool where it was clicked. Writes: a
    throwaway root and home only."""
    res = {}
    try:
        whiteboard_steps(p, res)
    except Exception as e:  # report how far it got
        res["error"] = str(e)[:400]
    return res


def whiteboard_steps(p, res):
    p.call("Emulation.setDeviceMetricsOverride", width=1400, height=900, deviceScaleFactor=1, mobile=False)
    p.js("location.hash = '#whiteboards'; 1")
    wait(p, "!!document.querySelector('#new-wb')")
    res["nav"] = p.js("currentMode + ':' + !document.querySelector('.pnav a[data-page=whiteboards]').classList.contains('hidden')")
    p.js("document.querySelector('#new-wb').click(); document.querySelector('#wb-name').value = 'Plan'; document.querySelector('#wb-create').click(); 1")
    if not wait(p, "!!document.querySelector('#wboard')"):
        return {**res, "board": "the new whiteboard didn't open: " + p.js("document.querySelector('#wb-msg') ? document.querySelector('#wb-msg').textContent : location.hash")}
    res["empty"] = p.js("!document.querySelector('#wboard .wbempty').hidden")
    box = p.js("(() => { const r = document.querySelector('#wboard').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
    ax, ay = box[0] + 300, box[1] + 160
    bx, by = box[0] + 700, box[1] + 360
    server = "(async () => JSON.stringify(await api('/api/whiteboard?kind=blank&ref=Plan')))()"
    # a text field: the Text tool, a click, words, and a click away
    p.js("document.querySelector('#wboard .wbtool[data-tool=text]').click(); 1")
    click(p, ax, ay)
    res.setdefault("focused", []).append(wait(p, "document.activeElement && document.activeElement.classList.contains('wbtext-edit')"))
    p.call("Input.insertText", text="Hello **board**")
    click(p, box[0] + 900, box[1] + 560)
    wait(p, "!!document.querySelector('#wboard .wbtext .md strong')")
    # a second, by double-click on the background
    mouse(p, "mousePressed", bx, by)
    mouse(p, "mouseReleased", bx, by)
    p.call("Input.dispatchMouseEvent", type="mousePressed", x=bx, y=by, button="left", buttons=1, clickCount=2)
    p.call("Input.dispatchMouseEvent", type="mouseReleased", x=bx, y=by, button="left", buttons=0, clickCount=2)
    res.setdefault("focused", []).append(wait(p, "document.activeElement && document.activeElement.classList.contains('wbtext-edit')"))
    p.call("Input.insertText", text="Second")
    click(p, box[0] + 900, box[1] + 560)
    wait(p, "document.querySelectorAll('#wboard .wbtext').length === 2 && !document.querySelector('.wbtext-edit')")
    res["texts"] = p.js("[...document.querySelectorAll('#wboard .wbtext')].map(n => n.innerText.trim())")
    # a comment on the first text
    p.js("document.querySelector('#wboard .wbtool[data-tool=comment]').click(); 1")
    click(p, ax + 20, ay + 4)
    res["focused"].append(wait(p, "document.activeElement === document.querySelector('#wboard .wbbubble textarea')"))
    p.call("Input.insertText", text="Check this")
    res["commentTyped"] = p.js("({ active: (document.activeElement || {}).tagName, value: (document.querySelector('#wboard .wbbubble textarea') || {}).value })")
    p.js("document.querySelector('#wboard .wbbubble .primary').click(); 1")
    wait(p, "!document.querySelector('#wboard .wbbubble')")
    # a line from the first text to the second, then a label
    p.js("document.querySelector('#wboard .wbtool[data-tool=line]').click(); 1")
    click(p, ax + 40, ay + 6)
    click(p, bx + 20, by + 6)
    wait(p, "document.querySelectorAll('#wboard .wbline').length === 1")
    res["line"] = p.js("""({ lines: document.querySelectorAll('#wboard .wbline').length, arrow: !!document.querySelector('#wboard .wbstroke[marker-end]'),
                            pop: !document.querySelector('#wboard .wbpop').hidden, tool: document.querySelector('#wboard').dataset.tool })""")
    # the line layer is only as big as its lines, and the line still takes a click at its middle
    res["lineLayer"] = p.js("""(() => { const s = document.querySelector('#wboard .wblines'), r = document.querySelector('#wboard .wbhit').getBoundingClientRect();
                                const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                                return { w: +s.getAttribute('width'), h: +s.getAttribute('height'), hit: !!(at && at.closest('[data-line]')) }; })()""")
    p.js("(() => { const i = document.querySelector('#wboard .wblabel-in'); i.value = 'leads to'; i.dispatchEvent(new Event('change')); return 1; })()")
    time.sleep(0.4)
    res["label"] = p.js("(document.querySelector('#wboard .wblabel') || {}).textContent || ''")
    saved = json.loads(p.js(server))
    res["saved"] = {"items": sorted((v["type"], v["text"]) for v in saved["items"].values()),
                    "pinned": any(v["pin"] in saved["items"] for v in saved["items"].values() if v["type"] == "comment"),
                    "lines": [(l["label"], l["arrow"]) for l in saved["lines"].values()]}
    # drag the first text: its comment and the line's end follow
    before = p.js("""({ d: document.querySelector('#wboard .wbstroke').getAttribute('d'), c: document.querySelector('#wboard .wbcomment').style.left })""")
    drag(p, ax + 60, ay + 6, ax + 60, ay + 126)
    time.sleep(0.4)
    after = p.js("""({ d: document.querySelector('#wboard .wbstroke').getAttribute('d'), c: document.querySelector('#wboard .wbcomment').style.top })""")
    res["drag"] = {"lineMoved": before["d"] != after["d"], "commentTop": after["c"]}
    # after a reload, all of it is still there
    p.js("location.reload(); 1")
    time.sleep(1.5)
    wait(p, "document.querySelectorAll('#wboard .wbtext').length === 2")
    res["reloaded"] = p.js("""({ texts: document.querySelectorAll('#wboard .wbtext').length, comments: document.querySelectorAll('#wboard .wbcomment').length,
                                lines: document.querySelectorAll('#wboard .wbline').length, label: (document.querySelector('#wboard .wblabel') || {}).textContent || '' })""")
    # delete the second text: select it, Delete; its line goes too
    c2 = p.js("(() => { const n = [...document.querySelectorAll('#wboard .wbtext')].find(n => n.innerText.includes('Second')); const r = n.getBoundingClientRect(); return [r.left + 20, r.top + 10]; })()")
    click(p, c2[0], c2[1])
    key(p, "Delete", 46)
    time.sleep(0.5)
    res["deleted"] = p.js("({ texts: document.querySelectorAll('#wboard .wbtext').length, lines: document.querySelectorAll('#wboard .wbline').length })")
    # a story where the Story tool was clicked, on the first User Stories board
    p.js("location.hash = '#designs'; 1")
    wait(p, "document.querySelectorAll('#page-designs .board-card').length > 0")
    p.js("document.querySelector('#page-designs .board-card').click(); 1")
    if not wait(p, "!!document.querySelector('#board .wbtool[data-tool=story]')"):
        return {**res, "story": "no Story tool"}
    n0 = p.js("document.querySelectorAll('#board .scard').length")
    r = p.js("(() => { const r = document.querySelector('#board').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
    spot = None
    for fx, fy in ((0.55, 0.92), (0.35, 0.92), (0.75, 0.92), (0.5, 0.6)):
        x, y = r[0] + r[2] * fx, r[1] + r[3] * fy
        if p.js(f"(() => {{ const t = document.elementFromPoint({x}, {y}); return !!t && !t.closest('.scard, .wbui, .wbtext, .wbcomment'); }})()"):
            spot = (x, y)
            break
    p.js("document.querySelector('#board .wbtool[data-tool=story]').click(); 1")
    click(p, *spot)
    wait(p, "!!document.querySelector('#edit-title')")
    p.js("""(() => { const set = (sel, v) => { const n = document.querySelector(sel); n.value = v; };
                   set('#edit-title', 'Throw an item'); set('.oedit input[aria-label="As a"]', 'player');
                   set('.oedit input[aria-label="I want"]', 'to throw items'); set('.oedit input[aria-label="so that"]', 'I can hit things');
                   set('#edit-criteria input', 'Given an item, when I throw it, then it flies');
                   document.querySelector('#edit-save').click(); return 1; })()""")
    wait(p, f"document.querySelectorAll('#board .scard').length === {n0 + 1}")
    res["story"] = p.js(f"""(() => {{ const n = [...document.querySelectorAll('#board .scard')].find(c => c.innerText.includes('Throw an item'));
                                    if (!n) return null; const r = n.getBoundingClientRect();
                                    return {{ id: n.dataset.id, dx: Math.round(r.left + r.width / 2 - {spot[0]}), overlayHidden: document.querySelector('#card-overlay').hidden }}; }})()""")
    # a feature's whiteboard: its documents as cards; a click opens one
    p.js("location.hash = '#feature/Demo/whiteboard'; 1")
    if wait(p, "document.querySelectorAll('#fboard .wbdoc').length > 0"):
        time.sleep(0.3)
        res["feature"] = p.js("""({ docs: document.querySelectorAll('#fboard .wbdoc').length, mode: currentMode,
                                  nav: (document.querySelector('.fnav-item.on') || {}).textContent || '' })""")
        c = p.js("(() => { const r = document.querySelector('#fboard .wbdoc').getBoundingClientRect(); return [r.left + 30, r.top + 20]; })()")
        click(p, *c)
        wait(p, "location.hash.includes('/doc/')")
        res["feature"]["opened"] = p.js("decodeURIComponent(location.hash)")
    else:
        res["feature"] = "no document cards"
    return res


def check_notepad(p):
    """The feature's notepad, with real mouse and keys: the rail item after Whiteboard, text typed,
    words selected so the formatting bar floats up (inside the pad), Bold, a font size from its menu,
    centre, a checkbox line continued with Enter, saved by itself; then the preview (sizes, alignment,
    checkboxes, one ticked with the mouse), the same after a reload, the text edited on disk meanwhile
    (a second window's save: "Load the disk version" and "Overwrite with mine"), what the preview
    refuses to turn into tags, and the pure edits on plain strings. It writes Notepad.md in the Demo
    feature's folder: a throwaway root and home only. `failed` lists the checks that did not hold."""
    res = {"checks": {}}
    try:
        notepad_steps(p, res)
    except Exception as e:  # report how far it got
        res["error"] = str(e)[:400]
    res["failed"] = [k for k, v in res["checks"].items() if not v]
    return res


def notepad_steps(p, res):
    ck = res["checks"]
    ed, bar = "#fnote-edit", "#fnote-bar"
    val = lambda: p.js(f"document.querySelector('{ed}').value")
    synced = f"(async () => (await api('/api/notepad?name=Demo')).text === document.querySelector('{ed}').value)()"
    where = lambda sel: p.js(f"(() => {{ const r = document.querySelector({json.dumps(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }})()")

    def select(a, b):
        p.js(f"(() => {{ const t = document.querySelector('{ed}'); t.focus(); t.setSelectionRange({a}, {b}); return 1; }})()")
        key(p, "Shift", 16)  # a key up: the pad looks again at where the selection is
        wait(p, f"!document.querySelector('{bar}').hidden")

    def press(sel):
        click(p, *where(sel))
        time.sleep(0.25)

    p.call("Emulation.setDeviceMetricsOverride", width=1400, height=900, deviceScaleFactor=1, mobile=False)
    p.js("localStorage.removeItem('tt-notepad-mode'); location.hash = '#feature/Demo/notepad'; 1")
    ck["opens"] = wait(p, f"!!document.querySelector('{ed}')", 120)
    rail = p.js("[...document.querySelectorAll('.fnav > .fnav-item > span:first-child')].map(s => s.textContent)")
    ck["rail: Notepad follows Whiteboard"] = "Whiteboard" in rail and rail.index("Notepad") == rail.index("Whiteboard") + 1 if "Notepad" in rail else False
    ck["the rail item is on"] = p.js("!!document.querySelector('.fnav-item.on[href$=\"/notepad\"]')")
    ck["the caret is in the pad"] = p.js(f"document.activeElement === document.querySelector('{ed}')")
    ck["no file for an unused notepad"] = p.js("(async () => (await api('/api/notepad?name=Demo')).exists === false)()")
    p.call("Input.insertText", text="hello world")
    # Bold on a selected word, with the bar floating inside the pad
    select(6, 11)
    geo = p.js(f"""(() => {{ const b = document.querySelector('{bar}').getBoundingClientRect(), pd = document.querySelector('.np-pad').getBoundingClientRect();
                   return {{ inside: b.left >= pd.left - 1 && b.right <= pd.right + 1 && b.top >= pd.top - 1 && b.bottom <= pd.bottom + 1,
                            w: b.width, h: b.height, above: b.top < pd.top + 60 }}; }})()""")
    res["bar"] = geo
    ck["the bar floats inside the pad"] = geo["inside"] and geo["w"] > 100
    press(f"{bar} [data-act=bold]")
    ck["bold wraps the word"] = val() == "hello **world**"
    select(0, 5)
    press(f"{bar} [data-act=size]")
    ck["the size menu opens"] = p.js("!document.querySelector('#fnote-menu').hidden")
    press("#fnote-menu [data-size='24']")
    ck["a size is a span"] = val().startswith('<span style="font-size:24px">hello</span>')
    select(2, 2)
    press(f"{bar} [data-act=center]")
    ck["centre wraps the paragraph"] = val().startswith('<div align="center">\n\n<span style="font-size:24px">hello</span> **world**\n\n</div>')
    # a checkbox line, continued by Enter
    p.js(f"(() => {{ const t = document.querySelector('{ed}'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); return 1; }})()")
    p.call("Input.insertText", text="\n\nTo do")
    key(p, "Shift", 16)
    wait(p, f"!document.querySelector('{bar}').hidden")
    press(f"{bar} [data-act=checkbox]")
    key(p, "Enter", 13)
    p.call("Input.insertText", text="Second")
    ck["Enter continues a checkbox list"] = val().endswith("- [ ] To do\n- [ ] Second")
    ck["saved by itself"] = wait(p, synced, 40)
    ck["the status says so"] = p.js("document.querySelector('.np-status').textContent") == "Saved"
    # the preview
    press(".np-top [data-mode=view]")
    seen = p.js("""({ shown: !document.querySelector('#fnote-view').hidden, bar: document.querySelector('#fnote-bar').hidden,
                      size: document.querySelectorAll('#fnote-view .np-s24').length, centre: document.querySelectorAll('#fnote-view .np-align.np-center').length,
                      strong: (document.querySelector('#fnote-view strong') || {}).textContent, boxes: document.querySelectorAll('#fnote-view .np-task input').length,
                      attrs: document.querySelectorAll('#fnote-view [style]').length })""")
    res["preview"] = seen
    ck["the preview draws sizes, alignment, bold, two boxes"] = (seen["shown"] and seen["bar"] and seen["size"] == 1 and seen["centre"] == 1
                                                                 and seen["strong"] == "world" and seen["boxes"] == 2)
    ck["no style attributes (the CSP)"] = seen["attrs"] == 0
    press("#fnote-view .np-task input")
    ck["a checkbox ticked in the preview is ticked in the text"] = "- [x] To do\n- [ ] Second" in val()
    ck["and saved"] = wait(p, synced, 40)
    # a reload brings it all back, in the mode it was left in
    p.js("location.reload(); 1")
    time.sleep(1.5)
    ck["after a reload"] = wait(p, "!!document.querySelector('#fnote-view') && document.querySelectorAll('#fnote-view .np-task input').length === 2", 120)
    ck["it is still the preview"] = p.js("!document.querySelector('#fnote-view').hidden && document.querySelector('#fnote-edit').hidden")
    ck["the tick is still there"] = p.js("document.querySelector('#fnote-view .np-task input').checked")
    ck["not among the documents"] = p.js("(async () => !(await api('/api/feature?name=Demo')).docList.some(d => d.file === 'Notepad.md'))()")
    press(".np-top [data-mode=edit]")
    ck["Edit brings the text area back and focuses it"] = p.js(f"document.activeElement === document.querySelector('{ed}')")
    # edited elsewhere while this window has unsaved words: asked, never overwritten
    for pick, label in (("Load the disk version", "load"), ("Overwrite with mine", "overwrite")):
        p.js(f"(() => {{ const t = document.querySelector('{ed}'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); return 1; }})()")
        p.call("Input.insertText", text=f" {label}")
        p.js("""(async () => { const now = await api('/api/notepad?name=Demo');
                 await api('/api/notepad', { name: 'Demo', text: 'THEIRS ' + Date.now(), expected: now.updated, client: 'someone-else' }); return 1; })()""")
        ck[f"{label}: a conflict is shown"] = wait(p, "document.querySelectorAll('.np-fix button').length === 2", 60)
        ck[f"{label}: nothing was overwritten meanwhile"] = p.js("(async () => (await api('/api/notepad?name=Demo')).text.startsWith('THEIRS'))()")
        p.js(f"[...document.querySelectorAll('.np-fix button')].find(b => b.textContent === {json.dumps(pick)}).click(); 1")
        if label == "load":
            ck["load: the disk version is shown"] = wait(p, f"document.querySelector('{ed}').value.startsWith('THEIRS')")
        else:
            ck["overwrite: mine is kept"] = wait(p, f"(async () => (await api('/api/notepad?name=Demo')).text.endsWith(' overwrite'))()", 40)
    # what the preview will and won't turn into tags
    hostile = p.js("""(() => { const d = document.createElement('div');
        d.innerHTML = notepadRender('<img src=x onerror=alert(1)>\\n\\n<script>x</script>\\n\\n<span style="font-size:999px">big</span> </span> ~~gone~~ `<span style="font-size:18px">x</span>` <span style="font-size:18px">ok</span>');
        return { bad: d.querySelectorAll('img, script, [onerror]').length, big: d.querySelectorAll('[class*=np-s999]').length, strike: d.querySelectorAll('s').length,
                 code: (d.querySelector('code') || {}).textContent, sized: d.querySelectorAll('.np-s18').length, attrs: d.querySelectorAll('[style]').length }; })()""")
    res["hostile"] = hostile
    ck["the preview makes tags only of its own forms"] = (hostile["bad"] == 0 and hostile["big"] == 0 and hostile["strike"] == 1
                                                          and hostile["code"] == '<span style="font-size:18px">x</span>' and hostile["sized"] == 1 and hostile["attrs"] == 0)
    ops = [
        ("NotepadOps.bold('**a**', 2, 3).t", "a"),
        ("NotepadOps.bold('a b', 2, 2).t", "a **b**"),
        ("NotepadOps.italic('**a**', 2, 3).t", "***a***"),
        ("NotepadOps.italic('*a*', 1, 2).t", "a"),
        ("NotepadOps.heading('x', 0, 0).t", "# x"),
        ("NotepadOps.heading('### x', 0, 0).t", "x"),
        ("NotepadOps.numbered('- a\\n- b', 0, 7).t", "1. a\n2. b"),
        ("NotepadOps.checkbox('- [ ] a', 0, 0).t", "a"),
        ("NotepadOps.bullet('a\\n\\nb', 0, 4).t", "- a\n\n- b"),
        ("NotepadOps.quote('a', 0, 1).t", "> a"),
        ("NotepadOps.size('<span style=\"font-size:24px\">a</span>', 29, 30, 14).t", "a"),
        ("NotepadOps.align('p\\n\\nq', 0, 0, 'right').t", '<div align="right">\n\np\n\n</div>\n\nq'),
        ("NotepadOps.align('<div align=\"right\">\\n\\np\\n\\n</div>', 20, 20, 'left').t", "p"),
        ("NotepadOps.enter('1. a', 4, 4).t", "1. a\n2. "),
        ("NotepadOps.enter('- [x] a', 7, 7).t", "- [x] a\n- [ ] "),
        ("NotepadOps.enter('- ', 2, 2).t", ""),
        ("NotepadOps.toggleTask('- [ ] a\\n- [x] b', 1)", "- [ ] a\n- [ ] b"),
    ]
    bad = []
    for expr, want in ops:
        got = p.js(expr)
        if got != want:
            bad.append({"expr": expr, "got": got, "want": want})
    res["opsWrong"] = bad
    ck["the edits on plain strings"] = not bad


def center(p, sel):
    x, y = p.js(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); e.scrollIntoView({{ block: 'center' }}); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }})()")
    return x, y


def check_archive(p):
    """Archive and Delete on a feature of its own, with real mouse and keys: the split
    button and its menu, the Delete panel ("I understand" must be typed), Archive into the
    Archived section, Restore, and Delete from the section. It makes and removes a
    feature, so only ever on a throwaway root."""
    res, name = {}, "Walk archive"
    q = json.dumps(name)
    p.js(f"api('/api/new-feature', {{ name: {q} }}).then(() => 1); 1")
    time.sleep(0.5)
    p.js(f"location.hash = '#feature/' + encodeURIComponent({q}); 1")
    wait(p, "!!document.querySelector('#feature-archive')")
    res["button"] = p.js("""({ primary: document.querySelector('#feature-archive').textContent,
                              caret: document.querySelector('#feature-archive-more').getAttribute('aria-haspopup'),
                              expanded: document.querySelector('#feature-archive-more').getAttribute('aria-expanded'),
                              joined: document.querySelector('#feature-archive').parentNode === document.querySelector('#feature-archive-more').parentNode })""")
    click(p, *center(p, "#feature-archive-more"))
    res["menuOpen"] = wait(p, "!!document.querySelector('.linkmenu')")
    res["menu"] = p.js("""({ items: [...document.querySelectorAll('.linkmenu-item')].map(b => b.textContent + (b.classList.contains('danger') ? ' (danger)' : '')),
                             expanded: document.querySelector('#feature-archive-more').getAttribute('aria-expanded'),
                             focused: document.activeElement.classList.contains('linkmenu-item') })""")
    key(p, "Escape", 27)
    res["escCloses"] = p.js("!document.querySelector('.linkmenu') && document.querySelector('#feature-archive-more').getAttribute('aria-expanded') === 'false'")
    time.sleep(0.4)
    click(p, *center(p, "#feature-archive-more"))
    wait(p, "!!document.querySelector('.linkmenu')")
    click(p, *center(p, "#feature-archive-more"))  # the caret again: closes, doesn't reopen
    time.sleep(0.5)
    res["caretToggles"] = p.js("!document.querySelector('.linkmenu')")
    time.sleep(0.4)
    click(p, *center(p, "#feature-archive-more"))
    wait(p, "!!document.querySelector('.linkmenu')")
    click(p, *center(p, ".linkmenu-item"))
    res["panelOpen"] = wait(p, "!!document.querySelector('.spanel #delete-confirm')")
    wait(p, "!!document.querySelector('.del-facts strong')")
    res["panel"] = p.js("""({ facts: document.querySelector('.del-facts').innerText.replace(/\\s+/g, ' ').trim(),
                             disabled: document.querySelector('#delete-go').disabled,
                             focusInPanel: document.activeElement.closest('.spanel') !== null })""")
    p.js(f"(() => {{ const i = document.querySelector('#delete-confirm'); i.value = {q}; i.dispatchEvent(new Event('input', {{ bubbles: true }})); }})()")
    res["theNameStaysDisabled"] = p.js("document.querySelector('#delete-go').disabled")
    p.js("(() => { const i = document.querySelector('#delete-confirm'); i.value = '  i UNDERSTAND '; i.dispatchEvent(new Event('input', { bubbles: true })); })()")
    res["iUnderstandEnablesInAnyCase"] = p.js("!document.querySelector('#delete-go').disabled")
    p.js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1")
    res["escClosesPanel"] = p.js("!document.querySelector('.spanel')")
    # Archive
    click(p, *center(p, "#feature-archive"))
    res["archiveGoesHome"] = wait(p, "location.hash === '#home' && !!document.querySelector('#archived-section')")
    res["section"] = p.js(f"""({{ summary: document.querySelector('#archived-section summary').innerText.replace(/\\s+/g, ' ').trim(),
                                 open: document.querySelector('#archived-section').open,
                                 row: !!document.querySelector('.arow[data-name=' + JSON.stringify({q}) + ']'),
                                 card: [...document.querySelectorAll('#page-home .ag-frow .ag-fname b')].some(s => s.textContent === {q}),
                                 note: document.querySelector('.home-note').textContent }})""")
    click(p, *center(p, "#archived-section summary"))
    res["opens"] = wait(p, "document.querySelector('#archived-section').open")
    # Restore
    click(p, *center(p, ".arow .restore-btn"))
    res["restored"] = wait(p, f"[...document.querySelectorAll('#page-home .ag-frow .ag-fname b')].some(s => s.textContent === {q}) && !document.querySelector('#archived-section')")
    # Archive again, then Delete from the section
    p.js(f"location.hash = '#feature/' + encodeURIComponent({q}); 1")
    wait(p, "!!document.querySelector('#feature-archive')")
    click(p, *center(p, "#feature-archive"))
    wait(p, "!!document.querySelector('#archived-section')")
    res["staysOpen"] = p.js("document.querySelector('#archived-section').open")
    click(p, *center(p, ".arow .delete-btn"))
    wait(p, "!!document.querySelector('#delete-confirm') && !!document.querySelector('.del-facts strong')")
    p.js("(() => { const i = document.querySelector('#delete-confirm'); i.value = 'I understand'; i.dispatchEvent(new Event('input', { bubbles: true })); })()")
    click(p, *center(p, "#delete-go"))
    res["deleted"] = wait(p, "!document.querySelector('#archived-section') && !document.querySelector('.spanel')")
    return res


def install_section_helpers(p):
    """Defines window.__sec, window.__secs and window.__list in the page: stand-in section rows for a
    feature built by hand, so a walk can give a stand-in feature `sections: window.__secs({ build: 'done' })`
    (a section not named is `todo`; the second argument adds fields to a named section)."""
    p.js("""(() => {
      const CHAINS = { explore: ['tt-familiarise', 'tt-familiarisation-doc'], debug: ['tt-debug', 'tt-debug-doc'], plan: ['tt-adversarial-plan'], breakdown: ['tt-task-breakdown'],
                       build: ['tt-execute'], review: ['tatty:review', 'tatty:apply-review'], merge: ['tatty:merge'] };
      window.__sec = (key, state, extra = {}) => { const o = { key, label: SECTION_LABELS[key], state, why: '', missing: '', supplies: '', docs: [], stale: [], chain: CHAINS[key], next: null,
        suggested: false, running: null, skipped: state === 'skipped' ? 'profile' : null, quickOk: false, ...extra };
        if (!('canStart' in extra)) o.canStart = state !== 'blocked' && state !== 'skipped' && !o.running;
        return o; };
      window.__secs = (states, extra = {}) => { window.__list = SECTION_ORDER.map(k => window.__sec(k, states[k] || 'todo', extra[k] || {})); return window.__list; };
      window.__list = [];
      return 1; })()""")


def check_stages(p):
    """The Stages button on a feature of its own ("Walk stages"), with real mouse and keys: the
    menu's rows and which are locked, leaving Scope out and the menu opening again with it
    unticked, Plan out (the Plan section is marked skipped; Task Breakdown and Build stay as they were),
    Review out (Review's row moves to the list's Not needed group, and its card's Needed checkbox, #needed-review,
    is read as unchecked), and putting each back. It writes the feature's stage profile, so only ever
    on a throwaway root."""
    res, name = {}, "Walk stages"
    q = json.dumps(name)
    # The menu is taller than a small headless window, and a menu taller than the window runs off its foot
    p.call("Emulation.setDeviceMetricsOverride", width=1280, height=900, deviceScaleFactor=1, mobile=False)
    p.js(f"api('/api/new-feature', {{ name: {q} }}).then(() => 1); 1")
    time.sleep(0.5)
    p.js(f"location.hash = '#feature/' + encodeURIComponent({q}); 1")
    wait(p, "!!document.querySelector('#feature-stages')")
    rows = "[...document.querySelectorAll('.linkmenu-item')].map(b => b.textContent.trim() + (b.disabled ? ' (locked)' : ''))"
    review_row = """(() => { const r = document.querySelector('#sec-review'), n = document.querySelector('#needed-review'); return { row: r ? r.className : null, neededChecked: n ? n.checked : null }; })()"""

    def open_menu():
        click(p, *center(p, "#feature-stages"))
        return wait(p, "!!document.querySelector('.linkmenu')")

    def choose(text):  # click the menu row that has this text, then wait for the menu to come back, redrawn
        p.js(f"[...document.querySelectorAll('.linkmenu-item')].find(b => b.textContent.includes({json.dumps(text)})).id = 'walk-item'; 1")
        click(p, *center(p, "#walk-item"))
        time.sleep(0.3)
        return wait(p, "!!document.querySelector('.linkmenu') && !document.querySelector('#walk-item')", 60)

    res["button"] = p.js("document.querySelector('#feature-stages').getAttribute('aria-haspopup')")
    res["opens"] = open_menu()
    res["menu"] = p.js(rows)
    locked = "[...document.querySelectorAll('.linkmenu-item')].filter(b => b.disabled).map(b => b.textContent.trim())"
    res["locked"] = p.js(locked)
    res["requirements"] = p.js("""(() => { const b = [...document.querySelectorAll('.linkmenu-item')].find(b => b.textContent.includes('Requirements'));
                                           return { disabled: b.disabled, why: b.title }; })()""")
    res["scopeOut"] = choose("Scope")
    res["afterScope"] = p.js(rows)
    key(p, "Escape", 27)
    res["escCloses"] = p.js("!document.querySelector('.linkmenu')")
    time.sleep(0.4)
    open_menu()
    res["scopeIn"] = choose("Scope")
    res["planOut"] = choose("Plan")
    res["afterPlan"] = p.js(rows)
    res["lockedAfterPlan"] = p.js(locked)
    res["breakdownKept"] = any(r.startswith('☑') and 'Task Breakdown' in r for r in res["afterPlan"])
    key(p, "Escape", 27)
    res["planSkipped"] = p.js("""(() => { const r = document.querySelector('#sec-plan'), b = document.querySelector('#start-plan'); return { row: r ? r.className : null, startDisabled: b ? b.disabled : null }; })()""")
    time.sleep(0.4)
    open_menu()
    res["planIn"] = choose("Plan")
    res["reviewOut"] = choose("Review")
    key(p, "Escape", 27)
    res["reviewGroup"] = p.js("(() => { const r = document.querySelector('.overview .ag-row[data-key=\"review\"]'); return r ? r.closest('.ag-grp').querySelector('.ag-grp-h').firstChild.textContent : null; })()")  # (the Overview's list: Review's row moves to Not needed)
    res["reviewRow"] = p.js(review_row)
    time.sleep(0.4)
    open_menu()
    res["reviewIn"] = choose("Review")
    key(p, "Escape", 27)
    res["reviewGroupBack"] = p.js("(() => { const r = document.querySelector('.overview .ag-row[data-key=\"review\"]'); return r ? r.closest('.ag-grp').querySelector('.ag-grp-h').firstChild.textContent : null; })()")
    res["reviewRowBack"] = p.js(review_row)
    p.call("Emulation.clearDeviceMetricsOverride")
    return res


def check_needs(p):
    """What waits on the person, from a stand-in feature and session in the page (the page's api() stood in for: nothing is
    started or written): the Needs-you banner above a workflow tab's session, hidden while nothing waits, showing a break's
    Continue, Skip and Stop and the question the session asked (its Answer link, gone once answered); the Overview counting
    the same question, putting its running section under Needs you, and its Active sessions panel, whose status is the
    button that opens the session (the section card keeps only "running"); and the tab's button back to the Overview."""
    res, problems = {}, []
    def need(ok, what):
        if not ok:
            problems.append(what)
    install_section_helpers(p)
    p.js("""(() => {
      window.__real = { api, confirm };
      window.__sent = [];
      window.__sample = [{ tag: 's-n1', feature: 'Demo', name: 'Demo : Plan', status: 'running', started: Date.now() / 1000 - 60, project: 'p', command: '/tt-workflow', usage: null }];
      window.__feat = { name: 'Demo', title: 'Demo feature', folder: 'C:/f/Demo', project: 'C:/work/proj', projectFrom: 'chosen', stages: [], profile: null, merge: {}, review: {},
        gate: null, unitGate: null, decide: null, validate: null, sessions: window.__sample, toolbox: true, unitList: [], events: [], docList: [], notes: [],
        tasks: { done: 0, total: 0 }, units: { done: 0, total: 0 }, updated: Date.now() / 1000, suggested: 'plan',
        sections: window.__secs({ explore: 'done', plan: 'doing' }, { plan: { canStart: false, running: { tag: 's-n1', name: 'Demo : Plan' } } }) };
      api = async (path, body) => {
        if (path === '/api/sessions') return window.__sample;
        if (path.startsWith('/api/feature?')) return window.__feat;
        if (path.startsWith('/api/decide')) return { items: [] };
        if (path === '/api/gate') { window.__sent.push({ path, ...body }); window.__feat = { ...window.__feat, gate: { ...window.__feat.gate, answer: body.choice } }; return { ok: true, choice: body.choice, ask: true, sections: window.__feat.sections.filter(s => s.canStart) }; }
        return window.__real.api(path, body);
      };
      sessionInfo.set('s-n1', window.__sample[0]);
      featureCache.set('Demo', window.__feat);
      location.hash = '#workflows/s-n1'; return 1; })()""")
    wait(p, "!!document.querySelector('#page-home #session-needs') && !!document.querySelector('#page-home .live-head')")
    shown = "(n => !!n && getComputedStyle(n).display !== 'none')(document.querySelector('#session-needs'))"
    res["quiet"] = p.js(shown)
    need(res["quiet"] is False, "the banner shows while nothing waits")
    res["button"] = p.js("(document.querySelector('#page-home .live-head button.right') || {}).textContent || null")
    need(res["button"] == "Overview", "the session's button back is not called Overview")

    # a break the workflow waits at: the banner appears (the gate event), above the session
    p.js("window.__feat = { ...window.__feat, gate: { label: 'Scope', step: 'scope', skippable: true, why: '', answer: '' } }; gateSeen({ type: 'gate', feature: 'Demo' }); 1")
    wait(p, "!!document.querySelector('#session-needs #gate-continue')")
    res["gate"] = p.js("""({ shown: %s, continue: !!document.querySelector('#session-needs #gate-continue'), skip: !!document.querySelector('#session-needs #gate-skip'),
        stop: !!document.querySelector('#session-needs #gate-stop'), above: document.querySelector('#session-needs').compareDocumentPosition(document.querySelector('#page-home .card.live')) & 4 ? true : false,
        text: document.querySelector('#session-needs').innerText.replace(/\\s+/g, ' ').trim() })""" % shown)
    need(res["gate"]["shown"] and res["gate"]["continue"] and res["gate"]["skip"] and res["gate"]["stop"] and res["gate"]["above"], "the break's buttons are not above the session")
    p.js("document.querySelector('#session-needs #gate-continue').click(); 1")
    wait(p, "window.__sent.length === 1")
    # (the answer sets which section starts next: the banner asks, and a choice goes to the Overview and opens that section's Start panel)
    wait(p, "!!document.querySelector('#session-needs #section-ask')")
    res["continued"] = {"sent": p.js("(({ path, name, choice }) => ({ path, name, choice }))(window.__sent[0])"),
                        "ask": p.js("[...document.querySelectorAll('#session-needs #section-ask button')].map(b => b.textContent)")}
    need(res["continued"]["sent"].get("choice") == "continue" and res["continued"]["ask"], "Continue is not sent from the tab, or the section choice does not follow")
    p.js("document.querySelector('#session-needs #section-ask button').click(); 1")
    wait(p, "location.hash === '#feature/Demo' && !!document.querySelector('#page-feature .start-panel')")
    res["continued"]["opened"] = p.js("({ hash: location.hash, panel: (document.querySelector('#page-feature .start-panel .start-title') || {}).textContent || null })")
    p.js("sectionAsk = null; location.hash = '#workflows/s-n1'; 1")
    wait(p, "!!document.querySelector('#page-home #session-needs') && !document.querySelector('#session-needs #section-ask')")

    # Continue in new session from the session's own tab, with the feature's Overview kept by the hidden feature page (it
    # was open a moment ago): the Overview is opened again and the Plan's Start panel follows, with no "which section" asked
    p.js("""(() => { window.__keep = window.__feat; const real = api;
      window.__freshApi = real;
      api = async (path, body) => {
        if (path === '/api/gate' && body.fresh) { window.__sent.push({ path, ...body });
          window.__feat = { ...window.__feat, gate: { ...window.__feat.gate, answer: 'continue' }, sessions: [], sections: window.__secs({ explore: 'done', plan: 'doing' }) };
          featureCache.delete('Demo');
          return { ok: true, choice: 'continue', fresh: true, section: 'plan', stopped: { tag: 's-n1', name: 'Demo : Plan' } }; }
        if (path === '/api/start') { window.__sent.push({ path, ...body }); return { ok: true, tag: 's-n1', name: 'Demo : Plan', command: '/tt-adversarial-plan', project: 'p' }; }
        return real(path, body);
      };
      window.__feat = { ...window.__feat, gate: { label: 'Approach', step: 'approach', skippable: true, why: '', answer: '' } };
      featureCache.set('Demo', window.__feat); gateSeen({ type: 'gate', feature: 'Demo' }); return 1; })()""")
    wait(p, "!!document.querySelector('#session-needs #gate-continue-new')")
    res["freshTab"] = {"hiddenOverview": p.js("!!document.querySelector('#page-feature:not(.on) .overview.ag')")}
    p.js("window.__sent = []; document.querySelector('#session-needs #gate-continue-new').click(); 1")
    wait(p, "location.hash === '#feature/Demo' && !!document.querySelector('#page-feature .start-panel')")
    res["freshTab"].update(p.js("""({ hash: location.hash, panel: (document.querySelector('#page-feature .start-panel .start-title') || {}).textContent || null,
        asked: !!document.querySelector('#section-ask') || !!sectionAsk, handoff: handoffFor('Demo', 'plan'), sent: window.__sent.map(b => b.path + (b.fresh ? ' fresh' : '')) })"""))
    need(res["freshTab"]["hiddenOverview"], "the walk did not leave an Overview on the hidden feature page")
    need(not res["freshTab"]["asked"] and res["freshTab"]["handoff"] and res["freshTab"]["sent"] == ["/api/gate fresh"],
         "Continue in new session from the tab did not go on to the Plan's Start panel")
    # a section started while "which section" is still asked (the asking was not answered by its own buttons) clears it
    p.js("sectionAsk = { name: 'Demo' }; document.querySelector('#page-feature .start-panel #start-session').click(); 1")
    wait(p, "window.__sent.length === 2 && location.hash === '#workflows/s-n1'")
    res["freshTab"]["started"] = p.js("({ handoff: window.__sent[1].handoff === true, section: window.__sent[1].section, asked: !!sectionAsk })")
    need(res["freshTab"]["started"] == {"handoff": True, "section": "plan", "asked": False}, "the start did not carry the handoff, or left the section question asked")
    p.js("api = window.__freshApi; window.__feat = { ...window.__keep, gate: { ...window.__keep.gate, answer: 'continue' } }; featureCache.set('Demo', window.__feat); sessionInfo.set('s-n1', window.__sample[0]); 1")
    wait(p, "!!document.querySelector('#page-home #session-needs') && !document.querySelector('#session-needs #section-ask')")

    # a question the session asked
    p.js("""onEvent({ type: 'ask', id: 'q9', tag: 's-n1', feature: 'Demo', source: 'Demo : Plan', ts: Date.now() / 1000, link: '#workflows/s-n1/ask/q9',
        questions: [{ question: 'Which approach?', options: [{ label: 'A', description: '' }, { label: 'B', description: '' }] }] }); 1""")
    wait(p, "!!document.querySelector('#session-needs .ask-waiting')")
    res["ask"] = p.js("""({ shown: %s, text: document.querySelector('#session-needs').innerText.replace(/\\s+/g, ' ').trim(),
        href: document.querySelector('#session-needs .ask-waiting').getAttribute('href') })""" % shown)
    need(res["ask"]["shown"] and "waiting for your answer" in res["ask"]["text"] and res["ask"]["href"] == "#workflows/s-n1/ask/q9", "the question is not in the tab's banner")
    # the Overview counts it too
    p.js("""(() => { document.querySelectorAll('.overview').forEach(n => n.remove()); const o = overview(window.__feat); document.body.append(o); return 1; })()""")
    res["overviewAsk"] = p.js("""({ attention: (document.querySelector('#attention') || {}).innerText || null, calm: !!document.querySelector('.ag-calm:not([hidden])'),
        groups: [...document.querySelectorAll('.overview .ag-grp')].map(g => g.querySelector('.ag-grp-h').firstChild.textContent + ': ' + [...g.querySelectorAll('.ag-row')].map(r => r.dataset.key).join(',')),
        waits: featureWaits(window.__feat).map(w => w.key + ':' + w.go) })""")
    need("waiting for your answer" in (res["overviewAsk"]["attention"] or "") and not res["overviewAsk"]["calm"], "the Overview's Needs you leaves out the question")
    need("Needs you: plan" in res["overviewAsk"]["groups"], "the section that asked is not under Needs you")
    need("ask:Answer" in res["overviewAsk"]["waits"], "the Features list's count leaves out the question")
    # the Active sessions panel: the status is the way in, and the section card keeps only "running"
    res["sessions"] = p.js("""(() => { const a = document.querySelector('#active-sessions a.ag-sess-go');
        return { panel: !!document.querySelector('#active-sessions'), href: a ? a.getAttribute('href') : null, text: a ? a.innerText.replace(/\\s+/g, ' ').trim() : null,
                 name: (document.querySelector('#active-sessions .ag-sess-name') || {}).textContent || null,
                 sectionRun: (document.querySelector('#sec-plan .sec-run') || {}).textContent || null, sectionLink: !!document.querySelector('#sec-plan .sec-acts a') }; })()""")
    need(res["sessions"]["href"] == "#workflows/s-n1" and "Open session" in (res["sessions"]["text"] or ""), "the status is not a button to the session")
    need(res["sessions"]["sectionRun"] == "running" and not res["sessions"]["sectionLink"], "the section card still has its own Open session link")
    # answered: gone everywhere
    p.js("onEvent({ type: 'answered', id: 'q9', tag: 's-n1', declined: false, answers: { 'Which approach?': 'A' } }); 1")
    wait(p, "!document.querySelector('#session-needs .ask-waiting')")
    res["answered"] = {"shown": p.js(shown), "waits": p.js("featureWaits(window.__feat).length")}
    need(res["answered"]["shown"] is False and res["answered"]["waits"] == 0, "the question stays in Needs you after it is answered")
    # no session going: no panel
    p.js("""(() => { document.querySelectorAll('.overview').forEach(n => n.remove());
        const o = overview({ ...window.__feat, sessions: [], sections: window.__secs({ explore: 'done', plan: 'doing' }) }); document.body.append(o); return 1; })()""")
    res["none"] = p.js("!document.querySelector('#active-sessions')")
    need(res["none"] is True, "the Active sessions panel shows with no session going")
    p.js("document.querySelectorAll('.overview').forEach(n => n.remove()); 1")
    # the button back goes to the Overview
    p.js("document.querySelector('#page-home .live-head button.right').click(); 1")
    wait(p, "location.hash === '#feature/Demo'")
    res["back"] = p.js("location.hash")
    p.js("api = window.__real.api; location.hash = '#home'; 1")
    res["problems"] = problems
    return res


def check_iterations(p):
    """A feature's iterations (iterations.js), drawn from the fixture's Demo with made-up iterations (the page's api() is
    stood in for: nothing is made, merged or started): the Overview's strip (a tile per iteration, their waits in Needs you
    tagged with their ids), the form + New bug opens (its fields, Own worktree, Make sending what it shows), an
    iteration's page (the way back to its feature, its siblings, Make it a feature and Remove in place of Archive, its
    Review left out, its Bring: Bring into, and Resolve with Claude after a clash) and the Features table's sub-rows."""
    res, problems = {}, []
    p.js("""(() => { window.__errs = []; window.addEventListener('error', e => window.__errs.push(String(e.message))); window.addEventListener('unhandledrejection', e => window.__errs.push(String(e.reason && e.reason.stack || e.reason))); })(); 1""")
    p.js("""(async () => {
      window.__real = { api }; window.__sent = [];
      const real = await window.__real.api('/api/feature?name=Demo');
      const plain = s => ({ ...s, running: null, stale: [] });
      const kid = (n, kind, title, mode, b) => {
        const name = 'Demo-' + n;
        const sections = real.sections.map(s => s.key === 'review' ? { ...plain(s), state: 'skipped', skipped: 'iteration', why: "Demo's Review covers this iteration.", chain: [], canStart: false }
          : s.key === 'merge' ? { ...plain(s), label: 'Bring into Demo', state: b.state, why: b.why || '', chain: b.chain || [], canStart: !!(b.chain || []).length, docs: [] }
          : s.key === 'build' ? { ...plain(s), state: b.built ? 'done' : 'todo' } : plain(s));
        return { ...real, name, title, live: null, sessions: [], sections, suggested: kind === 'Bug' ? 'debug' : 'explore', ticketOnly: n === 'B2',
          iterations: undefined, iterationNext: undefined, docList: real.docList.filter(d => d.doc === 'Ticket'),
          iteration: { parent: 'Demo', parentTitle: real.title || '', kind, n: +n.slice(1), short: n, mode, branch: mode === 'own' ? 'feature/' + name : '',
            parentBranch: 'feature/Demo', parentMerged: false, source: 'Raised on the feature page', brought: b.brought || null, conflict: b.conflict || null } };
      };
      const kids = {
        'Demo-B1': kid('B1', 'Bug', 'The switch forgets its choice', 'shared', { state: 'todo' }),
        'Demo-T1': kid('T1', 'Task', 'Add a sepia shade', 'own', { state: 'todo', built: true, why: 'Built: ready to bring in.' }),
        'Demo-T2': kid('T2', 'Task', 'Wider line spacing', 'own', { state: 'doing', built: true, conflict: { at: 1, files: ['reader.css'] }, chain: ['tatty:iteration-merge'] }),
        'Demo-B2': kid('B2', 'Bug', 'Made by the form', 'shared', { state: 'todo' }),
      };
      const list = ['Demo-B1', 'Demo-T1', 'Demo-T2'].map(n => kids[n]);
      const flat = k => ({ ...k, iteration: { ...k.iteration, siblings: undefined } });
      for (const n of Object.keys(kids)) kids[n].iteration.siblings = list.filter(k => k.name !== n).map(flat);
      const parent = { ...real, iterations: list.map(flat), iterationNext: { Bug: 'Demo-B2', Task: 'Demo-T3' }, merge: { ...(real.merge || {}), branch: 'feature/Demo' } };
      api = async (path, body) => {
        if (path === '/api/iteration') { window.__sent.push(body); return body.action === 'new' ? { ok: true, name: 'Demo-B2' } : { ok: true }; }
        const m = /^\\/api\\/feature\\?name=([^&]+)/.exec(path);
        if (m) { const n = decodeURIComponent(m[1]); if (n === 'Demo') return parent; if (kids[n]) return kids[n]; }
        if (path === '/api/features') { const d = await window.__real.api(path); return { ...d, features: d.features.map(f => f.name === 'Demo' ? { ...f, iterations: list.map(flat) } : f) }; }
        return window.__real.api(path, body);
      };
      featureCache.clear(); location.hash = '#feature/Demo'; window.__ready = 1; })(); 1""")
    wait(p, "window.__ready === 1 && !!document.querySelector('#page-feature .it-strip .it-tile')")
    res["strip"] = p.js("""({ tiles: [...document.querySelectorAll('.it-tile')].map(t => t.dataset.name + ' · ' + t.querySelector('.it-tile-f').innerText.replace(/\\s+/g, ' ')),
        needs: [...document.querySelectorAll('.ag-needs .it-need')].map(n => n.dataset.label + ': ' + n.innerText.replace(/\\s+/g, ' ')),
        buttons: [...document.querySelectorAll('.it-strip-h button')].map(b => b.id) })""")
    if len(res["strip"]["tiles"]) != 3:
        problems.append(f"strip tiles: {res['strip']['tiles']}")
    if [n.split(":")[0] for n in res["strip"]["needs"]] != ["T1", "T2"]:
        problems.append(f"Needs you lines: {res['strip']['needs']}")
    p.js("document.getElementById('iter-new-bug').click(); 1")
    wait(p, "!!document.getElementById('iter-form')")
    res["form"] = p.js("""(() => { const f = document.getElementById('iter-form');
        document.getElementById('iter-title').value = 'Made by the form'; document.getElementById('iter-where-own').click();
        return { kinds: [...f.querySelectorAll('.it-kinds button')].map(b => b.textContent.trim() + (b.classList.contains('on') ? '*' : '')),
          named: f.querySelector('.it-row .ag-dim').textContent, write: !!document.getElementById('iter-write'),
          where: [...f.querySelectorAll('.it-opt')].map(o => o.querySelector('b').textContent + (o.classList.contains('on') ? '*' : '')) }; })()""")
    if res["form"]["kinds"] != ["Bug*", "Task"] or "Demo-B2" not in res["form"]["named"] or res["form"]["where"] != ["On Demo's branch", "Own worktree*"]:
        problems.append(f"form: {res['form']}")
    p.js("document.getElementById('iter-make').click(); 1")
    wait(p, "decodeURIComponent(location.hash) === '#feature/Demo-B2' && !!document.querySelector('.it-crumbline')")
    res["made"] = p.js("({ sent: window.__sent.filter(b => b.action === 'new'), hash: decodeURIComponent(location.hash), sheet: !!document.getElementById('iter-form') })")
    sent = (res["made"]["sent"] or [{}])[0]
    if not (sent.get("feature") == "Demo" and sent.get("kind") == "Bug" and sent.get("title") == "Made by the form" and sent.get("isolate") is True) or res["made"]["sheet"]:
        problems.append(f"Make: {res['made']}")
    p.js("location.hash = '#feature/Demo-T1'; 1")
    wait(p, "!!document.getElementById('iter-bring')")
    res["t1"] = p.js("""({ crumb: document.querySelector('.it-crumbline').innerText.replace(/\\s+/g, ' '),
        siblings: [...document.querySelectorAll('#iter-siblings .it-sib')].map(a => a.textContent.replace(/\\s+/g, '')),
        acts: [...document.querySelectorAll('.ov-acts button')].map(b => b.id || b.textContent), archive: !!document.getElementById('feature-archive-more'),
        review: (document.querySelector('#sec-review .sec-state') || {}).textContent, reviewLocked: (document.getElementById('needed-review') || {}).disabled,
        bring: document.getElementById('iter-bring').textContent, mergeLabel: document.querySelector('#sec-merge .sec-name').textContent })""")
    t1 = res["t1"]
    if (not t1["crumb"].startswith("← Demo") or len(t1["siblings"]) != 2 or t1["archive"] or "iter-detach" not in t1["acts"]
            or not t1["reviewLocked"] or t1["bring"] != "Bring into Demo" or t1["mergeLabel"] != "Bring into Demo"):
        problems.append(f"Demo-T1's page: {t1}")
    p.js("document.getElementById('iter-bring').click(); 1")
    wait(p, "window.__sent.some(b => b.action === 'bring')")
    res["bringSent"] = p.js("window.__sent.filter(b => b.action === 'bring')")
    if res["bringSent"] != [{"action": "bring", "feature": "Demo-T1"}]:
        problems.append(f"Bring sent: {res['bringSent']}")
    p.js("location.hash = '#feature/Demo-T2'; 1")
    wait(p, "!!document.querySelector('#sec-merge .it-clash')")
    res["t2"] = p.js("""({ clash: document.querySelector('.it-clash').innerText.replace(/\\s+/g, ' '),
        buttons: [...document.querySelectorAll('#sec-merge .sec-btns button')].map(b => b.id + (b.disabled ? ' (disabled)' : '')),
        needs: [...document.querySelectorAll('.ag-needs .it-need')].map(n => n.dataset.label) })""")
    if "reader.css" not in res["t2"]["clash"] or res["t2"]["buttons"][:3] != ["start-merge", "iter-bring-again", "iter-check"] or res["t2"]["needs"] != ["Bring"]:
        problems.append(f"Demo-T2's clash: {res['t2']}")
    p.js("document.getElementById('start-merge').click(); 1")
    wait(p, "!!document.getElementById('iter-clash-where')")
    res["resolve"] = p.js("({ where: document.getElementById('iter-clash-where').innerText.replace(/\\s+/g, ' '), runs: [...document.querySelectorAll('code')].map(c => c.textContent).find(t => t.startsWith('/tatty:')) })")
    if res["resolve"]["runs"] != "/tatty:iteration-merge" or "Demo's checkout" not in res["resolve"]["where"]:
        problems.append(f"Resolve with Claude: {res['resolve']}")
    p.js("featureFilter = 'all'; featureSearch = ''; location.hash = '#home'; renderHome(); 1")
    wait(p, "document.querySelectorAll('#page-home .it-sub').length === 3")
    res["table"] = p.js("""[...document.querySelectorAll('#page-home #feature-table tbody tr')].map(r => (r.classList.contains('it-sub') ? '  ' : '') + r.dataset.name)""")
    at = res["table"].index("Demo") if "Demo" in res["table"] else -1
    if at < 0 or res["table"][at + 1:at + 4] != ["  Demo-B1", "  Demo-T1", "  Demo-T2"]:
        problems.append(f"Features table: {res['table']}")
    res["pageErrors"] = p.js("window.__errs.slice()")
    if res["pageErrors"]:
        problems.append(f"page errors: {res['pageErrors']}")
    p.js("api = window.__real.api; featureCache.clear(); 1")
    res["problems"] = problems
    return res


def check_actions(p):
    """The section list of a feature's page (sectionList and the attention strip), drawn from stand-in features
    with the page's api() stood in for (nothing is started): a fresh feature (a Start button per section, the
    Start panel and what it sends, the plan's lite choice, Quick start), a revised plan (the units it may affect
    with Reopen and Accept, Revise or start fresh), a running section, going back from Review and Merge, a blocked
    section, the attention strip (Decisions Needed, the break's Continue, Skip and Stop and the section choice
    that follows, the unit gate, Commit) and a finished feature."""
    res = {}
    install_section_helpers(p)
    p.js("""(() => {
      window.__real = { api: window.api }; window.__sent = [];
      window.api = async (path, body) => {
        if (['/api/start', '/api/section/revise', '/api/section/fresh', '/api/section/answer'].includes(path)) { window.__sent.push({ path, ...body }); return { ok: false, said: 'stand-in' }; }
        if (path === '/api/gate' && body.fresh) { window.__sent.push({ path, ...body }); return { ok: true, choice: body.choice, fresh: true, section: 'plan', stopped: { tag: 's1', name: 'Demo : Plan' } }; }
        if (path === '/api/gate') { window.__sent.push({ path, ...body }); return { ok: true, choice: body.choice, ask: body.choice !== 'stop', sections: (window.__list || []).filter(s => s.canStart) }; }
        if (path.startsWith('/api/branch')) return { repo: '', note: 'stand-in' };
        return window.__real.api(path, body);
      };
      window.__base = { name: 'Demo', folder: 'C:/f/Demo', project: 'C:/work/proj', projectFrom: 'chosen', stages: [], profile: null, merge: {}, review: {}, gate: null, unitGate: null, decide: null, validate: null,
                        sessions: [], toolbox: true, unitList: [], events: [], docList: [], notes: [], tasks: { done: 0, total: 0 }, units: { done: 0, total: 0 }, updated: Date.now() / 1000,
                        sections: [], suggested: '' };
      window.__draw = f => { document.querySelectorAll('.overview').forEach(n => n.remove()); const o = overview({ ...window.__base, ...f }); document.body.append(o); return o; };
      window.__bar = () => { const o = document.querySelector('.overview');
        return { rows: [...o.querySelectorAll('#sections .sec-row')].map(r => { const k = r.id.slice(4), b = r.querySelector('#start-' + k);
                   return k + ':' + r.className.replace('sec-row', '').trim() + (b ? ' [' + b.textContent + (b.disabled ? ' (disabled)' : '') + ']' : ''); }),
                 attention: (o.querySelector('#attention') || {}).innerText || null }; };
      window.__cancel = () => { document.querySelectorAll('.start-panel').forEach(pn => [...pn.querySelectorAll('button')].filter(b => b.textContent === 'Cancel').forEach(b => b.click())); };
      window.__pick = b => (({ path, name, section, step, variant }) => ({ path, name, section, step, variant }))(b);
      return 1; })()""")
    DOC = "{ file: 'Demo - Tech Plan.md', doc: 'Tech Plan', updated: Date.now() / 1000 - 3600, revision: 3 }"
    BD = "{ file: 'Demo - Task Breakdown.md', doc: 'Task Breakdown', updated: Date.now() / 1000 - 1800, revision: 2 }"
    STALE = "{ pair: 1, reason: 'The plan was revised after the breakdown was made', units: ['WU1', 'WU2'] }"
    panel = """(() => { const q = s => document.querySelector(s);
        return { title: (q('.start-panel .start-title') || {}).textContent || null, picker: !!q('.start-panel select[aria-label="Model"]'),
                 project: (q('.start-panel .project-line') || {}).textContent || null, idea: !!q('.start-panel textarea'), kinds: !!q('.start-panel .kind-toggle'),
                 running: (q('.start-panel code') || {}).textContent || null }; })()"""

    # fresh: nothing written, every section to start
    p.js("window.__sent = []; window.__draw({ sections: window.__secs({}, { explore: { quickOk: true } }), suggested: 'explore' }); 1")
    res["fresh"] = p.js("window.__bar()")
    res["size"] = p.js("""(() => { const b = document.querySelector('#start-explore'), r = b.getBoundingClientRect(), c = getComputedStyle(b);
                              return { height: Math.round(r.height), font: c.fontSize }; })()""")
    p.js("document.querySelector('#start-explore').click(); 1")
    res["startPanel"] = p.js(panel)
    p.js("document.querySelector('#start-session').click(); 1")
    wait(p, "window.__sent.length === 1")
    res["exploreSent"] = p.js("window.__pick(window.__sent[0])")
    p.js("window.__cancel(); 1")
    res["afterCancel"] = p.js("window.__bar()")
    p.js("document.querySelector('#plan-variant').value = 'lite'; document.querySelector('#start-plan').click(); 1")
    res["litePanel"] = p.js(panel)
    p.js("document.querySelector('#start-session').click(); 1")
    wait(p, "window.__sent.length === 2")
    res["liteSent"] = p.js("window.__pick(window.__sent[1])")
    p.js("window.__cancel(); document.querySelector('#quick-start').click(); 1")
    res["quickPanel"] = p.js(panel)
    p.js("document.querySelector('#start-session').click(); 1")
    wait(p, "window.__sent.length === 3")
    res["quickSent"] = p.js("window.__pick(window.__sent[2])")
    p.js("window.__cancel(); window.__draw({ sections: window.__secs({}), suggested: 'explore' }); 1")
    res["quickGone"] = p.js("!document.querySelector('#quick-start')")

    # a plan revised after its breakdown: the units it may affect, and Revise or start fresh
    revised = ("window.__sent = []; window.__draw({ suggested: 'build', sections: window.__secs({ explore: 'done', plan: 'done', breakdown: 'done', build: 'doing' }, "
               "{ plan: { docs: [" + DOC + "] }, breakdown: { docs: [" + BD + "], stale: [" + STALE + "] }%s }) }); 1")
    p.js(revised % "")
    res["revised"] = p.js("({ ...window.__bar(), flag: (document.querySelector('#sec-breakdown .sec-flag') || {}).textContent || null })")
    res["unitButtons"] = p.js("""[...document.querySelectorAll('[id^="unit-reopen-"], [id^="unit-accept-"]')].map(b => b.id)""")
    p.js("document.querySelector('#unit-reopen-WU1').click(); 1")
    wait(p, "window.__sent.length === 1")
    res["reopenSent"] = p.js("(({ path, name, unit, answer, revision }) => ({ path, name, unit, answer, revision }))(window.__sent[0])")
    res["planButton"] = p.js("document.querySelector('#start-plan').textContent")
    p.js("document.querySelector('#start-plan').click(); 1")
    res["backDialog"] = p.js("({ revise: !!document.querySelector('#plan-revise'), fresh: !!document.querySelector('#plan-fresh') })")
    p.js("document.querySelector('#plan-revise').click(); 1")
    wait(p, "window.__sent.length === 2")
    p.js("document.querySelector('#plan-fresh').click(); 1")
    wait(p, "window.__sent.length === 3")
    res["reviseSent"] = p.js("window.__sent.slice(1).map(b => ({ path: b.path, name: b.name }))")

    # a session is going on the build
    p.js(revised % ", build: { canStart: false, running: { tag: 's-act', name: 'Demo : Build' } }")
    res["running"] = p.js("""(() => { const a = document.querySelector('#sec-build .sec-acts a');
                            return { ...window.__bar(), chip: (document.querySelector('#sec-build .sec-run') || {}).textContent || null,
                              link: a ? a.textContent : null, href: a ? a.getAttribute('href') : null,
                              others: [...document.querySelectorAll('#sections [id^="start-"]')].filter(b => b.id !== 'start-build').map(b => b.id + (b.disabled ? ' (disabled)' : '')) }; })()""")

    # Review under way, then merged
    rm = ("window.__draw({ suggested: 'review', review: { phase: 'decide', total: 3, decided: 1, doc: 'Demo - Review Suggestions.md' }, merge: %s,"
          " sections: window.__secs({ explore: 'done', plan: 'done', breakdown: 'done', build: 'done', review: '%s'%s }, { plan: { docs: [" + DOC + "] } }) }); 1")
    p.js(rm % ("{ branch: 'feature/x' }", "doing", ""))
    res["reviewMerge"] = p.js("""({ ...window.__bar(), chips: [...document.querySelectorAll('#sec-review .chip')].map(c => c.textContent + ':' + c.className),
                                 back: [...document.querySelectorAll('#sections [id^="back-"]')].map(b => b.id + ':' + b.textContent) })""")
    p.js("document.querySelector('#back-review').click(); 1")
    res["backFromReview"] = p.js("({ revise: !!document.querySelector('#plan-revise'), fresh: !!document.querySelector('#plan-fresh') })")
    p.js(rm % ("{ branch: 'feature/x', state: 'merged' }", "done", ", merge: 'done'"))
    res["merged"] = p.js("""({ ...window.__bar(), back: [...document.querySelectorAll('#sections [id^="back-"]')].map(b => b.id),
                              revise: !!document.querySelector('#plan-revise'), startPlan: !!document.querySelector('#start-plan'),
                              note: (document.querySelector('#sec-merge .sec-why') || {}).textContent || null })""")

    # a section that can't start yet, and the one that supplies what it needs
    p.js("""window.__draw({ sections: window.__secs({ explore: 'done', plan: 'done', breakdown: 'done', build: 'todo', review: 'blocked' },
        { review: { missing: 'Review needs commits on the feature branch', supplies: 'build' } }) }); 1""")
    res["blocked"] = p.js("""({ ...window.__bar(), text: document.querySelector('#sec-review').innerText.replace(/\\s+/g, ' ').trim(),
                              supplied: [...document.querySelectorAll('#sec-review .sec-body button')].map(b => b.textContent) })""")

    # the attention strip
    building = "sections: window.__secs({ explore: 'done', plan: 'done', breakdown: 'done', build: 'doing' }), suggested: 'build'"
    p.js("window.__sent = []; window.__draw({ " + building + ", decide: { open: 2, apply: 0, kinds: ['challenge'] } }); 1")
    res["decide"] = p.js("""(() => { const a = document.querySelector('#attention #decide-waiting');
                            return { ...window.__bar(), text: a ? a.textContent : null, href: a ? a.getAttribute('href') : null }; })()""")
    p.js("window.__draw({ " + building + ", gate: { label: 'Scope', skippable: true, why: '', answer: '' } }); 1")
    res["gate"] = p.js("""({ continue: !!document.querySelector('#gate-continue'), skip: !!document.querySelector('#gate-skip'), stop: !!document.querySelector('#gate-stop'),
                            skipDisabled: document.querySelector('#gate-skip').disabled, text: document.querySelector('#attention').innerText.replace(/\\s+/g, ' ').trim() })""")
    p.js("document.querySelector('#gate-continue').click(); 1")
    wait(p, "typeof sectionAsk !== 'undefined' && !!sectionAsk && sectionAsk.name === 'Demo'")
    res["gateSent"] = p.js("(({ path, name, choice }) => ({ path, name, choice }))(window.__sent[0])")
    p.js("window.__draw({ " + building + " }); 1")
    wait(p, "!!document.querySelector('#section-ask')")
    res["sectionAsk"] = p.js("[...document.querySelectorAll('#section-ask button')].map(b => b.textContent + (b.className ? ' [' + b.className + ']' : ''))")
    p.js("document.querySelector('#section-ask button').click(); 1")
    res["askClicked"] = p.js("({ panel: !!document.querySelector('.start-panel'), title: (document.querySelector('.start-panel .start-title') || {}).textContent || null })")
    p.js("document.querySelector('#start-session').click(); 1")
    wait(p, "window.__sent.length === 2")
    res["askSent"] = p.js("window.__pick(window.__sent[1])")
    p.js("window.__cancel(); window.__draw({ " + building + ", gate: { label: 'Review', skippable: false, why: 'Review is needed', answer: '' } }); 1")
    res["gateHeld"] = p.js("({ skipDisabled: document.querySelector('#gate-skip').disabled, why: (document.querySelector('#gate-why') || {}).textContent || null })")
    # the break with a session open: Continue in new session second, and how worn the session is (usage.js sessionMeter)
    res["noFreshWithoutSession"] = p.js("!document.querySelector('#gate-continue-new') && !document.querySelector('#gate-session')")
    fresh_bad = []
    def fresh_need(ok, what):
        if not ok:
            fresh_bad.append(what)
    sess = ("sessions: [{ tag: 's1', name: 'Demo : Plan', status: 'running', section: 'plan', started: Date.now() / 1000 - %d, usage: { input: 1000, output: 2000, "
            "cacheRead: 100000, cacheWrite: 5000, costUsd: 4.2, model: 'm', context: { tokens: %d, window: 100000 } } }]")
    brk = "gate: { label: 'Scope', skippable: true, why: '', answer: '' }"
    read = """(() => { const m = document.querySelector('#gate-session'), n = document.querySelector('#gate-continue-new');
        return { ids: [...document.querySelectorAll('#attention .sec-attn-line button')].map(b => b.id), meter: m ? m.innerText : null, level: m ? m.dataset.level : null,
                 parts: m ? [...m.querySelectorAll('.gate-meter-part')].map(x => x.className.replace('gate-meter-part', '').trim() || 'ok') : null,
                 newPulse: n ? n.classList.contains('gate-pulse') : null, contPulse: document.querySelector('#gate-continue').classList.contains('gate-pulse') }; })()"""
    p.js("window.__draw({ " + building + ", " + sess % (600, 30000) + ", " + brk + " }); 1")
    res["freshFine"] = p.js(read)
    p.js("window.__draw({ " + building + ", " + sess % (7500, 75000) + ", " + brk + " }); 1")
    res["freshWorn"] = p.js(read)
    p.js("window.__draw({ " + building + ", " + sess % (12000, 93000) + ", " + brk + " }); 1")
    res["freshLong"] = p.js(read)
    fresh_need(res["freshFine"]["ids"] == ["gate-continue", "gate-continue-new", "gate-skip", "gate-stop"], "Continue in new session is not second")
    fresh_need(res["freshFine"]["level"] == "0" and not res["freshFine"]["newPulse"] and res["freshFine"]["contPulse"], "a fresh session should leave Continue the main button")
    fresh_need(res["freshWorn"]["level"] == "1" and res["freshWorn"]["newPulse"] and not res["freshWorn"]["contPulse"], "a worn session should lift Continue in new session")
    fresh_need(res["freshLong"]["level"] == "2" and "bad" in res["freshLong"]["parts"], "a long session should read red")
    # pressing it: the answer says fresh, and the section's Start panel opens, whose Start says handoff
    p.js("window.__sent = []; window.__draw({ sections: window.__secs({ explore: 'done' }), suggested: 'plan', " + sess % (7500, 75000) + ", " + brk + " }); 1")
    p.js("document.querySelector('#gate-continue-new').click(); 1")
    wait(p, "!!document.querySelector('.start-panel #start-session')")
    p.js("document.querySelector('#start-session').click(); 1")
    wait(p, "window.__sent.length === 2")
    res["freshSent"] = p.js("window.__sent.map(b => ({ path: b.path, choice: b.choice, fresh: b.fresh, section: b.section, handoff: b.handoff }))")
    fresh_need(res["freshSent"][0].get("fresh") is True and res["freshSent"][1].get("handoff") is True and res["freshSent"][1].get("section") == "plan",
         "Continue in new session did not go on to a Start with handoff")
    p.js("window.__cancel(); window.__draw({ " + building + ", unitGate: { unit: 'WU1', outcome: 'The first unit', next: 'WU2', committed: '' } }); 1")
    res["unitGate"] = p.js("({ buttons: [...document.querySelectorAll('#unit-gate button')].map(b => b.textContent), text: document.querySelector('#unit-gate p').innerText })")
    p.js("window.__draw({ sections: window.__secs({ explore: 'done', plan: 'done', breakdown: 'done', build: 'done' }), suggested: 'review' }); 1")
    res["commit"] = p.js("({ ...window.__bar(), slot: !!document.querySelector('#commit-slot') })")

    # nothing left to do
    p.js("window.__draw({ merge: { state: 'merged' }, sections: window.__secs({ explore: 'done', plan: 'done', breakdown: 'done', build: 'done', review: 'done', merge: 'done' }) }); 1")
    res["complete"] = p.js("({ ...window.__bar(), merged: ((document.querySelector('.ag-eyebrow .ag-okchip') || {}).textContent) || null, calm: (document.querySelector('.ag-calm:not([hidden])') || {}).innerText || null })")

    # the list grouped by what can be done now, the card shown for a row, the card turned over to its documents,
    # a document's menu (and Start from it, which shows that section's card first), and the Needs-you count
    PLAN = "{ file: 'Demo - Tech Plan.md', doc: 'Tech Plan', updated: Date.now() / 1000 - 3600, revision: 3 }"
    p.js("overviewPick.clear(); overviewFlip.clear(); window.__sent = []; window.__draw({ suggested: 'build', decide: { open: 2, apply: 0, kinds: ['challenge'] }, docList: [" + PLAN + ", " + BD + "], "
         "sections: window.__secs({ explore: 'done', plan: 'done', breakdown: 'done', build: 'doing', review: 'blocked' }, "
         "{ plan: { docs: [" + PLAN + "] }, breakdown: { docs: [" + BD + "], stale: [" + STALE + "] }, review: { missing: 'Needs commits', supplies: 'build' } }) }); 1")
    shown = "(document.querySelector('#sections > [data-key]:not([hidden])') || { dataset: {} }).dataset.key || null"
    res["list"] = p.js("""({ groups: [...document.querySelectorAll('.overview .ag-grp')].map(g => g.querySelector('.ag-grp-h').firstChild.textContent + ': ' + [...g.querySelectorAll('.ag-row')].map(r => r.dataset.key).join(',')),
                            shown: """ + shown + """, on: (document.querySelector('.ag-row.on') || { dataset: {} }).dataset.key || null,
                            cards: document.querySelectorAll('#sections > .sec-row').length, hidden: document.querySelectorAll('#sections > .sec-row[hidden]').length,
                            needs: document.querySelector('.ag-needs-n').textContent, banner: !document.querySelector('.ag-needs').hidden,
                            needsTags: [...document.querySelectorAll('#attention [data-label]')].map(n => n.dataset.label) })""")
    p.js("document.querySelector('.ag-row[data-key=\"breakdown\"]').click(); 1")
    res["picked"] = p.js("({ shown: " + shown + ", on: document.querySelector('.ag-row.on').dataset.key, chips: [...document.querySelectorAll('#sec-breakdown .ag-dchip b')].map(b => b.textContent) })")
    p.js("document.querySelector('#sec-breakdown .ag-flipbtn').click(); 1")
    res["flipped"] = p.js("""(() => { const c = document.querySelector('#sec-breakdown');
        return { on: c.querySelector('.ag-flip').classList.contains('on'), frontInert: c.querySelector('.ag-front').inert,
                 reads: [...c.querySelectorAll('.ag-back .ag-docs')].map(d => [...d.querySelectorAll('.ag-doc-link b')].map(b => b.textContent).join(',')),
                 from: (c.querySelector('.ag-back .ag-doc-link small') || {}).textContent || '' }; })()""")
    p.js("document.querySelector('#sec-breakdown .ag-back .ag-flipbtn').click(); 1")
    res["flippedBack"] = p.js("!document.querySelector('#sec-breakdown .ag-flip').classList.contains('on')")
    p.js("document.querySelector('.ag-row[data-key=\"plan\"]').click(); document.querySelector('#sec-plan .ag-dchip .ag-doc-more').click(); 1")
    wait(p, "!!document.querySelector('.linkmenu')")
    res["docMenu"] = p.js("[...document.querySelectorAll('.linkmenu .linkmenu-item')].map(b => b.textContent + (b.disabled ? ' (disabled)' : ''))")
    p.js("[...document.querySelectorAll('.linkmenu .linkmenu-item')].find(b => b.textContent.startsWith('Start Task Breakdown')).click(); 1")
    res["startFromDoc"] = p.js("({ shown: " + shown + ", panel: !!document.querySelector('#sec-breakdown .start-panel') })")
    p.js("window.__cancel(); 1")

    p.js("window.api = window.__real.api; document.querySelectorAll('.overview').forEach(n => n.remove()); 1")

    # what the walk above must have shown; a failed one is listed and the run exits 1
    sec_keys = ["explore", "debug", "plan", "breakdown", "build", "review", "merge"]
    fresh = res["fresh"]["rows"]
    problems = list(fresh_bad)
    for k in sec_keys:
        if not any(r.startswith(k + ":") and "[" in r for r in fresh):
            problems.append("fresh: no Start button on the " + k + " row")
    if len(fresh) != len(sec_keys):
        problems.append("fresh: %d section rows, expected %d" % (len(fresh), len(sec_keys)))
    if res["exploreSent"].get("section") != "explore":
        problems.append("the explore Start sent section %r, not 'explore'" % res["exploreSent"].get("section"))
    for want in ("unit-reopen-WU1", "unit-accept-WU1"):
        if want not in res["unitButtons"]:
            problems.append("the revised plan has no #" + want + " (buttons: %r)" % res["unitButtons"])
    # the list and the card (overview.js)
    if res["list"]["cards"] != len(sec_keys) or res["list"]["hidden"] != len(sec_keys) - 1:
        problems.append("expected every section's card in the page and one shown: %r" % res["list"])
    if res["list"]["shown"] != "plan" or res["list"]["needs"] != "1":
        problems.append("with decisions open, Plan should be picked and one thing need you: %r" % res["list"])
    if res["picked"]["shown"] != "breakdown":
        problems.append("a row's click didn't show its card: %r" % res["picked"])
    if not res["flipped"]["on"] or not res["flippedBack"]:
        problems.append("the card didn't turn over and back: %r" % res["flipped"])
    if not any(x.startswith("Start Task Breakdown") for x in res["docMenu"]) or "Copy path" not in res["docMenu"]:
        problems.append("the plan's menu lacks Copy path or Start Task Breakdown: %r" % res["docMenu"])
    if res["startFromDoc"] != {"shown": "breakdown", "panel": True}:
        problems.append("Start from a document didn't open the section's panel on its card: %r" % res["startFromDoc"])
    res["problems"] = problems
    return res


def check_intake(p):
    """The box on the Engineering home (intake.js), with the page's api() stood in for (nothing is made): it is on the
    Engineering mode's home and not on Design's; the first message makes a chat and says it; the card shows what Tatty
    understood (title, summary, done when, the project, the branch it proposes, the model) with no slider and no Feature or
    Bug choice; Create and open sends what the card shows and opens the new feature's page (no session tab); and a task
    that looks like a bug carries the hint to start with Debug."""
    res = {}
    p.js("""(() => {
      window.__real = { api: window.api }; window.__sent = []; window.__chat = null;
      window.__task = { title: 'Retry button on the upload dialog', summary: 'Show Retry when an upload fails.', acceptance: ['The dialog shows Retry', 'Retry uploads again'],
                        kind: 'feature', unknowns: [] };
      window.__info = { project: 'C:/work/proj', projects: [], nextId: 'TAT-0007', toolbox: true };
      window.api = async (path, body) => {
        if (path === '/api/intake/info') return window.__info;
        if (path === '/api/chat/new') { window.__sent.push(['new', body]); window.__chat = { id: 'c-0000abcd', kind: 'intake', title: 'New task', project: body.project, feature: '', messages: [], task: null, cost: 0, busy: false, step: '' }; return window.__chat; }
        if (path === '/api/chat/say') { window.__sent.push(['say', body]); window.__chat.messages.push({ role: 'you', text: body.text, ts: 1 }, { role: 'claude', text: 'So you want a Retry button. Is that right?', ts: 2, steps: [] }); window.__chat.task = window.__task; return window.__chat; }
        if (path.startsWith('/api/chat?id=')) return window.__chat;
        if (path === '/api/chat/close') { window.__sent.push(['close', body]); return { ok: true }; }
        if (path.startsWith('/api/intake/branch')) return { repo: 'C:/work/proj', branch: 'feature/TAT-0007-retry-button', base: 'main' };
        if (path === '/api/intake/start') { window.__sent.push(['start', body]); return { ok: true, feature: 'TAT-0007', link: '#feature/TAT-0007' }; }
        return window.__real.api(path, body);
      };
      window.__type = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
      window.__reset = () => { sessionStorage.removeItem('tt-intake-chat'); intakeBox = null; window.__chat = null; window.__sent = []; };
      window.__card = () => { const c = document.querySelector('.intake-card'); if (!c) return null; return { go: c.querySelector('.intake-buttons .primary').disabled }; };
      window.__reset(); return 1; })()""")
    show = "applyMode('engineering'); renderModeHome(document.querySelector('#page-mode')); 1"
    p.js("setInstalledModes(['engineering', 'design', 'production']); applyMode('engineering'); location.hash = '#mode'; 1")
    wait(p, "document.querySelector('#page-mode').classList.contains('on') && !!document.querySelector('#page-mode .intake-text')")
    res["box"] = p.js("""({ heading: document.querySelector('.intake h3').textContent, where: document.querySelector('.intake-where').textContent,
                           beforeTiles: !!document.querySelector('.intake ~ .mode-tiles'), cards: document.querySelectorAll('.intake-card').length })""")
    p.js("applyMode('design'); renderModeHome(document.querySelector('#page-mode')); 1")
    res["designHasNone"] = p.js("!document.querySelector('#page-mode .intake')")
    p.js(show)
    wait(p, "!!document.querySelector('#page-mode .intake-text')")

    # the first message: a chat is made and the message said; Tatty answers, and its understanding is the card
    p.js("window.__type(document.querySelector('.intake-text'), 'add a Retry button to the upload failed dialog'); document.querySelector('.intake-form').requestSubmit(); 1")
    wait(p, "!!document.querySelector('.intake-card') && !!document.querySelector('.intake-branch') && document.querySelector('.intake-branch').value")
    res["sent"] = p.js("window.__sent.map(s => s[0] + ':' + (s[1].kind || s[1].text))")
    res["card"] = p.js("""(() => { const c = document.querySelector('.intake-card'); return { title: c.querySelector('.intake-title').value,
        summary: c.querySelector('.intake-summary').value, done: c.querySelector('.intake-done').value.split('\\n'),
        project: (c.querySelector('.intake-where-card code') || {}).textContent || null, branch: c.querySelector('.intake-branch').value,
        model: !!c.querySelector('select[aria-label="Model"]'), ...window.__card() }; })()""")
    res["noSlider"] = p.js("!document.querySelector('.intake-slider') && !document.querySelector('.intake-tick') && !document.querySelector('input[name=intake-kind]')")
    res["chat"] = p.js("({ messages: document.querySelectorAll('.intake .chat-msg').length, tab: !!document.querySelector('.wtab[data-chat]') })")

    # Create and open: what the card shows is what is sent, and the new feature's page opens
    p.js("window.__type(document.querySelector('.intake-title'), 'Retry button'); document.querySelector('.intake-buttons .primary').click(); 1")
    wait(p, "window.__sent.some(s => s[0] === 'start')")
    res["start"] = p.js("(({ chat, title, summary, acceptance, project, branchName, isolate, model, effort }) => ({ chat, title, summary, acceptance, project, branchName, isolate, model, effort }))(window.__sent.find(s => s[0] === 'start')[1])")
    wait(p, "location.hash.startsWith('#feature/')")
    res["opened"] = p.js("decodeURIComponent(location.hash)")
    res["noTab"] = p.js("!document.querySelector('.wtab[data-tag]')")

    # a task that looks like a bug: the card says to start with Debug
    p.js("window.__task.kind = 'bug'; window.__reset(); location.hash = '#mode'; 1")
    p.js(show)
    wait(p, "!!document.querySelector('#page-mode .intake-text')")
    p.js("window.__type(document.querySelector('.intake-text'), 'again'); document.querySelector('.intake-form').requestSubmit(); 1")
    wait(p, "!!document.querySelector('.intake-card')")
    res["debugHint"] = p.js("(document.querySelector('.intake-hint') || {}).textContent || null")

    p.js("window.api = window.__real.api; window.__reset(); applyMode('engineering'); location.hash = '#home'; 1")
    return res


def check_review(p):
    """The review step's Start panel (review.js), drawn with the page's api() stood in for: it asks which
    repo and branch rather than showing the project line, the command has no "[branch]" in it, Start is held
    until there is a repo, and what Start sends carries the repo, branch and base. Nothing is started."""
    res = {}
    install_section_helpers(p)
    p.js("""window.__real = { api: window.api }; window.__sent = [];
            window.api = async (path, body) => {
              if (path.startsWith('/api/review')) return path.includes('repo=') && path.includes('nowhere')
                ? { repo: '', note: "That folder isn't in a git repository.", project: 'C:/work/proj' }
                : { repo: 'C:/work/other', default: 'C:/work/other', project: 'C:/work/proj', current: 'main', branch: 'feature/x' };
              if (path === '/api/start') { window.__sent.push(body); return { ok: false, said: 'stand-in' }; }
              return window.__real.api(path, body);
            };
            window.__f = { name: 'Demo', project: 'C:/work/proj', projectFrom: 'chosen', sections: window.__secs({ build: 'done' }) };
            document.querySelector('.start-panel') && document.querySelector('.start-panel').remove();
            document.body.append(startPanel(window.__f, 'review', () => {}, { step: 'tatty:review' })); 1""")
    wait(p, "(document.querySelector('#review-branch') || {}).value === 'feature/x'")
    res["panel"] = p.js("""({ text: document.querySelector('.start-panel').innerText.replace(/\\s+/g, ' ').trim(),
                             projectLine: !!document.querySelector('.start-panel .project-line:not(#review-repo)'),
                             preview: document.querySelector('.start-panel code:last-of-type') && [...document.querySelectorAll('.start-panel code')].pop().textContent,
                             startDisabled: [...document.querySelectorAll('.start-panel button.primary')].pop().disabled })""")
    p.js("(() => { const i = document.querySelector('#review-against'); i.value = 'main'; i.dispatchEvent(new Event('input', { bubbles: true })); })()")
    res["withBase"] = p.js("[...document.querySelectorAll('.start-panel code')].pop().textContent")
    p.js("(() => { const i = document.querySelector('#review-branch'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); })()")
    res["noBranch"] = p.js("[...document.querySelectorAll('.start-panel code')].pop().textContent")
    p.js("(() => { const i = document.querySelector('#review-branch'); i.value = 'feature/x'; i.dispatchEvent(new Event('input', { bubbles: true })); })()")
    p.js("[...document.querySelectorAll('.start-panel button.primary')].pop().click(); 1")
    wait(p, "window.__sent.length > 0")
    res["sent"] = p.js("window.__sent[0]")
    # a folder that isn't a repo holds Start back
    p.js("""window.pickFolder = async () => 'C:/nowhere'; document.querySelector('#review-change').click(); 1""")
    wait(p, "document.querySelector('#review-repo').innerText.includes(\"isn't in a git repository\")")
    res["notARepo"] = p.js("""({ line: document.querySelector('#review-repo').innerText.replace(/\\s+/g, ' ').trim(),
                               startDisabled: [...document.querySelectorAll('.start-panel button.primary')].pop().disabled })""")
    p.js("window.api = window.__real.api; document.querySelector('.start-panel').remove(); 1")
    return res


def check_commit(p):
    """The Commit page and its card (commit.js), drawn with the page's api() and confirm() stood in for:
    the workflow's files ticked and the rest apart, a secret-looking file left out of "everything", the
    suggested message, the counts on the buttons, what each button sends, and the wrong-branch hold.
    Nothing is committed."""
    res = {}
    install_section_helpers(p)
    p.js("""window.__real = { api: window.api, confirm: window.confirm }; window.__sent = []; window.__asked = []; window.__skips = [];
            window.__info = { repo: 'C:/work/repo', branch: 'feature/x', current: 'feature/x', conflicts: [], truncated: false, mentioned: 2,
              message: 'feat: do the thing [ABC-1]\\n\\n- Add the widget',
              files: [
                { path: 'docs/a.md', state: 'new', staged: false, bytes: 1, secret: false, large: false, workflow: true, units: ['WU1'], external: false },
                { path: 'src/widget.py', state: 'modified', staged: false, bytes: 1, secret: false, large: false, workflow: true, units: ['WU1', 'WU2'], external: false },
                { path: '.env', state: 'new', staged: false, bytes: 1, secret: true, large: false, workflow: false },
                { path: 'old.txt', state: 'deleted', staged: true, bytes: 0, secret: false, large: false, workflow: false },
                { path: 'other.txt', state: 'new', staged: false, bytes: 1, secret: false, large: false, workflow: false, units: [], external: true }] };
            window.api = async (path, body) => {
              if (path.startsWith('/api/commit?')) return window.__info;
              if (path.startsWith('/api/commit/diff?')) {
                const ext = path.includes('other.txt');
                return { path: decodeURIComponent(path.split('path=')[1]), state: 'modified', binary: false, large: false, folder: false, cut: false,
                  hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 2, lines: ['-old line', '+new line', '+another'] }],
                  units: ext ? [] : ['WU1', 'WU2'], edits: ext ? [] : [{ task: 'T03', agent: 'coder', ts: 1 }], external: ext };
              }
              if (path === '/api/skip') { window.__skips.push(body); return { ok: true }; }
              if (path === '/api/commit') { window.__sent.push(body); return { ok: true, commit: 'abc1234', subject: 'feat: do the thing', files: 3, repo: 'C:/work/repo' }; }
              return window.__real.api(path, body);
            };
            window.confirm = m => { window.__asked.push(m); return true; };
            window.__f = { name: 'Demo', merge: { branch: 'feature/x' }, sections: window.__secs({ explore: 'done', plan: 'done', breakdown: 'done', build: 'done', review: 'doing' }) };
            document.querySelector('#commit-host') && document.querySelector('#commit-host').remove();
            (() => { const h = document.createElement('div'); h.id = 'commit-host'; document.body.append(h);
              const st = document.createElement('div'); st.className = 'stand primary'; st.textContent = 'Review the branch: it is reviewed, you decide what to change.';
              h.append(st, commitCard(window.__f)); })();
            1""")
    wait(p, "!!document.querySelector('#commit-card')")
    res["card"] = p.js("""({ text: document.querySelector('#commit-card').innerText.replace(/\\s+/g, ' ').trim(),
                            href: document.querySelector('#commit-open').getAttribute('href'),
                            reviewNote: !!document.querySelector('.review-needs-commit') })""")
    # with Build not done and Review not doing, the card is not drawn
    res["cardHidden"] = p.js("(() => { const c = commitCard({ ...window.__f, sections: window.__secs({}) }); window.__secs({ explore: 'done', plan: 'done', breakdown: 'done', build: 'done', review: 'doing' }); return c ? (c.innerText || 'drawn') : 'none'; })()")
    p.js("""(() => { const m = document.createElement('div'); m.id = 'commit-main'; document.body.append(m); commitPage(window.__f, m); })(); 1""")
    wait(p, "!!document.querySelector('#commit-message')")
    res["page"] = p.js("""({ sections: [...document.querySelectorAll('.commit-section h4')].map(h => h.textContent),
                            ticked: [...document.querySelectorAll('.crow input')].filter(i => i.checked).map(i => i.closest('.crow').dataset.path),
                            secret: document.querySelector('.crow[data-path=".env"]').innerText.replace(/\\s+/g, ' ').trim(),
                            staged: document.querySelector('.crow[data-path="old.txt"]').innerText.replace(/\\s+/g, ' ').trim(),
                            message: document.querySelector('#commit-message').value,
                            selected: document.querySelector('#commit-selected').textContent, all: document.querySelector('#commit-all').textContent })""")
    res["units"] = p.js("""[...document.querySelectorAll('.crow')].map(r => r.dataset.path + ':' + [...r.querySelectorAll('.unit-chip')].map(c => c.textContent).join('+') + (r.classList.contains('ext') ? ':external' : ''))""")
    p.js("document.querySelector('.crow[data-path=\"src/widget.py\"] .cpath').click(); 1")
    wait(p, "!!document.querySelector('#commit-diff table.diff')")
    res["diffPane"] = p.js("""({ head: document.querySelector('#commit-diff .cd-head').innerText.replace(/\\s+/g, ' ').trim(),
                                who: document.querySelector('#commit-diff .cd-who').innerText.replace(/\\s+/g, ' ').trim(),
                                added: [...document.querySelectorAll('#commit-diff td.code.add')].map(td => td.textContent),
                                removed: [...document.querySelectorAll('#commit-diff td.code.del')].map(td => td.textContent),
                                open: [...document.querySelectorAll('.crow.open')].map(r => r.dataset.path),
                                ticked: [...document.querySelectorAll('.crow input')].filter(i => i.checked).length })""")
    p.js("document.querySelector('.crow[data-path=\"other.txt\"] .cpath').click(); 1")
    wait(p, "document.querySelector('#commit-diff .ext-note')")
    res["externalPane"] = p.js("document.querySelector('#commit-diff .cd-who').innerText.replace(/\\s+/g, ' ').trim()")
    p.js("(() => { const s = document.querySelector('#commit-filter'); s.value = 'ext'; s.dispatchEvent(new Event('change')); })()")
    res["filterExternal"] = p.js("[...document.querySelectorAll('.crow')].filter(r => !r.hidden).map(r => r.dataset.path)")
    p.js("(() => { const s = document.querySelector('#commit-filter'); s.value = 'u:WU2'; s.dispatchEvent(new Event('change')); })()")
    res["filterUnit"] = p.js("[...document.querySelectorAll('.crow')].filter(r => !r.hidden).map(r => r.dataset.path)")
    p.js("(() => { const s = document.querySelector('#commit-filter'); s.value = ''; s.dispatchEvent(new Event('change')); })()")
    res["filterOptions"] = p.js("[...document.querySelectorAll('#commit-filter option')].map(o => o.textContent)")
    p.js("(() => { const i = document.querySelector('.crow[data-path=\"docs/a.md\"] input'); i.checked = false; i.dispatchEvent(new Event('change', { bubbles: true })); })()")
    res["afterUntick"] = p.js("document.querySelector('#commit-selected').textContent")
    p.js("document.querySelector('#commit-selected').click(); 1")
    wait(p, "!!document.querySelector('#commit-done')")
    res["selectedSent"] = p.js("({ body: window.__sent[0], asked: window.__asked.length, done: document.querySelector('#commit-done').innerText.replace(/\\s+/g, ' ').trim() })")
    p.js("document.querySelector('#commit-more').click(); 1")
    wait(p, "!!document.querySelector('#commit-all')")
    p.js("document.querySelector('#commit-all').click(); 1")
    wait(p, "window.__sent.length > 1")
    res["allSent"] = p.js("({ body: window.__sent[1], asked: window.__asked })")
    p.js("window.__info.current = 'main'; document.querySelector('#commit-more') && document.querySelector('#commit-more').click(); commitPage(window.__f, document.querySelector('#commit-main')); 1")
    wait(p, "!!document.querySelector('#commit-wrong-branch')")
    res["wrongBranch"] = p.js("({ warn: document.querySelector('#commit-wrong-branch').innerText, selected: document.querySelector('#commit-selected').disabled, all: document.querySelector('#commit-all').disabled })")
    p.js("window.__info.current = 'feature/x'; commitPage(window.__f, document.querySelector('#commit-main')); 1")
    wait(p, "!!document.querySelector('#commit-skip')")
    p.js("document.querySelector('#commit-skip').click(); 1")
    wait(p, "window.__skips.length > 0")
    res["skipSent"] = p.js("({ body: window.__skips[0], asked: window.__asked.slice(-1)[0] })")
    p.js("location.hash = '#home'; 1")
    p.js("window.__info.files = []; window.__info.current = 'feature/x'; commitPage(window.__f, document.querySelector('#commit-main')); 1")
    wait(p, "!!document.querySelector('#commit-clean')")
    res["clean"] = p.js("document.querySelector('#commit-clean').innerText.replace(/\\s+/g, ' ').trim()")
    p.js("window.api = window.__real.api; window.confirm = window.__real.confirm; document.querySelector('#commit-host').remove(); document.querySelector('#commit-main').remove(); 1")
    return res


def check_mrs(p):
    """The Merge requests page (mrs.js), drawn with the page's api() stood in for: the inbox's three groups, rows, chips and
    the nav badge; one request's hero, tabs and Overview; the Files tab (picking lines, Comment, Ask Tatty and the chat's Add as
    comment button); the Discussion tab (Help me reply, Post reply); the Review tab (its drafts and the confirm sheet, with
    the exact text and where it lands); and the Motion switch. Nothing is sent anywhere. Prints what it found, with a list
    of `problems` (empty when every expectation held)."""
    res = {}
    p.js("""(() => { window.__errs = []; window.addEventListener('error', e => window.__errs.push(String(e.message))); window.addEventListener('unhandledrejection', e => window.__errs.push(String(e.reason && e.reason.stack || e.reason)));
            window.__real = { api: window.api, hash: location.hash }; window.__sent = [];
            const slim = (id, title, author, roles, asked, reasons, extra) => Object.assign({ id: String(id), key: 'gitlab-group_proj-' + id, url: '', title, author, draft: false,
              source: 's' + id, target: 'main', updated: '2026-11-0' + (id % 9 + 1) + 'T10:00:00Z', sha: 'x', notes: id, roles, asked, reviewers: [], conflicts: false, reasons,
              needsMe: asked, unread: reasons.length > 0, busy: false }, extra || {});
            window.__list = { groups: { needs: [slim(7, 'Add the widget', 'bob', ['reviewer'], true, ['new-commits']), slim(9, 'You are mentioned', 'dan', ['mentioned'], true, [])],
                mine: [slim(5, 'My own change', 'me', ['author'], false, [])], watching: [slim(8, 'Docs tidy', 'carol', ['assignee'], false, [], { draft: true })] },
              counts: { total: 4, needsMe: 2, unread: 1 }, kind: 'gitlab', host: 'gitlab.example.com', path: 'group/proj', repo: 'C:/work/repo', me: 'me', fetched: 1,
              unsupported: false, why: '', poll: 5, alerts: true, model: '', read: true };
            const note = (id, author, body) => ({ id, author, body, created: '2026-11-01T10:00:00Z', url: '' });
            window.__one = { mr: { provider: 'gitlab', kind: 'gitlab', id: '7', url: 'https://host.example/mr/7', title: 'Add the widget', description: 'Adds a **widget**.', state: 'opened',
                draft: false, author: 'bob', source: 'colleague', target: 'main', sha: 'abc', pipeline: { status: 'passed', url: '' }, assignees: [], labels: [], milestone: '',
                created: '2026-10-30T10:00:00Z', updated: '2026-11-02T10:00:00Z', commits: 2, reviewers: [{ name: 'me', state: 'pending', at: '' }], approvals: { have: 0, need: 1 },
                mergeable: { status: 'ok', reasons: [] }, checks: [], stats: { add: 3, del: 1, files: 2 },
                files: [{ path: 'src/widget.txt', status: 'modified', add: 2, del: 1 }, { path: 'docs/a.md', status: 'added', add: 1, del: 0 }],
                threads: [{ id: 'd1', url: '', path: 'src/widget.txt', line: 2, resolved: false, resolvable: true, outdated: false, hunk: '', notes: [note('n1', 'sam', 'Guard **null**.')] },
                          { id: 'd2', url: '', path: '', line: 0, resolved: false, resolvable: false, outdated: false, hunk: '', notes: [note('n2', 'sam', 'Overall fine.')] }] },
              why: '', state: { replies: {}, pending: [], review: null, chats: [] }, busy: [], step: {}, repo: 'C:/work/repo', kind: 'gitlab', roles: ['reviewer'], asked: true, snapshot: true, link: '' };
            let n = 0;
            const where = x => x.path ? x.path + ':' + (x.side === 'old' ? x.oldLine : x.line) : 'the conversation';
            window.api = async (path, body) => {
              if (path.startsWith('/api/mrs?')) return window.__list;
              if (path.startsWith('/api/mrs/one?')) return JSON.parse(JSON.stringify(window.__one));
              if (path.startsWith('/api/mrs/state?')) return { state: JSON.parse(JSON.stringify(window.__one.state)), busy: [], step: {} };
              if (path.startsWith('/api/mrs/diff?')) return { path: 'src/widget.txt', binary: false, cut: false, threads: ['d1'], hunks: [{ oldStart: 1, oldLines: 3, newStart: 1, newLines: 4, lines: [' a', '-b', '+B', ' c', '+d'] }] };
              if (path.startsWith('/api/chat?')) return { id: 'c-test', kind: 'mr', mr: 'gitlab-group_proj-7', feature: '', project: 'C:/work/repo', title: 'MR', busy: false, cost: 0, context: null,
                messages: [{ role: 'you', text: 'Any feedback?', ts: 1 }, { role: 'claude', ts: 2, text: 'One thing.\\n\\n```tatty-comment\\n{"path":"src/widget.txt","line":4,"body":"From the chat."}\\n```' }] };
              if (path === '/api/mrs/seen' || path === '/api/mrs/draft' || path === '/api/mrs/cancel') { window.__sent.push([path, body]); return { ok: true }; }
              if (path === '/api/mrs/recommend') { window.__sent.push([path, body]); return { ok: true }; }
              if (path === '/api/mrs/again') { window.__sent.push([path, body]); return { ok: true, threads: 1 }; }
              if (path === '/api/mrs/chat') { window.__sent.push([path, body]); return { chat: { id: 'c-test', kind: 'mr', mr: body.key, messages: [], busy: false }, reused: false }; }
              if (path === '/api/mrs/comment') {
                window.__sent.push([path, body]);
                if (body.op === 'add') window.__one.state.pending.push({ cid: 'p-' + (++n), path: body.path || '', line: body.line || 0, oldLine: body.oldLine || 0, side: body.side || 'new', severity: '', body: body.body, from: body.from || 'me', status: 'draft', hostId: '', edited: true });
                return { ok: true };
              }
              if (path === '/api/mrs/review') {
                window.__sent.push([path, body]);
                window.__one.state.review = { summary: 'Adds a widget.', risk: 'medium', depth: body.depth, model: 'sonnet', cost: 0.1, error: '', questions: ['Why d?'], findings: [] };
                window.__one.state.pending.push({ cid: 'p-r1', path: 'src/widget.txt', line: 2, oldLine: 0, side: 'new', severity: 'major', body: '**Capital B**\\n\\nNo reason given.', from: 'review', status: 'draft', hostId: '', edited: false });
                setTimeout(() => document.dispatchEvent(new CustomEvent('tt-event', { detail: { type: 'mrs', key: body.key, tid: 'review', done: true, ok: true } })), 300);  // (the server's word that the run ended)
                return { ok: true };
              }
              if (path === '/api/mrs/preview') {
                window.__sent.push([path, body]);
                const acts = body.items.map(i => { const x = window.__one.state.pending.find(q => q.cid === i.cid); return i.kind === 'comment' ? { type: 'comment', label: 'Comment', where: where(x), body: x.body }
                  : { type: i.kind, label: i.kind === 'reply' ? 'Reply' : 'Resolve', where: 'the thread on src/widget.txt:2', body: 'Thanks.', tid: i.tid, on: i.on }; });
                return { actions: acts, digest: 'dig123', host: 'gitlab', url: '' };
              }
              if (path === '/api/mrs/post') { window.__sent.push([path, body]); window.__posting = true; await new Promise(r => setTimeout(r, 800)); window.__posting = false; for (const i of body.items) { const x = window.__one.state.pending.find(q => q.cid === i.cid); if (x) x.status = 'posted'; } return { ok: true, results: body.items.map(i => ({ type: i.kind, ok: true, note: '' })) }; }
              return window.__real.api(path, body);
            };
            document.querySelector('#mrs-host') && document.querySelector('#mrs-host').remove();
            const h = document.createElement('div'); h.id = 'mrs-host'; document.body.append(h); window.renderMrs(h, '', ''); })(); 1""")
    wait(p, "document.querySelectorAll('#mrs-host .mrs-row').length >= 4")
    res["inbox"] = p.js("""({ head: document.querySelector('#mrs-host .mrs-head').innerText.replace(/\\s+/g, ' ').trim(),
                             groups: [...document.querySelectorAll('#mrs-host .mrs-group')].map(g => g.dataset.group + ': ' + g.querySelectorAll('.mrs-row').length),
                             first: document.querySelector('#mrs-host .mrs-group.needs .mrs-row').innerText.replace(/\\s+/g, ' ').trim(),
                             unread: document.querySelectorAll('#mrs-host .mrs-row.unread').length, needs: document.querySelectorAll('#mrs-host .mrs-row.needs').length,
                             href: document.querySelector('#mrs-host .mrs-row').getAttribute('href'),
                             draftChip: [...document.querySelectorAll('#mrs-host .mrs-group.watching .chip')].map(c => c.textContent) })""")
    res["motion"] = p.js("""({ still: document.querySelector('#mrs-host .mrs-page').classList.contains('still'), anim: getComputedStyle(document.querySelector('#mrs-host .mrs-row')).animationName })""")
    p.js("mrsPaintBadge(2); 1")
    res["badge"] = p.js("document.querySelector('.pnav a[data-page=mrs]').dataset.badge")
    # unsupported host
    p.js("window.__list0 = JSON.stringify(window.__list); 1")
    p.js("window.__list.unsupported = true; window.__list.why = 'Bitbucket isn\\'t supported yet.'; window.__list.groups = { needs: [], mine: [], watching: [] }; window.__list.counts = { total: 0, needsMe: 0, unread: 0 }; document.querySelector('#mrs-refresh').click(); 1")
    wait(p, "!!document.querySelector('#mrs-unsupported')")
    res["unsupported"] = p.js("document.querySelector('#mrs-unsupported').innerText.replace(/\\s+/g, ' ').trim()")
    # one request
    p.js("window.renderMrs(document.querySelector('#mrs-host'), 'gitlab-group_proj-7', 'overview'); 1")
    wait(p, "!!document.querySelector('#mrs-host .mr-hero')")
    res["hero"] = p.js("""({ title: document.querySelector('#mrs-host .mr-hero h2').innerText.replace(/\\s+/g, ' ').trim(), meta: document.querySelector('#mrs-host .mr-meta').innerText.replace(/\\s+/g, ' ').trim(),
                            signals: [...document.querySelectorAll('#mrs-host .mr-sig')].map(b => b.className.replace('mr-sig ', '').replace(' mr-hasPop', '')),
                            tabs: [...document.querySelectorAll('#mrs-host .mr-tabs button')].map(b => b.textContent), seen: window.__sent.some(x => x[0] === '/api/mrs/seen'),
                            people: document.querySelectorAll('#mrs-host .mr-people .mr-prow').length })""")
    # files: pick a line, comment on it
    p.js("document.querySelector('#mrs-host .mr-tabs button[data-tab=files]').click(); 1")
    wait(p, "!!document.querySelector('#mrs-host .mr-file')")
    p.js("document.querySelector('#mrs-host .mr-file').click(); 1")
    wait(p, "!!document.querySelector('#mrs-host table.diff')")
    p.js("""(() => { const tr = [...document.querySelectorAll('#mrs-host table.diff tr')].find(r => r.cells.length >= 4 && r.cells[2].textContent === '2'); tr.cells[2].click(); })()""")
    wait(p, "!document.querySelector('#mrs-pickbar').hidden")
    res["picked"] = p.js("""({ bar: document.querySelector('#mrs-pickbar').innerText.replace(/\\s+/g, ' ').trim(), selected: document.querySelectorAll('#mrs-host table.diff tr.mrs-sel').length,
                             buttons: [...document.querySelectorAll('#mrs-pickbar button')].map(b => b.textContent) })""")
    p.js("""(() => { const tr = [...document.querySelectorAll('#mrs-host table.diff tr')].find(r => r.cells.length >= 4 && r.cells[2].textContent === '4'); tr.cells[2].dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true })); })()""")
    res["range"] = p.js("({ selected: document.querySelectorAll('#mrs-host table.diff tr.mrs-sel').length, bar: document.querySelector('#mrs-pickbar').innerText.replace(/\\s+/g, ' ').trim() })")
    p.js("document.querySelector('#mrs-pick-comment').click(); 1")
    wait(p, "!!document.querySelector('#mrs-host .mrs-compose')")
    p.js("""(() => { const t = document.querySelector('#mrs-host .mrs-compose'); t.value = 'Why a capital B?'; })(); document.querySelector('#mrs-compose-save').click(); 1""")
    wait(p, "!!document.querySelector('#mrs-host tr.mrs-inline .mrs-pending')")
    res["comment"] = p.js("""({ sent: window.__sent.filter(x => x[0] === '/api/mrs/comment').map(x => [x[1].op, x[1].path, x[1].line, x[1].side, x[1].body]),
                              inline: document.querySelectorAll('#mrs-host tr.mrs-inline .mrs-pending').length, thread: document.querySelectorAll('#mrs-host tr.mrs-inline .mrs-thread-inline').length,
                              dashed: getComputedStyle(document.querySelector('#mrs-host .mrs-pending')).borderStyle })""")
    # ask Tatty, and the chat's Add as comment
    p.js("""(() => { const tr = [...document.querySelectorAll('#mrs-host table.diff tr')].find(r => r.cells.length >= 4 && r.cells[2].textContent === '2'); tr.cells[2].click(); })()""")
    wait(p, "!document.querySelector('#mrs-pickbar').hidden")
    p.js("document.querySelector('#mrs-pick-ask').click(); 1")
    wait(p, "!!document.querySelector('#mrs-host .mrs-ask .mrs-add-comment')")
    res["ask"] = p.js("""({ sent: window.__sent.filter(x => x[0] === '/api/mrs/chat').map(x => x[1].context), asking: document.querySelector('#mrs-host .mrs-detail').classList.contains('asking'),
                            button: document.querySelector('#mrs-host .mrs-add-comment').textContent, block: !!document.querySelector('#mrs-host .mrs-ask pre[data-lang=tatty-comment]') })""")
    p.js("document.querySelector('#mrs-host .mrs-add-comment').click(); 1")
    wait(p, "window.__sent.some(x => x[0] === '/api/mrs/comment' && x[1].from === 'chat')")
    res["added"] = p.js("({ sent: window.__sent.filter(x => x[0] === '/api/mrs/comment' && x[1].from === 'chat').map(x => [x[1].path, x[1].line, x[1].body]), button: document.querySelector('#mrs-host .mrs-add-comment').textContent })")
    # discussion
    p.js("document.querySelector('#mrs-host .mr-tabs button[data-tab=discussion]').click(); 1")
    wait(p, "!!document.querySelector('#mrs-host .mrs-thread')")
    p.js("document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mrs-help').click(); 1")
    wait(p, "window.__sent.some(x => x[0] === '/api/mrs/recommend')")
    p.js("""(() => { const t = document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mr-draft'); t.value = 'Thanks.'; })(); document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mrs-post-reply').click(); 1""")
    wait(p, "!!document.querySelector('.mrs-sheet')")
    res["replySheet"] = p.js("""({ text: document.querySelector('.mrs-sheet').innerText.replace(/\\s+/g, ' ').trim(), draftSaved: window.__sent.filter(x => x[0] === '/api/mrs/draft').map(x => x[1].text) })""")
    p.js("document.querySelector('#mrs-cancel').click(); 1")
    res["sheetCancelled"] = p.js("!document.querySelector('.mrs-sheet') && !window.__sent.some(x => x[0] === '/api/mrs/post')")
    # review (the tabs are kept while hidden: what is counted here is the Review tab's)
    p.js("document.querySelector('#mrs-host .mr-tabs button[data-tab=review]').click(); 1")
    wait(p, "!!document.querySelector('#mrs-review-quick')")
    p.js("document.querySelector('#mrs-review-quick').click(); 1")
    wait(p, "document.querySelectorAll('#mrs-host [data-panel=review] .mrs-pending').length >= 3")
    res["review"] = p.js("""({ sent: window.__sent.filter(x => x[0] === '/api/mrs/review').map(x => x[1].depth), summary: document.querySelector('#mrs-host .mrs-summary').innerText.replace(/\\s+/g, ' ').trim(),
                               drafts: document.querySelectorAll('#mrs-host [data-panel=review] .mrs-pending').length, ticked: document.querySelectorAll('#mrs-host [data-panel=review] .mrs-keep:checked').length,
                               send: document.querySelector('#mrs-send-review').textContent, tab: document.querySelector('#mrs-host .mr-tabs button.on').textContent })""")
    p.js("document.querySelector('#mrs-send-review').click(); 1")
    wait(p, "!!document.querySelector('.mrs-sheet')")
    res["sheet"] = p.js("""({ head: document.querySelector('.mrs-sheet h3').textContent, items: [...document.querySelectorAll('.mrs-send-item')].map(i => i.innerText.replace(/\\s+/g, ' ').trim()),
                             modal: document.querySelector('.mrs-sheet-back').getAttribute('aria-modal') })""")
    # Send closes the sheet at once: the post goes on behind it, under a toast, and the page is free meanwhile
    res["sendFree"] = p.js("""(() => { document.querySelector('#mrs-send').click(); return new Promise(r => setTimeout(() => r({ sheet: !!document.querySelector('.mrs-sheet'), posting: !!window.__posting,
        toast: ((document.querySelector('#toasts .mrs-toast.busy') || {}).innerText || '').replace(/\\s+/g, ' ').trim(), tabs: !document.querySelector('#mrs-host .mr-tabs button[data-tab=files]').disabled }), 150)); })()""")
    wait(p, "!!document.querySelector('#toasts .mrs-toast.ok')")
    res["sentToast"] = p.js("document.querySelector('#toasts .mrs-toast.ok').innerText.replace(/\\s+/g, ' ').trim()")
    res["posted"] = p.js("""({ sent: window.__sent.filter(x => x[0] === '/api/mrs/post').map(x => [x[1].confirm, x[1].items.map(i => i.kind)]),
                              left: document.querySelectorAll('#mrs-host [data-panel=review] .mrs-pending').length })""")
    # looking again at the comments the person made: the card offers the answered threads, runs only the ticked, shows each verdict with its reply box
    p.js("""(() => { const o = window.__one; o.mr.threads.push({ id: 'd3', url: '', path: 'src/widget.txt', line: 2, resolved: false, resolvable: true, outdated: false, hunk: '', sha: 'old',
              notes: [{ id: 'n3', author: 'me', body: 'Why capital B?', created: '', url: '' }, { id: 'n4', author: 'bob', body: 'On purpose.', created: '', url: '' }] });
            o.again = [{ tid: 'd3', path: 'src/widget.txt', line: 2, why: ['replied', 'changed'], base: 'old' }];
            o.state.rereview = { ts: 1, sha: 'abc', model: 'sonnet', cost: 0.05, error: '', results: [{ tid: 'd3', verdict: 'addressed', summary: 'Now deliberate.', reply: 'Thanks.', resolve: true, sha: 'abc', notes: 2 }] };
            o.state.replies = { d3: { text: 'Thanks.', edited: false } };
            document.querySelector('#mrs-refresh').click(); return 1; })()""")
    wait(p, "!!document.querySelector('#mrs-again')")
    res["again"] = p.js("""({ label: document.querySelector('#mrs-again').textContent, why: [...document.querySelectorAll('.mrs-again-row .chip')].map(c => c.textContent),
                            tab: document.querySelector('#mrs-host .mr-tabs button[data-tab=review]').textContent, verdict: document.querySelector('.mrs-again-card .chip').textContent,
                            reply: document.querySelector('.mrs-again-card textarea').value, resolveIsPrimary: document.querySelector('.mrs-again-resolve').classList.contains('primary') })""")
    res["againSpin"] = p.js("(() => { const b = document.querySelector('#mrs-again'); b.click(); return !!b.querySelector('.mr-spin') && b.disabled; })()")
    wait(p, "window.__sent.some(x => x[0] === '/api/mrs/again')")
    res["againSent"] = p.js("window.__sent.filter(x => x[0] === '/api/mrs/again').map(x => x[1].tids)")
    p.js("document.querySelector('.mrs-again-resolve').click(); 1")
    wait(p, "!!document.querySelector('.mrs-sheet')")
    p.js("document.querySelector('#mrs-cancel').click(); 1")
    # a request you opened: Work on it opens a session in the side column, with the branch's state over it
    def snap(name):  # TATTY_SHOTS=<folder>: a picture of the host, to look at
        folder = os.environ.get("TATTY_SHOTS")
        if not folder:
            return
        import base64
        os.makedirs(folder, exist_ok=True)
        p.call("Emulation.setDeviceMetricsOverride", width=1400, height=900, deviceScaleFactor=1, mobile=False)
        p.js("document.querySelector('#mrs-host').scrollIntoView(); 1")
        time.sleep(0.8)
        with open(os.path.join(folder, name), "wb") as fh:
            fh.write(base64.b64decode(p.call("Page.captureScreenshot", format="png").get("result", {}).get("data", "")))
    p.js("""(() => { window.confirm = () => true;
            const base = { branch: 'mine', target: 'main', repo: 'C:/work/repo', dir: 'C:/work/repo', current: 'mine', can: true, why: '', switch: false, behind: 0, onRemote: true, remote: 'origin' };
            window.__work = (extra) => Object.assign({}, base, extra);
            const api0 = window.api;
            window.api = async (path, body) => {
              if (path === '/api/mrs/work/chat') { window.__sent.push([path, body]); return { chat: { id: 'c-work', kind: 'mrwork', mr: body.key, branch: 'mine', messages: [], busy: false }, reused: false }; }
              if (path === '/api/mrs/work/push-preview') { window.__sent.push([path, body]); return { branch: 'mine', remote: 'origin', head: 'h1', digest: 'pd1', onRemote: true, commits: [{ sha: 'abc1234', subject: 'mine side' }] }; }
              if (path === '/api/mrs/work/push' || path === '/api/mrs/work/switch') { window.__sent.push([path, body]); return { ok: true }; }
              return api0(path, body); };
            window.__one.roles = ['author'];
            window.__one.work = window.__work({ state: { dirty: 1, conflicts: ['src/a.cs', 'src/b.cs'], merging: true, rebasing: false, error: '' }, unpushed: [{ sha: 'abc1234', subject: 'mine side' }] });
            document.querySelector('#mrs-refresh').click(); return 1; })()""")
    wait(p, "!!document.querySelector('#mrs-work-open')")
    res["workOpen"] = p.js("document.querySelector('#mrs-work-open').textContent")
    p.js("document.querySelector('#mrs-work-open').click(); 1")
    wait(p, "!!document.querySelector('#mrs-work-strip') && !!document.querySelector('#mrs-work .chat')")
    res["work"] = p.js("""({ tabs: [...document.querySelectorAll('.mrs-side-tabs button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')),
                            chips: [...document.querySelectorAll('.mrs-work-chips .chip')].map(c => c.textContent), files: document.querySelector('.mrs-work-files').textContent,
                            buttons: [...document.querySelectorAll('#mrs-work-strip button')].map(b => b.textContent + (b.disabled ? ' (off)' : '')),
                            asking: document.querySelector('#mrs-host .mrs-detail').classList.contains('asking'), chat: window.__sent.filter(x => x[0] === '/api/mrs/work/chat').length,
                            placeholder: document.querySelector('#mrs-work textarea').placeholder })""")
    p.js("document.querySelector('#mrs-work-resolve').click(); 1")
    res["workSaid"] = p.js("document.querySelector('#mrs-work textarea').value")
    snap("mrs-work-conflicts.png")
    p.js("""(() => { window.__one.work = window.__work({ state: { dirty: 0, conflicts: [], merging: false, rebasing: false, error: '' }, unpushed: [{ sha: 'abc1234', subject: 'mine side' }] });
            document.dispatchEvent(new CustomEvent('tt-event', { detail: { type: 'mrs', key: mrsView.key, work: true, done: true } })); return 1; })()""")
    wait(p, "!!document.querySelector('#mrs-work-push') && !document.querySelector('#mrs-work-push').disabled")
    res["workClean"] = p.js("""({ chips: [...document.querySelectorAll('.mrs-work-chips .chip')].map(c => c.textContent), push: document.querySelector('#mrs-work-push').textContent,
                              kept: document.querySelector('#mrs-work textarea').value.slice(0, 20), merge: !!document.querySelector('#mrs-work-merge-target') })""")
    p.js("document.querySelector('#mrs-work-push').click(); 1")
    wait(p, "!!document.querySelector('#mrs-push-go')")
    snap("mrs-work-push.png")
    res["pushSheet"] = p.js("document.querySelector('.mrs-sheet').innerText.replace(/\\s+/g, ' ').trim()")
    p.js("document.querySelector('#mrs-push-go').click(); 1")
    wait(p, "window.__sent.some(x => x[0] === '/api/mrs/work/push')")
    res["pushSent"] = p.js("window.__sent.filter(x => x[0] === '/api/mrs/work/push').map(x => x[1].confirm)")
    p.js("""(() => { window.__one.work = window.__work({ dir: '', current: 'main', can: false, why: 'The repository is on main, not on mine.', switch: true, state: null, unpushed: [] });
            document.dispatchEvent(new CustomEvent('tt-event', { detail: { type: 'mrs', key: mrsView.key, work: true } })); return 1; })()""")
    wait(p, "!!document.querySelector('#mrs-work-switch')")
    res["workSwitch"] = p.js("({ button: document.querySelector('#mrs-work-switch').textContent, why: document.querySelector('#mrs-work-why').textContent, push: !!document.querySelector('#mrs-work-push') })")
    snap("mrs-work-switch.png")
    p.js("document.querySelector('#mrs-work-switch').click(); 1")
    wait(p, "window.__sent.some(x => x[0] === '/api/mrs/work/switch')")
    # (a real click on Refresh takes the focus out of the session's box; a scripted one doesn't, and the page waits for typing to end)
    p.js("""(() => { window.__one.roles = ['reviewer']; window.__one.work = null; document.activeElement && document.activeElement.blur(); document.querySelector('#mrs-refresh').click(); return 1; })()""")
    wait(p, "!document.querySelector('#mrs-work-open') && !!document.querySelector('#mrs-ask-open')")
    res["workGone"] = p.js("({ open: !!document.querySelector('#mrs-work-open'), tab: !!document.querySelector('#mrs-side-work') })")
    res["workGoneWhy"] = p.js("({ work: mrsView.data.work, roles: mrsView.data.roles, tabs: [...document.querySelectorAll('.mrs-side-tabs button')].map(b => b.id), sent: window.__sent.slice(-4).map(x => x[0]) })")
    shots = os.environ.get("TATTY_SHOTS")
    if shots:  # pictures through the real route, with the stand-in api still in place: TATTY_SHOTS=<folder>
        import base64
        os.makedirs(shots, exist_ok=True)
        p.js("document.querySelector('#mrs-host').remove(); window.__list = JSON.parse(window.__list0); 1")
        p.call("Emulation.setDeviceMetricsOverride", width=1400, height=900, deviceScaleFactor=1, mobile=False)
        for theme in ("light", "dark"):
            p.js(f"document.documentElement.dataset.theme = '{theme}'; 1")
            for name, hash_, pre in (("inbox", "#mrs", ""), ("overview", "#mrs/gitlab-group_proj-7", ""), ("files", "#mrs/gitlab-group_proj-7/files", "document.querySelector('#page-mrs .mr-file') && document.querySelector('#page-mrs .mr-file').click();"),
                                     ("review", "#mrs/gitlab-group_proj-7/review", ""), ("settings", "#settings", "")):
                p.js(f"location.hash = '#home'; 1"); time.sleep(0.3)
                p.js(f"location.hash = '{hash_}'; 1")
                wait(p, "!!document.querySelector('#page-mrs .mrs-row, #page-mrs .mr-hero, #set-mrsPoll')")
                time.sleep(0.8)
                if pre:
                    p.js(pre + " 1"); time.sleep(0.8)
                shot = p.call("Page.captureScreenshot", format="png")
                with open(os.path.join(shots, f"mrs-{name}-{theme}.png"), "wb") as fh:
                    fh.write(base64.b64decode(shot.get("result", {}).get("data", "")))
        p.js("document.documentElement.dataset.theme = ''; location.hash = '#home'; 1")
    p.js("""if (window.__real) { window.api = window.__real.api; } document.querySelector('#mrs-host') && document.querySelector('#mrs-host').remove(); localStorage.removeItem('tt-juice'); 1""")
    bad = []
    if not res["inbox"]["groups"] == ["needs: 2", "mine: 1", "watching: 1"]:
        bad.append("the groups")
    if res["inbox"]["unread"] != 1 or res["inbox"]["needs"] != 2:
        bad.append("unread and needs rows")
    if res["badge"] != "2":
        bad.append("the nav badge")
    if "supported" not in res["unsupported"]:
        bad.append("the unsupported panel")
    if "Ask Tatty" not in res["picked"]["buttons"] or "Comment" not in res["picked"]["buttons"] or res["picked"]["selected"] != 1:
        bad.append("picking a line")
    if res["range"]["selected"] < 3:
        bad.append("a shift-click range")
    if res["comment"]["sent"] != [["add", "src/widget.txt", 4, "new", "Why a capital B?"]]:  # (a range is commented on at its last line)
        bad.append("the comment sent")
    if res["comment"]["inline"] != 1 or res["comment"]["dashed"] != "dashed":
        bad.append("the draft shown inline, dashed")
    if not res["ask"]["asking"] or not res["ask"]["block"] or not res["ask"]["button"].startswith("Add as comment"):
        bad.append("Ask Tatty and the Add as comment button")
    if res["added"]["sent"] != [["src/widget.txt", 4, "From the chat."]]:
        bad.append("Add as comment")
    if "Thanks." not in res["replySheet"]["text"] or "Send" not in res["replySheet"]["text"]:
        bad.append("the reply's confirm sheet")
    if not res["sheetCancelled"]:
        bad.append("Cancel on the sheet")
    if res["review"]["sent"] != ["quick"] or res["review"]["ticked"] != res["review"]["drafts"]:
        bad.append("the review and its drafts")
    if res["sheet"]["modal"] != "true" or not any("src/widget.txt:2" in i for i in res["sheet"]["items"]):
        bad.append("the confirm sheet's where")
    sf = res["sendFree"]
    if sf["sheet"] or not sf["posting"] or "Sending" not in sf["toast"] or "Sent" not in res["sentToast"]:
        bad.append("Send closes the sheet at once and the post goes on under a toast")
    if not res["posted"]["sent"] or res["posted"]["sent"][0][0] != "dig123":
        bad.append("the post carries the sheet's hash")
    if res["again"]["label"] != "Re-review 1 addressed comment" or res["again"]["why"] != ["the author replied", "the file changed"] or "1 to re-check" not in res["again"]["tab"]:
        bad.append("the re-review card offers the answered thread")
    if res["again"]["verdict"] != "addressed" or res["again"]["reply"] != "Thanks." or res["again"]["resolveIsPrimary"] is not True:
        bad.append("a re-review verdict with its reply and a Resolve to confirm")
    if res["againSpin"] is not True:
        bad.append("the Re-review button turns to a spinner the moment it is pressed")
    if res["againSent"] != [["d3"]]:
        bad.append("Re-review sends only the ticked threads")
    if res["workOpen"] != "Work on it" or res["workGone"] != {"open": False, "tab": False}:
        bad.append("Work on it is offered on a request you opened and on none of a colleague's")
    w = res["work"]
    if w["tabs"] != ["Ask Tatty", "Work with Claude*"] or not w["asking"] or w["chat"] != 1 or "mine" not in w["placeholder"]:
        bad.append("the side column opens on the working session, beside the Ask Tatty tab, and starts it once")
    if w["chips"] != ["on mine", "2 conflicts", "1 uncommitted", "1 not pushed"] or "a.cs" not in w["files"] or "b.cs" not in w["files"]:
        bad.append("the strip over the session names the branch, the conflicts and what is not pushed")
    if "Resolve the conflicts" not in w["buttons"] or "Push 1 commit… (off)" not in w["buttons"]:
        bad.append("with conflicts, Resolve is offered and Push is off")
    if "Resolve the conflicts." not in res["workSaid"]:
        bad.append("a quick action fills the message box and sends nothing")
    if res["workClean"]["chips"] != ["on mine", "1 not pushed"] or res["workClean"]["push"] != "Push 1 commit…" or not res["workClean"]["merge"] or "Resolve the conflict" not in res["workClean"]["kept"]:
        bad.append("once the merge is done the strip is read again, Push is on, and what was typed is kept")
    if "mine side" not in res["pushSheet"] or "never forced" not in res["pushSheet"] or res["pushSent"] != ["pd1"]:
        bad.append("Push shows the commits first and sends only the hash it was shown")
    if res["workSwitch"] != {"button": "Switch to mine", "why": "The repository is on main, not on mine.", "push": False}:
        bad.append("off the branch the strip says so and offers Switch, and no Push")
    res["problems"] = bad
    return res


def check_mr(p):
    """The one merge request page, seen from a feature: the feature's route (mr.js) finding the request's key and going to
    #mrs/<key>, or saying why there is none; then the request as its author sees it (mrs.js), with the page's api() stood in
    for: the way back to the feature, Edit… and its confirm sheet, ticking Make this change (the page answers at once, the
    server is told behind it, and only that card's lower part is drawn again), a comment nobody looked into yet, and Make N
    changes going to the Work with Claude session. Also the feature's rail item and its gate button. Nothing is sent
    anywhere. Prints what it found, with a list of `problems` (empty when every expectation held)."""
    res = {}
    install_section_helpers(p)
    K = "gitlab-group_proj-7"
    p.js("""(() => { window.__errs = []; window.addEventListener('error', e => window.__errs.push(String(e.message))); window.addEventListener('unhandledrejection', e => window.__errs.push(String(e.reason && e.reason.stack || e.reason)));
            window.__real = { api: window.api, hash: location.hash }; window.__sent = []; window.__keyAnswer = { key: '%s', why: '', link: '' };
            const note = (id, author, body) => ({ id, author, body, created: '2026-11-01T10:00:00Z', url: '' });
            window.__one = { mr: { provider: 'gitlab', kind: 'gitlab', id: '7', url: 'https://host.example/mr/7', title: 'Add the widget', description: 'Adds a **widget**.', state: 'opened',
                draft: false, author: 'me', source: 'feature/x', target: 'main', sha: 'abc', pipeline: { status: 'passed', url: '' }, assignees: ['me'], labels: ['bug'], milestone: '',
                created: '2026-10-30T10:00:00Z', updated: '2026-11-02T10:00:00Z', commits: 2, reviewers: [{ name: 'sam', state: 'changes', at: '' }, { name: 'kim', state: 'pending', at: '' }], approvals: { have: 0, need: 1 },
                mergeable: { status: 'ok', reasons: [] }, stats: { add: 3, del: 1, files: 2 },
                checks: [{ name: 'unit-tests', status: 'failed', url: 'https://host.example/j/2', note: 'test', id: '102', run: '99', log: true },
                         { name: 'lint', status: 'passed', url: '', note: 'check', id: '101', run: '99', log: true },
                         { name: 'sonar', status: 'passed', url: 'https://sonar.example/x', note: 'outside', id: '', run: '', log: false }],
                files: [{ path: 'src/widget.txt', status: 'modified', add: 2, del: 1 }, { path: 'docs/a.md', status: 'added', add: 1, del: 0 }],
                threads: [{ id: 'd1', url: '', path: 'src/widget.txt', line: 2, resolved: false, resolvable: true, outdated: false, hunk: '', notes: [note('n1', 'sam', 'Guard **null**.')] },
                          { id: 'd2', url: '', path: '', line: 0, resolved: false, resolvable: true, outdated: false, hunk: '', notes: [note('n2', 'kim', 'Rename it?')] },
                          { id: 'd4', url: '', path: 'docs/a.md', line: 1, resolved: true, resolvable: true, outdated: false, hunk: '', notes: [note('n4', 'sam', 'Typo.')] }] },
              why: '', state: { replies: { d1: { text: '', edited: false, selected: false, result: null, recommendation: { action: 'act', summary: 'The null guard is missing.', points: ['Line 2 calls `Widget.Get()` with no check.'],
                  reasoning: '', change: { steps: ['Return early when it is null.'], description: '', files: ['src/widget.txt'] }, draftReply: 'Good catch: I will guard it.', seen: 1 } } }, pending: [], review: null, rereview: null, chats: [], changes: null },
              busy: [], step: {}, repo: 'C:/work/repo', kind: 'gitlab', roles: ['author'], asked: false, snapshot: true, link: '', feature: 'Demo', me: 'me',
              work: { branch: 'feature/x', target: 'main', repo: 'C:/work/repo', dir: 'C:/work/repo', current: 'feature/x', can: true, why: '', switch: false, behind: 0, onRemote: true, remote: 'origin', state: { dirty: 0, conflicts: [], merging: false, rebasing: false, error: '' }, unpushed: [] } };
            window.__api = async (path, body) => {
              if (path.startsWith('/api/mr/key?')) { window.__sent.push([path, null]); return window.__keyAnswer; }
              if (path.startsWith('/api/mrs/one?')) { window.__reads = (window.__reads || 0) + 1; return JSON.parse(JSON.stringify(window.__one)); }
              if (path.startsWith('/api/mrs/state?')) { window.__lights = (window.__lights || 0) + 1; return { state: JSON.parse(JSON.stringify(window.__one.state)), busy: window.__one.busy, step: {} }; }
              if (path.startsWith('/api/mrs/diff?')) return { path: 'src/widget.txt', binary: false, cut: false, threads: ['d1'], hunks: [{ oldStart: 1, oldLines: 3, newStart: 1, newLines: 4, lines: [' a', '-b', '+B', ' c', '+d'] }] };
              if (path.startsWith('/api/chat?')) return { id: 'c-work', kind: 'mrwork', mr: '%s', feature: '', project: 'C:/work/repo', title: 'Work', busy: false, cost: 0, context: null, messages: [] };
              if (path === '/api/chat/say') { window.__sent.push([path, body]); return { id: body.id, kind: 'mrwork', busy: false, messages: [{ role: 'you', text: body.text, ts: 3 }] }; }
              if (path === '/api/mrs/seen' || path === '/api/mrs/draft' || path === '/api/mrs/cancel') { window.__sent.push([path, body]); return { ok: true }; }
              if (path === '/api/mrs/select') {
                window.__sent.push([path, body]); await new Promise(r => setTimeout(r, 400));
                const s = window.__one.state.replies[body.tid] || (window.__one.state.replies[body.tid] = { text: '', edited: false, selected: false, result: null, recommendation: null });
                s.selected = body.on; if (body.on && s.recommendation && !s.text) s.text = s.recommendation.draftReply;
                const waiting = body.on && !s.recommendation; if (waiting) window.__one.busy.push(body.tid);
                return { ok: true, waiting, reply: JSON.parse(JSON.stringify(s)) };
              }
              if (path === '/api/mrs/work/chat') { window.__sent.push([path, body]); return { chat: { id: 'c-work', kind: 'mrwork', mr: body.key, branch: 'feature/x', messages: [], busy: false }, reused: false }; }
              if (path.startsWith('/api/mrs/job?')) { window.__sent.push([path, null]); const lines = []; for (let i = 0; i < 400; i++) lines.push(i === 380 ? 'ERROR: widget_test failed' : 'line ' + i);
                return { id: '102', name: 'unit-tests', status: 'failed', note: 'test', url: '', lines, cut: true, errors: [380], file: 'C:/home/mrs/x.jobs/102.log' }; }
              if (path === '/api/mrs/work/job') { window.__sent.push([path, body]); return { ok: true, message: 'The pipeline job "unit-tests" failed on this request.' }; }
              if (path === '/api/mrs/chat') { window.__sent.push([path, body]); return { chat: { id: 'c-ask', kind: 'mr', mr: body.key, messages: [], busy: false }, reused: false }; }
              if (path === '/api/mrs/work/changes') { window.__sent.push([path, body]); return { ok: true, tids: ['d1'], message: 'Make the changes for the 1 review comment I ticked.' }; }
              if (path === '/api/mrs/preview') {
                window.__sent.push([path, body]);
                if (body.items[0].kind === 'retry') return { actions: body.items.map(i => ({ type: 'retry', label: 'Rerun', where: i.job ? 'the job unit-tests' : 'the pipeline', body: 'Run it again.' })), digest: 'dig-retry', host: 'gitlab', url: '' };
                return { actions: body.items.map(i => ({ type: 'edit', field: i.field, label: i.field[0].toUpperCase() + i.field.slice(1), where: 'the request itself', body: Array.isArray(i.value) ? i.value.join(', ') : String(i.value) })), digest: 'dig-edit', host: 'gitlab', url: '' };
              }
              if (path === '/api/mrs/post') { window.__sent.push([path, body]); return { ok: true, results: body.items.map(i => ({ type: i.kind, field: i.field, ok: true, note: '' })) }; }
              return window.__real.api(path, body);
            };
            window.api = window.__api; })(); 1""" % (K, K))
    # the feature's route: the request's key, and the one page
    p.js("""window.__f = { name: 'Demo', sections: window.__secs({ build: 'done', review: 'done', merge: 'doing' }), review: { phase: 'merge' }, decide: { open: 0, kinds: [] }, validate: { open: 0 }, docList: [], notes: [], units: { done: 1, total: 1 }, tasks: { done: 1, total: 1 },
              merge: { state: 'opened', branch: 'feature/x', url: 'https://host.example/mr/7', number: 7, host: 'gitlab', mr: { open: 2, total: 3 } } };
            document.querySelector('#mr-host') && document.querySelector('#mr-host').remove();
            const mrh = document.createElement('div'); mrh.id = 'mr-host'; document.body.append(mrh); window.mrPage(window.__f, mrh); 1""")
    wait(p, "location.hash.startsWith('#mrs/')")
    res["redirect"] = p.js("({ hash: location.hash, asked: window.__sent.filter(x => x[0].startsWith('/api/mr/key?')).map(x => x[0]) })")
    p.js("location.hash = '#home'; 1")  # (the real route drew the page there too: away from it, so only #mrs-host is looked at below)
    time.sleep(0.3)
    p.js("""window.__keyAnswer = { key: '', why: "Bitbucket isn't supported yet: only GitLab and GitHub are. Open the request on its host.", link: 'https://bitbucket.example/pr/3' };
            document.querySelector('#mr-host').replaceChildren(); window.mrPage(window.__f, document.querySelector('#mr-host')); 1""")
    wait(p, "!!document.querySelector('#mr-host .mr-none')")
    res["noKey"] = p.js("""({ text: document.querySelector('#mr-host .mr-none').innerText.replace(/\\s+/g, ' ').trim(), link: (document.querySelector('#mr-host .mr-none a[href^=http]') || {}).href || '', hash: location.hash })""")
    p.js("document.querySelector('#mr-host').remove(); 1")
    # the request, as its author sees it
    p.js("""window.api = window.__api; document.querySelector('#mrs-host') && document.querySelector('#mrs-host').remove();
            const h = document.createElement('div'); h.id = 'mrs-host'; document.body.append(h); window.renderMrs(h, '%s', 'discussion'); 1""" % K)
    wait(p, "!!document.querySelector('#mrs-host .mrs-thread[data-id=d1]')")
    res["page"] = p.js("""({ back: [...document.querySelectorAll('#mrs-host .mrs-back a')].map(a => a.textContent + ' ' + a.getAttribute('href')), edit: !!document.querySelector('#mrs-edit'),
                            work: !!document.querySelector('#mrs-work-open'), roles: [...document.querySelectorAll('#mrs-host .mr-meta .chip.route')].map(c => c.textContent),
                            groups: [...document.querySelectorAll('#mrs-host .mr-group h4')].map(h => h.textContent), cards: [...document.querySelectorAll('#mrs-host .mrs-thread')].map(c => c.dataset.id + ':' + c.className.replace(/card|mr-thread|mrs-thread/g, '').trim()),
                            ticks: document.querySelectorAll('#mrs-host .mrs-tick').length, help: [...document.querySelectorAll('#mrs-host .mrs-help')].map(b => b.textContent),
                            bar: document.querySelector('#mrs-change').textContent, barOff: document.querySelector('#mrs-change').disabled, rec: !!document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mr-rec') })""")
    # the tick: the page answers in the same moment, the server is told behind it, and nothing else is drawn again
    p.js("""window.__hero = document.querySelector('#mrs-host .mr-hero'); window.__head = document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mr-notes');
            window.__other = document.querySelector('#mrs-host .mrs-thread[data-id=d2]'); window.__reads = 0; window.__lights = 0; 1""")
    res["tickNow"] = p.js("""(() => { const c = document.querySelector('#mrs-host .mrs-thread[data-id=d1]'); const t0 = performance.now(); c.querySelector('.mrs-tick').click();
        return { ms: Math.round(performance.now() - t0), chosen: c.classList.contains('chosen'), bar: document.querySelector('#mrs-change').textContent, barOff: document.querySelector('#mrs-change').disabled,
                 lit: document.querySelector('#mrs-bar').classList.contains('lit'), draft: c.querySelector('.mr-draft').value, sentYet: window.__sent.filter(x => x[0] === '/api/mrs/select').length }; })()""")
    wait(p, "window.__sent.some(x => x[0] === '/api/mrs/select')")
    time.sleep(0.6)
    res["ticked"] = p.js("""({ sent: window.__sent.filter(x => x[0] === '/api/mrs/select').map(x => x[1]), samePage: document.querySelector('#mrs-host .mr-hero') === window.__hero,
                              sameNotes: document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mr-notes') === window.__head, sameOther: document.querySelector('#mrs-host .mrs-thread[data-id=d2]') === window.__other,
                              reads: window.__reads, lights: window.__lights, chosen: document.querySelector('#mrs-host .mrs-thread[data-id=d1]').classList.contains('chosen') })""")
    res["untick"] = p.js("""(() => { const c = document.querySelector('#mrs-host .mrs-thread[data-id=d1]'); c.querySelector('.mrs-tick').click();
        return { chosen: c.classList.contains('chosen'), bar: document.querySelector('#mrs-change').textContent, barOff: document.querySelector('#mrs-change').disabled }; })()""")
    time.sleep(0.6)
    p.js("document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mrs-tick').click(); 1")
    time.sleep(0.6)
    # a comment nobody has looked into: the tick still moves at once, and Tatty starts looking
    res["tickWaits"] = p.js("""(() => { const c = document.querySelector('#mrs-host .mrs-thread[data-id=d2]'); c.querySelector('.mrs-tick').click();
        return { chosen: c.classList.contains('chosen'), bar: document.querySelector('#mrs-change').textContent }; })()""")
    wait(p, "document.querySelector('#mrs-host .mrs-thread[data-id=d2]').classList.contains('working')")
    res["working"] = p.js("""({ spinner: !!document.querySelector('#mrs-host .mrs-thread[data-id=d2] .mrs-help .mr-spin'), step: (document.querySelector('#mrs-host .mrs-thread[data-id=d2] .mr-step') || {}).textContent || '' })""")
    # its recommendation arrives: an event, one light read, that card drawn again
    p.js("""(() => { const o = window.__one; o.busy = []; o.state.replies.d2.recommendation = { action: 'act', summary: 'A clearer name.', points: ['It is called `x`.'], reasoning: '', change: { steps: ['Rename x to width.'], description: '', files: ['src/widget.txt'] }, draftReply: 'Renamed.', seen: 1 };
            o.state.replies.d2.text = 'Renamed.'; window.__other1 = document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mr-notes');
            document.dispatchEvent(new CustomEvent('tt-event', { detail: { type: 'mrs', key: mrsView.key, tid: 'd2', done: true } })); return 1; })()""")
    wait(p, "!document.querySelector('#mrs-host .mrs-thread[data-id=d2]').classList.contains('working')")
    res["arrived"] = p.js("""({ rec: !!document.querySelector('#mrs-host .mrs-thread[data-id=d2] .mr-rec'), draft: document.querySelector('#mrs-host .mrs-thread[data-id=d2] .mr-draft').value,
                               sameD1: document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mr-notes') === window.__other1, bar: document.querySelector('#mrs-change').textContent, lights: window.__lights })""")
    p.js("document.querySelector('#mrs-host .mrs-thread[data-id=d2] .mrs-tick').click(); 1")
    time.sleep(0.6)
    # typing in a reply is never drawn over
    p.js("""(() => { const t = document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mr-draft'); t.focus(); t.value = 'Fixed, thanks.'; t.dispatchEvent(new Event('input'));
            window.__one.state.replies.d1.recommendation.summary = 'Changed while typing.';
            document.dispatchEvent(new CustomEvent('tt-event', { detail: { type: 'mrs', key: mrsView.key, tid: 'd1', done: true } })); return 1; })()""")
    time.sleep(0.8)
    res["typing"] = p.js("""({ kept: document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mr-draft').value, focused: document.activeElement === document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mr-draft') })""")
    p.js("document.activeElement.blur(); 1")
    time.sleep(0.3)
    res["afterTyping"] = p.js("document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mr-rec').innerText.includes('Changed while typing.')")
    # Make 1 change: the ticked comment goes to the Work with Claude session
    p.js("document.querySelector('#mrs-change').click(); 1")
    wait(p, "window.__sent.some(x => x[0] === '/api/chat/say')")
    res["change"] = p.js("""({ asked: window.__sent.filter(x => x[0] === '/api/mrs/work/changes').length, said: window.__sent.filter(x => x[0] === '/api/chat/say').map(x => x[1].text),
                              side: [...document.querySelectorAll('.mrs-side-tabs button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')), bar: document.querySelector('#mrs-said').textContent })""")
    # Edit…: the fields, then the confirm sheet with exactly what changes
    p.js("document.querySelector('#mrs-edit').click(); 1")
    wait(p, "!!document.querySelector('#mrs-edit-title')")
    res["editForm"] = p.js("""({ title: document.querySelector('#mrs-edit-title').value, labels: document.querySelector('#mrs-edit-labels').value, reviewers: document.querySelector('#mrs-edit-reviewers').value, draft: document.querySelector('#mrs-edit-draft').checked })""")
    p.js("document.querySelector('#mrs-edit-next').click(); 1")
    res["editNothing"] = p.js("document.querySelector('#mrs-edit-said').textContent")
    p.js("""(() => { const t = document.querySelector('#mrs-edit-title'); t.value = 'Add the widget, guarded'; document.querySelector('#mrs-edit-draft').checked = true;
            document.querySelector('#mrs-edit-reviewers').value = 'sam, kim, robin'; document.querySelector('#mrs-edit-next').click(); return 1; })()""")
    wait(p, "!!document.querySelector('.mrs-sheet .mrs-send-item')")
    res["editSheet"] = p.js("""({ head: document.querySelector('.mrs-sheet h3').textContent, items: [...document.querySelectorAll('.mrs-send-item')].map(i => i.innerText.replace(/\\s+/g, ' ').trim()),
                                 sent: window.__sent.filter(x => x[0] === '/api/mrs/preview').map(x => x[1].items.map(i => i.field + '=' + JSON.stringify(i.value))) })""")
    p.js("document.querySelector('#mrs-send').click(); 1")
    wait(p, "!document.querySelector('.mrs-sheet')")
    res["editPosted"] = p.js("window.__sent.filter(x => x[0] === '/api/mrs/post').map(x => [x[1].confirm, x[1].items.map(i => i.kind + ':' + i.field)])")
    # the pipeline: the checks pill opens the Checks tab on the failed job, with its log scrolled to the error
    p.js("window.__heroC = document.querySelector('#mrs-host .mr-hero'); document.querySelector('#mrs-host .mr-sig.checks').click(); 1")
    wait(p, "!!document.querySelector('#mrs-host .mrs-log .mrs-log-err')")
    time.sleep(0.3)
    res["checks"] = p.js("""(() => { const pre = document.querySelector('#mrs-host .mrs-log'), err = pre.querySelector('.mrs-log-err');
        return { tab: document.querySelector('#mrs-host .mr-tabs button.on').textContent, hash: location.hash.includes('/checks') || true,
                 rows: [...document.querySelectorAll('#mrs-host .mrs-job')].map(b => b.dataset.id + ':' + b.className.replace(/mrs-job|job/g, '').trim()),
                 open: (document.querySelector('#mrs-host .mrs-joblog') || { dataset: {} }).dataset.job, head: document.querySelector('#mrs-host .mrs-log-head').textContent,
                 errText: err.textContent.trim(), errSeen: err.offsetTop - pre.offsetTop >= pre.scrollTop && err.offsetTop - pre.offsetTop <= pre.scrollTop + pre.clientHeight,
                 buttons: [...document.querySelectorAll('#mrs-host .mrs-joblog .start-actions button')].map(b => b.textContent), rerunAll: (document.querySelector('#mrs-rerun-failed') || {}).textContent || '',
                 asked: window.__sent.filter(x => x[0].startsWith('/api/mrs/job?')).length, samePage: document.querySelector('#mrs-host .mr-hero') === window.__heroC }; })()""")
    if os.environ.get("TATTY_SHOTS"):  # a picture of the Checks tab, to look at: TATTY_SHOTS=<folder>
        import base64
        os.makedirs(os.environ["TATTY_SHOTS"], exist_ok=True)
        p.call("Emulation.setDeviceMetricsOverride", width=1400, height=900, deviceScaleFactor=1, mobile=False)
        p.js("document.querySelector('#mrs-host').scrollIntoView(); document.querySelector('#mrs-host .mr-tabs').scrollIntoView(); 1")
        time.sleep(0.8)
        with open(os.path.join(os.environ["TATTY_SHOTS"], "mr-checks.png"), "wb") as fh:
            fh.write(base64.b64decode(p.call("Page.captureScreenshot", format="png").get("result", {}).get("data", "")))
    p.js("document.querySelector('#mrs-job-work').click(); 1")
    wait(p, "window.__sent.filter(x => x[0] === '/api/chat/say').length >= 2")
    res["jobWork"] = p.js("""({ sent: window.__sent.filter(x => x[0] === '/api/mrs/work/job').map(x => x[1].job), said: window.__sent.filter(x => x[0] === '/api/chat/say').map(x => x[1].text).pop(),
                               note: document.querySelector('#mrs-job-said').textContent })""")
    p.js("document.querySelector('#mrs-job-rerun').click(); 1")
    wait(p, "!!document.querySelector('.mrs-sheet .mrs-send-item')")
    res["rerunSheet"] = p.js("document.querySelector('.mrs-sheet').innerText.replace(/\\s+/g, ' ').trim()")
    p.js("document.querySelector('#mrs-send').click(); 1")
    wait(p, "window.__sent.some(x => x[0] === '/api/mrs/post' && x[1].confirm === 'dig-retry')")
    p.js("document.querySelector('#mrs-rerun-failed').click(); 1")
    wait(p, "!!document.querySelector('.mrs-sheet .mrs-send-item')")
    p.js("document.querySelector('#mrs-cancel').click(); 1")
    res["reruns"] = p.js("window.__sent.filter(x => x[0] === '/api/mrs/preview' && x[1].items[0].kind === 'retry').map(x => JSON.stringify(x[1].items))")
    # a job that runs again: only the pills and the Checks tab are drawn again
    p.js("""(() => { window.__one.mr.checks[0].status = 'running'; window.__disc = document.querySelector('#mrs-host [data-panel=discussion]'); document.querySelector('#mrs-host #mrs-refresh').click(); return 1; })()""")
    wait(p, "!!document.querySelector('#mrs-host .mrs-job.running')")
    res["pipeMoved"] = p.js("""({ samePage: document.querySelector('#mrs-host .mr-hero') === window.__heroC, sameDisc: document.querySelector('#mrs-host [data-panel=discussion]') === window.__disc,
                                pill: document.querySelector('#mrs-host .mr-sig.checks').className.includes('run'), tab: document.querySelector('#mrs-host .mr-tabs button[data-tab=checks]').textContent,
                                rerun: !!document.querySelector('#mrs-job-rerun'), watching: !!mrsView.pipeTimer })""")
    p.js("window.__one.mr.checks[0].status = 'failed'; 1")
    p.js("document.querySelector('#mrs-job-ask').click(); 1")
    wait(p, "window.__sent.some(x => x[0] === '/api/mrs/chat')")
    res["jobAsk"] = p.js("window.__sent.filter(x => x[0] === '/api/mrs/chat').map(x => [x[1].context, x[1].new])")
    # someone else's request: no ticks, no bar, no Edit…
    p.js("""(() => { window.__one.roles = ['reviewer']; window.__one.feature = ''; window.__one.work = null; window.__one.mr.author = 'bob'; window.__one.state.replies.d2.recommendation = null;
            document.querySelector('#mrs-host').remove(); const h = document.createElement('div'); h.id = 'mrs-host'; document.body.append(h); window.renderMrs(h, '%s', 'discussion'); return 1; })()""" % K)
    wait(p, "!!document.querySelector('#mrs-host .mrs-thread[data-id=d1]') && !document.querySelector('#mrs-host .mrs-thread[data-id=d1] .mrs-tick')")
    res["colleague"] = p.js("""({ ticks: document.querySelectorAll('#mrs-host .mrs-tick').length, bar: !!document.querySelector('#mrs-host #mrs-bar'), edit: !!document.querySelector('#mrs-host #mrs-edit'), feature: !!document.querySelector('#mrs-host #mrs-feature'),
                               help: [...document.querySelectorAll('#mrs-host .mrs-help')].map(b => b.textContent) })""")
    p.js("window.api = window.__real.api; document.querySelector('#mrs-host').remove(); location.hash = window.__real.hash || '#home'; 1")
    # the feature's rail item and gate button
    p.js("window.__f.merge.mr = { open: 1, total: 2, failed: 1, changes: 0, merge: 'blocked' }; 1")
    res["gateButton"] = p.js("""(() => { const g = mrGateButton(window.__f); const a = g.querySelector('a'); return { text: a.textContent, href: a.getAttribute('href'), pulse: a.classList.contains('gate-pulse'),
                                  chips: [...g.querySelectorAll('.mr-gate-chip')].map(c => c.className.replace('mr-gate-chip ', '') + ':' + c.textContent) }; })()""")
    res["nav"] = p.js("""(() => { const n = featureNav(window.__f, null, false, { mr: true }); const a = [...n.querySelectorAll('.fnav-item')].find(x => x.querySelector('span').textContent === 'Merge request');
                          return a ? { on: a.classList.contains('on'), sub: a.querySelector('.dim').textContent, href: a.getAttribute('href') } : null; })()""")
    res["navHidden"] = p.js("""(() => { const f = { ...window.__f, sections: window.__secs({ build: 'doing' }), merge: { branch: 'feature/x', state: '' } }; const n = featureNav(f, null, false, {}); return [...n.querySelectorAll('.fnav-item')].some(x => x.querySelector('span').textContent === 'Merge request'); })()""")
    res["errors"] = p.js("window.__errs")
    bad = []
    if res["redirect"]["hash"] != "#mrs/" + K or res["redirect"]["asked"] != ["/api/mr/key?name=Demo"]:
        bad.append("the feature's route asks for the key and goes to the one page")
    if "supported" not in res["noKey"]["text"] or not res["noKey"]["link"] or res["noKey"]["hash"] != "#home":
        bad.append("with no key the feature says why, links the request on its host and stays put")
    pg = res["page"]
    if not any("Demo" in b and "#feature/Demo" in b for b in pg["back"]) or not pg["edit"] or not pg["work"]:
        bad.append("an own request has the way back to its feature, Edit… and Work on it")
    if pg["ticks"] != 2 or pg["bar"] != "Make changes" or not pg["barOff"] or not pg["rec"] or "Recommend action" not in pg["help"]:
        bad.append("an own request's open comments have the Make this change tick, the bar, and Recommend action")
    t = res["tickNow"]
    if not t["chosen"] or t["bar"] != "Make 1 change" or t["barOff"] or not t["lit"] or t["draft"] != "Good catch: I will guard it." or t["sentYet"] != 0 or t["ms"] > 50:
        bad.append("a tick answers in the same moment (look, bar, draft) before the server is told")
    t = res["ticked"]
    if t["sent"] != [{"key": K, "tid": "d1", "on": True}] or not (t["samePage"] and t["sameNotes"] and t["sameOther"]) or t["reads"] or t["lights"] or not t["chosen"]:
        bad.append("the server is told behind the tick, and nothing else on the page is drawn again or read")
    if res["untick"] != {"chosen": False, "bar": "Make changes", "barOff": True}:
        bad.append("untick")
    if not res["tickWaits"]["chosen"] or res["tickWaits"]["bar"] != "Make 2 changes" or not res["working"]["spinner"]:
        bad.append("ticking a comment nobody looked into starts Tatty looking")
    a = res["arrived"]
    if not a["rec"] or a["draft"] != "Renamed." or not a["sameD1"] or a["lights"] < 1:
        bad.append("a recommendation arriving is one light read and that card")
    if res["typing"] != {"kept": "Fixed, thanks.", "focused": True} or not res["afterTyping"]:
        bad.append("what is being typed is never drawn over, and the card catches up after")
    c = res["change"]
    if c["asked"] != 1 or c["said"] != ["Make the changes for the 1 review comment I ticked."] or "Work with Claude*" not in c["side"]:
        bad.append("Make N changes sends the ticked comments to the Work with Claude session")
    if res["editForm"] != {"title": "Add the widget", "labels": "bug", "reviewers": "sam, kim", "draft": False} or res["editNothing"] != "Nothing is changed.":
        bad.append("Edit… starts from the request as it is, and sends nothing unchanged")
    es = res["editSheet"]
    if es["sent"] != [['title="Add the widget, guarded"', "draft=true", 'reviewers=["sam","kim","robin"]']] or len(es["items"]) != 3:
        bad.append("Edit… shows exactly the changed fields on the confirm sheet")
    if res["editPosted"] != [["dig-edit", ["edit:title", "edit:draft", "edit:reviewers"]]]:
        bad.append("the edit is posted with the sheet's hash")
    ck = res["checks"]
    if ck["tab"] != "Checks · 1 failed" or ck["open"] != "102" or ck["errText"] != "ERROR: widget_test failed" or not ck["errSeen"] or ck["asked"] != 1 or not ck["samePage"]:
        bad.append("the checks pill opens the Checks tab on the failed job, its log read once and scrolled to the error")
    if ck["buttons"] != ["Work on it with Claude", "Ask Tatty about it", "Rerun…", "Read again"] or ck["rerunAll"] != "Rerun the failed job…" or "101:passed" not in ck["rows"] or ck["rows"][0] != "102:failed on":
        bad.append("a failed job offers Work on it, Ask Tatty and Rerun, and the tab Rerun the failed job")
    if res["jobWork"]["sent"] != ["102"] or 'unit-tests' not in (res["jobWork"]["said"] or "") or "Sent to Work with Claude" not in res["jobWork"]["note"]:
        bad.append("Work on it with Claude sends the failed job to the working session")
    if "Rerun" not in res["rerunSheet"] or res["reruns"] != ['[{"kind":"retry","job":"102"}]', '[{"kind":"retry","run":"99"}]']:
        bad.append("Rerun and Rerun the failed jobs go through the confirm sheet")
    pm = res["pipeMoved"]
    if not (pm["samePage"] and pm["sameDisc"] and pm["pill"] and pm["watching"]) or pm["rerun"] or pm["tab"] != "Checks · running":
        bad.append("a job running again redraws only the pills and the Checks tab, and is watched")
    if res["jobAsk"] != [[{"job": "102"}, True]]:
        bad.append("Ask Tatty about it opens a new chat about the job")
    co = res["colleague"]
    if co["ticks"] or co["bar"] or co["edit"] or co["feature"] or co["help"] != ["Look again", "Help me reply"]:
        bad.append("a colleague's request has no ticks, bar, Edit… or feature link, and offers Help me reply")
    if not res["nav"] or "#feature/" not in (res["nav"]["href"] or "") or res["navHidden"]:
        bad.append("the feature's rail item")
    if res["errors"]:
        bad.append("errors on the page: " + "; ".join(res["errors"][:3]))
    res["problems"] = bad
    return res


def check_pool(p):
    """The Worktrees page (pool.js), drawn with the page's api() stood in for: no repo, no pool yet (the Create
    card), a pool with a feature on one slot, an orphan on another and one free, and a busy pool. Nothing is made."""
    res = {}
    p.js("""window.__real = { api: window.api, hash: location.hash, confirm: window.confirm }; window.__sent = []; window.__asked = [];
            const GB = 1073741824;
            const base = { repo: 'C:/work/repo', dir: 'C:/work/repo.pool', busy: '', measuring: false, disk: { total: 1000 * GB, used: 900 * GB, free: 100 * GB, path: 'C:/work' }, sizes: {}, seed: { size: 3, max: 6, warm: ['Library'] } };
            window.__views = {
              none: { repo: '', note: 'This project is not in a git repository, so it has no worktrees.' },
              empty: { ...base, exists: false },
              pool: { ...base, exists: true, config: { size: 3, max: 4 }, base: 'origin/main', free: 1, sizes: { at: Date.now() / 1000, main: 30 * GB, slots: { 'slot-1': 25 * GB } }, estimate: { bytes: 25 * GB, from: 'a slot' },
                slots: [{ slot: 'slot-1', path: 'C:/work/repo.pool/slot-1', state: 'claimed', branch: 'feature/x', feature: 'Widget', featureExists: true, featureBranch: 'feature/x', base: 'main', merge: 'opened', behind: 2, size: 25 * GB },
                        { slot: 'slot-2', path: 'C:/work/repo.pool/slot-2', state: 'claimed', branch: 'bug/y', feature: 'Gone', featureExists: false, featureBranch: 'bug/y', base: 'main', merge: '', behind: 0, size: null },
                        { slot: 'slot-3', path: 'C:/work/repo.pool/slot-3', state: 'free', branch: 'pool/slot-3', feature: '', featureExists: false, featureBranch: '', base: '', merge: '', behind: 0, size: 25 * GB }] } };
            window.__view = 'none';
            window.confirm = t => { window.__asked.push(t); return true; };
            window.api = async (path, body) => {
              if (path === '/api/pool') return JSON.parse(JSON.stringify(window.__views[window.__view]));
              if (path.startsWith('/api/pool/')) { window.__sent.push([path, body]); return { ok: true, made: [{ slot: 'slot-1' }], slot: body && body.slot, branchKept: 'feature/x', slots: [] }; }
              return window.__real.api(path, body);
            };
            document.querySelector('#pool-host') && document.querySelector('#pool-host').remove();
            const ph = document.createElement('div'); ph.id = 'pool-host'; document.body.append(ph); window.__draw = () => window.renderWorktrees(ph); window.__draw(); 1""")
    wait(p, "!!document.querySelector('#pool-host .pool-head')")
    res["none"] = p.js("document.querySelector('#pool-host').innerText.replace(/\\s+/g, ' ').trim()")
    p.js("window.__view = 'empty'; window.__draw(); 1")
    wait(p, "!!document.querySelector('#pool-host .pool-card')")
    res["empty"] = p.js("""({ text: document.querySelector('#pool-host').innerText.replace(/\\s+/g, ' ').trim(), meter: document.querySelector('#pool-host .pool-meter-used').style.width,
                             size: document.querySelector('#pool-host input[aria-label="slots to make"]').value })""")
    p.js("[...document.querySelectorAll('#pool-host button')].find(b => b.textContent === 'Create the pool').click(); 1")
    wait(p, "window.__sent.length > 0")
    res["created"] = p.js("({ sent: window.__sent[0], asked: window.__asked[0] })")
    p.js("window.__sent = []; window.__asked = []; window.__view = 'pool'; window.__draw(); 1")
    wait(p, "!!document.querySelector('#pool-host .pool-table')")
    res["pool"] = p.js("""({ rows: [...document.querySelectorAll('#pool-host .pool-table tbody tr')].map(r => [...r.children].map(c => c.innerText.replace(/\\s+/g, ' ').trim()).slice(0, 5).join(' | ')),
                             link: document.querySelector('#pool-host .pool-table a').getAttribute('href'), orphan: !!document.querySelector('#pool-host .chip.bad'),
                             disk: [...document.querySelectorAll('#pool-host .pool-card')][0].innerText.replace(/\\s+/g, ' ').trim(),
                             head: [...document.querySelectorAll('#pool-host .pool-card h3')].map(h => h.textContent.replace(/\\s+/g, ' ').trim()) })""")
    p.js("[...document.querySelectorAll('#pool-host .pool-table tbody tr')][0].querySelector('button').click(); 1")
    wait(p, "window.__sent.length > 0")
    res["freed"] = p.js("({ sent: window.__sent[0], asked: window.__asked[0] })")
    p.js("window.__sent = []; window.__asked = []; [...document.querySelectorAll('#pool-host .pool-table tbody tr')][2].querySelector('button').click(); 1")
    wait(p, "window.__sent.length > 0")
    res["deleted"] = p.js("({ sent: window.__sent[0], asked: window.__asked[0] })")
    # Validate: what it sends, the Check column once a result is there, and the repair a broken claimed slot offers (it asks for the slot's name)
    p.js("window.__sent = []; window.__asked = []; [...document.querySelectorAll('#pool-host button')].find(b => b.textContent === 'Validate').click(); 1")
    wait(p, "window.__sent.length > 0")
    res["validate"] = p.js("window.__sent[0]")
    p.js("""window.__asked = []; window.__sent = []; window.__real.prompt = window.prompt; window.prompt = t => { window.__asked.push(t); return 'slot-2'; };
            const v = window.__views.pool; v.checkedAt = Date.now() / 1000;
            v.slots[1].check = { level: 'broken', problems: [{ code: 'no-index', text: 'The checkout never finished.', fix: 'rebuild', level: 'broken' }] };
            v.slots[2].check = { level: 'ok', problems: [] }; window.__draw(); 1""")
    wait(p, "!!document.querySelector('#pool-host .pool-problem')")
    res["checked"] = p.js("""({ cells: [...document.querySelectorAll('#pool-host .pool-table tbody tr')].map(r => r.children[5].innerText.replace(/\s+/g, ' ').trim()),
                             head: [...document.querySelectorAll('#pool-host .pool-table th')].map(h => h.textContent) })""")
    p.js("document.querySelector('#pool-host .pool-problem button').click(); 1")
    wait(p, "window.__sent.length > 0")
    res["rebuilt"] = p.js("({ sent: window.__sent[0], asked: window.__asked[0] })")
    p.js("window.prompt = window.__real.prompt; window.__sent = []; 1")
    # a press shows its banner and turns the buttons off at once, while the request is still waiting (held open here)
    p.js("""window.__release = null; window.__was = window.api; const was = window.__was;
            window.api = (path, body) => path === '/api/pool/validate' ? new Promise(r => { window.__release = () => r({ ok: true, checked: 3, ok_: 0, warn: 0, broken: 0 }); }) : was(path, body);
            [...document.querySelectorAll('#pool-host button')].find(b => b.textContent === 'Validate').click(); 1""")
    res["pressed"] = p.js("""({ banner: (document.querySelector('#pool-host .pool-busy') || {}).innerText || 'none',
                              off: [...document.querySelectorAll('#pool-host button')].every(b => b.disabled) })""")
    p.js("window.__release && window.__release(); window.api = window.__was; 1")
    p.js("window.__sent = []; [...document.querySelectorAll('#pool-host button')].find(b => b.textContent === 'Add a slot').click(); 1")
    wait(p, "window.__sent.length > 0")
    res["added"] = p.js("({ sent: window.__sent[0], asked: window.__asked[window.__asked.length - 1] })")
    p.js("window.__views.pool.jobs = [{ id: 'j1', kind: 'add', label: 'Adding a slot', slots: ['slot-4'], state: 'running', started: Date.now() / 1000 }, { id: 'j2', kind: 'validate', label: 'Checking', slots: ['slot-4'], state: 'queued', waitingFor: ['j1'] }, { id: 'j3', kind: 'repair', label: 'Mending', slots: ['slot-1'], state: 'done', note: 'slot-1: removed the stale lock.', bad: false, finished: Date.now() / 1000 }]; window.__draw(); 1")
    wait(p, "!!document.querySelector('#pool-host .pool-busy')")
    res["jobs"] = p.js("({ rows: [...document.querySelectorAll('#pool-host .pool-jobs > div')].map(d => d.innerText.replace(/\\s+/g, ' ').trim()) })")
    res["busy"] = p.js("({ text: document.querySelector('#pool-host .pool-busy').innerText, addOff: [...document.querySelectorAll('#pool-host button')].find(b => b.textContent === 'Add a slot').disabled })")
    p.js("document.querySelector('#pool-host').remove(); window.__view = 'pool'; window.__views.pool.jobs = []; location.hash = '#worktrees'; 1")
    wait(p, "!!document.querySelector('#page-worktrees .pool-table')")
    res["route"] = p.js("""({ on: document.querySelector('#page-worktrees').classList.contains('on'), mode: document.body.dataset.mode || '',
                             nav: (document.querySelector('.pnav a[data-page=worktrees]') || {}).className || 'missing',
                             navOn: document.querySelector('.pnav a[data-page=worktrees]').classList.contains('on') })""")
    res["tile"] = p.js("MODE_PAGES.engineering.map(t => t.label + ' ' + t.href + ' ' + (ICONS[t.icon] ? 'icon' : 'no icon'))")
    p.js("window.api = window.__real.api; window.confirm = window.__real.confirm; 1")
    return res


def check_suggestions(p):
    """The Review step on the page, drawn with the page's api() stood in for: the Review row's phase chips, the
    attention strip's link to the suggestions, and the Review page taking three suggestions one at a time (the
    options, 'something else' needing words, what each answer sends, the label on the last one, and the page
    going to the session the last answer starts). Nothing is written."""
    res = {}
    install_section_helpers(p)
    p.js("""window.__real = { api: window.api }; window.__sent = [];
            window.__sug = { doc: 'Demo - Review Suggestions.md', status: 'Open', phase: 'decide', head: { Branch: 'feature/x', Base: 'main', Reviewed: 'abcdef1234567' },
              counts: { total: 3, decided: 0, applied: 0, skipped: 0, blocked: 0 },
              items: [
                { id: 'RS01', summary: 'Null check missing', severity: 'major', dimension: 'correctness', where: 'a.py:1', finding: 'It crashes.', decision: '—', note: '—', result: '—', chosen: '',
                  options: [{ key: 'A', title: 'Guard it', detail: 'Return early', recommended: true }, { key: 'B', title: 'Raise', detail: 'Typed error', recommended: false }, { key: 'C', title: 'Leave as is', detail: '', recommended: false }] },
                { id: 'RS02', summary: 'Magic number', severity: 'nit', dimension: '', where: 'b.py:2', finding: 'Three.', decision: '—', note: '—', result: '—', chosen: '',
                  options: [{ key: 'A', title: 'Name it', detail: '', recommended: true }, { key: 'B', title: 'Leave as is', detail: '', recommended: false }] },
                { id: 'RS03', summary: 'Long function', severity: 'minor', dimension: 'style', where: 'c.py:3', finding: 'Too long.', decision: '—', note: '—', result: '—', chosen: '',
                  options: [{ key: 'A', title: 'Split it', detail: '', recommended: true }, { key: 'B', title: 'Leave as is', detail: '', recommended: false }] }] };
            window.api = async (path, body) => {
              if (path.startsWith('/api/review/suggestions')) return window.__sug;
              if (path === '/api/review/decide') {
                window.__sent.push(body);
                const it = window.__sug.items.find(x => x.id === body.id); const left = window.__sug.items.filter(x => x.decision === '—' && x !== it).length;
                it.decision = body.choice === 'other' ? 'Other: ' + body.note : body.choice;
                return { ok: true, id: it.id, decision: it.decision, status: left ? 'Open' : 'Decided', counts: {}, started: left ? null : { tag: 's-test1234', name: 'Demo : Apply review', command: '/tatty:apply-review', project: 'C:/r' } };
              }
              return window.__real.api(path, body);
            };
            1""")
    # the Review row's chips and the attention strip's links
    res["reviewChips"] = p.js("""(() => { const f = { name: 'Demo', review: { phase: 'decide', total: 3, decided: 1 }, merge: { branch: 'feature/x', state: '' }, sections: window.__secs({ build: 'done', review: 'doing' }) };
        const c = reviewChips(f); return { chips: [...c.querySelectorAll('.chip')].map(x => x.textContent + ':' + x.className.replace('chip ', '')), title: (c.querySelectorAll('.chip')[1] || {}).title }; })()""")
    res["phases"] = p.js("""['review', 'decide', 'apply', 'commit', 'merge'].map(x => [x, [...reviewChips({ name: 'Demo', review: { phase: x, total: 3, decided: 1 }, merge: {}, sections: window.__secs({ build: 'done', review: 'doing' }) }).querySelectorAll('.chip')].map(c => c.className.replace('chip ', ''))])""")
    res["attention"] = p.js("""(() => { const f = { name: 'Demo', review: { phase: 'decide', total: 3, decided: 1 }, decide: null, validate: null, merge: {}, sessions: [], docList: [], notes: [], profile: null, toolbox: true, unitList: [], events: [], tasks: { done: 1, total: 1 }, units: { done: 1, total: 1 }, stages: [], sections: window.__secs({ build: 'done', review: 'doing' }), suggested: 'review' };
        const a = attentionStrip(f); const l = a && a.querySelector('a[href*="review"]'); const nav = featureNav({ ...f, review: { ...f.review, doc: 'Demo - Review Suggestions.md' } }, null, false, {});
        const c = [...nav.querySelectorAll('.fnav-item')].find(x => /Commit/.test(x.textContent));
        return { line: a ? a.innerText.replace(/\\s+/g, ' ').trim() : null, reviewHref: l ? l.getAttribute('href') : null, commitRail: c ? c.getAttribute('href') : null }; })()""")
    # the page
    p.js("""(() => { const m = document.createElement('div'); m.id = 'rv-main'; document.body.append(m); reviewPage({ name: 'Demo' }, m); })(); 1""")
    wait(p, "!!document.querySelector('#rv-item')")
    res["first"] = p.js("""({ id: document.querySelector('#rv-item').dataset.id, h3: document.querySelector('#rv-item h3').textContent,
                             opts: [...document.querySelectorAll('.rv-opt')].map(o => o.innerText.replace(/\\s+/g, ' ').trim()),
                             go: document.querySelector('#rv-go').textContent, disabled: document.querySelector('#rv-go').disabled,
                             count: document.querySelector('.rv-progress').innerText.replace(/\\s+/g, ' ').trim(), dots: document.querySelectorAll('.rv-dot').length })""")
    p.js("document.querySelector('.rv-opt[data-key=\"B\"] input').click(); 1")
    res["afterPick"] = p.js("({ disabled: document.querySelector('#rv-go').disabled, picked: document.querySelector('.rv-opt.picked').dataset.key })")
    p.js("document.querySelector('#rv-note').value = 'because'; document.querySelector('#rv-go').click(); 1")
    wait(p, "document.querySelector('#rv-item') && document.querySelector('#rv-item').dataset.id === 'RS02'")
    res["sent1"] = p.js("window.__sent[0]")
    p.js("document.querySelector('.rv-opt[data-key=\"other\"] input').click(); 1")
    res["otherNeedsWords"] = p.js("document.querySelector('#rv-go').disabled")
    p.js("(() => { const t = document.querySelector('#rv-other'); t.value = 'leave it, next sprint'; t.dispatchEvent(new Event('input', { bubbles: true })); })()")
    res["otherWithWords"] = p.js("document.querySelector('#rv-go').disabled")
    p.js("document.querySelector('#rv-go').click(); 1")
    wait(p, "document.querySelector('#rv-item') && document.querySelector('#rv-item').dataset.id === 'RS03'")
    res["sent2"] = p.js("window.__sent[1]")
    res["lastLabel"] = p.js("document.querySelector('#rv-go').textContent")
    p.js("document.querySelector('.rv-opt[data-key=\"A\"] input').click(); document.querySelector('#rv-go').click(); 1")
    wait(p, "location.hash.startsWith('#workflows/')")
    res["startedGoesToTab"] = p.js("decodeURIComponent(location.hash)")
    # the page after the changes were made
    p.js("window.__sug.status = 'Applied'; window.__sug.phase = 'commit'; window.__sug.items.forEach(i => { i.result = 'Applied: done'; i.chosen = 'x'; }); document.querySelector('#rv-main').remove(); (() => { const m = document.createElement('div'); m.id = 'rv-main'; document.body.append(m); reviewPage({ name: 'Demo' }, m); })(); 1")
    wait(p, "!!document.querySelector('#rv-commit')")
    res["applied"] = p.js("({ commitHref: document.querySelector('#rv-commit').getAttribute('href'), done: !!document.querySelector('#rv-done'), rows: document.querySelectorAll('.rv-row').length })")
    p.js("window.api = window.__real.api; document.querySelector('#rv-main').remove(); location.hash = '#home'; 1")
    return res


def check_decide(p):
    """The Decide page, drawn with the page's api() stood in for: two challenges taken one at a time (the
    planner's take, the options with the recommended one marked, a rebuttal needing a reason, what each answer
    sends), the label on the last one, and the page saying the open session was told to carry on. The
    overview's "questions wait" line and the rail item. Nothing is written."""
    res = {}
    install_section_helpers(p)
    p.js("""window.__real = { api: window.api }; window.__sent = []; window.__drafted = []; window.__serverDraft = {}; localStorage.removeItem('tatty.decide.Demo');
            window.__refuse = { 'Demo - Tech Proposals.md#P2': 'P2 has been applied; it can\\'t be decided again' };
            window.__items = [
              { doc: 'Demo - Challenges.md', kind: 'challenge', id: 'CH1', state: 'open', group: 'Requirements', severity: 'blocking', title: 'A repeated trigger' },
              { doc: 'Demo - Challenges.md', kind: 'challenge', id: 'CH2', state: 'open', group: 'Requirements', severity: 'minor', title: 'Wording of R1' },
              { doc: 'Demo - Tech Proposals.md', kind: 'proposal', id: 'P2', state: 'open', group: 'Blocking decision', severity: 'blocking', title: 'Where does a failed save go?' },
              { doc: '.tt/Demo - Questions/validation-WU3.md', kind: 'question', id: 'Q1', state: 'open', group: 'Demo: WU3 engineer checks', severity: 'WU3 check 2', title: 'The panel shows a toast' }];
            window.__show = {
              CH1: { doc: 'Demo - Challenges.md', fields: { id: 'CH1', target: '[R2](<Demo - Tech Plan.md#requirements>)', assumption: 'Once per change.', why: 'Registered twice.', evidence: '`a.sh:2`',
                     question: 'Does R2 allow a second save to be a no-op?', take: 'The handler is registered on every open.', recommended: 'accept', state: 'open' },
                     options: [{ key: 'accept', title: 'Accept & change', detail: 'The plan changes.', recommended: true, needsNote: false },
                               { key: 'rebut', title: 'Rebut', detail: 'The plan stands.', recommended: false, needsNote: true },
                               { key: 'defer', title: 'Defer', detail: 'Not now.', recommended: false, needsNote: false }] },
              CH2: { doc: 'Demo - Challenges.md', fields: { id: 'CH2', target: '[[Demo - Tech Plan#^r1|R1]]', question: 'Is there a limit?', state: 'open' },
                     options: [{ key: 'accept', title: 'Accept & change', detail: '', recommended: false, needsNote: false },
                               { key: 'dismiss', title: 'Dismiss', detail: 'Minor.', recommended: false, needsNote: false }] },
              P2: { doc: 'Demo - Tech Proposals.md', fields: { id: 'P2', question: 'Where does a failed save go?', type: 'Blocking decision', status: 'Open', decides: 'CD1',
                     context: 'A save can fail on a full disk.', recommendation: 'Option A, because the panel shows toasts.', chosen: '', state: 'open' },
                     options: [{ key: 'A', title: 'Show the error', detail: 'A toast', recommended: true, needsNote: false },
                               { key: 'B', title: 'Retry quietly', detail: 'Every 5 s', recommended: false, needsNote: false },
                               { key: 'other', title: 'Something else', detail: 'Say what', recommended: false, needsNote: true }] },
              Q1: { doc: '.tt/Demo - Questions/validation-WU3.md', fields: { id: 'Q1', title: 'The panel shows a toast', ref: 'WU3 check 2',
                     context: 'Fill the disk, then save. / You should see: a toast.', take: '', decision: '', state: 'open' },
                     options: [{ key: 'passed', title: 'Passed', detail: 'It showed', recommended: true, needsNote: false },
                               { key: 'failed', title: 'Failed', detail: 'Say what you saw', recommended: false, needsNote: true }] } };
            window.api = async (path, body) => {
              if (path.startsWith('/api/items')) return { ids: { R1: { file: 'Demo - Tech Plan.md' }, R2: { file: 'Demo - Tech Plan.md' }, CD1: { file: 'Demo - Tech Plan.md' } } };
              if (path.startsWith('/api/decide/item')) { const id = new URLSearchParams(path.split('?')[1]).get('id'); return window.__show[id]; }
              if (path.startsWith('/api/decide?')) return { items: window.__items, drafts: window.__serverDraft || {} };
              if (path === '/api/decide/draft') { window.__drafted.push(body); return { kept: Object.keys(body.entries).length }; }
              if (path === '/api/decide') {
                window.__sent.push(body);
                // the toolbox refuses what window.__refuse names, once
                const results = body.answers.map(a => { const why = window.__refuse[a.doc + '#' + a.id]; delete window.__refuse[a.doc + '#' + a.id];
                                                         return why ? { doc: a.doc, id: a.id, error: why, code: 409 } : { doc: a.doc, id: a.id, ok: true }; });
                // as the server does: "decided" as each is recorded, then its coins (window.__slow ms apart)
                for (const [i, a] of body.answers.entries()) {
                  if (window.__slow) await new Promise(r => setTimeout(r, window.__slow));
                  const bad = results[i].error;
                  document.dispatchEvent(new CustomEvent('tt-event', { detail: { type: 'decided', batch: body.batch, n: i + 1, total: body.answers.length, ok: !bad, doc: a.doc, id: a.id, ts: Date.now() / 1000 } }));
                  if (window.__slow && !bad) document.dispatchEvent(new CustomEvent('tt-event', { detail: { type: 'coins', amount: 3, reason: 'Decision made', kind: 'decision', key: 'decide:' + a.id, paid: true, balance: 100 + 3 * (i + 1), ts: Date.now() / 1000 } }));
                }
                const left = results.some(r => !r.ok) ? 1 : 0;
                return { results, open: left, apply: 1, nudged: left ? null : { tag: 's-test9999', name: 'Demo : Planning' } };
              }
              return window.__real.api(path, body);
            };
            1""")
    p.js("""(() => { const m = document.createElement('div'); m.id = 'dc-main'; document.body.append(m); decidePage({ name: 'Demo' }, m); })(); 1""")
    wait(p, "!!document.querySelector('#dc-item')")
    res["first"] = p.js("""({ id: document.querySelector('#dc-item').dataset.id, h3: document.querySelector('#dc-item h3').textContent,
                             facts: [...document.querySelectorAll('.dc-facts dt')].map(t => t.innerText.trim() + ': ' + t.nextElementSibling.innerText.trim()),
                             take: (document.querySelector('.dc-take') || {}).innerText, ask: (document.querySelector('#dc-item .ask-line') || {}).innerText,
                             opts: [...document.querySelectorAll('.rv-opt')].map(o => o.innerText.replace(/\\s+/g, ' ').trim()),
                             go: document.querySelector('#dc-go').textContent, disabled: document.querySelector('#dc-go').disabled,
                             dots: document.querySelectorAll('.rv-dot').length })""")
    wait(p, "document.querySelectorAll('#dc-item a.idlink').length >= 2")
    res["links"] = p.js("""({ ask: [...document.querySelectorAll('#dc-item .dc-ask a.idlink')].map(a => a.textContent),
                              target: [...document.querySelectorAll('#dc-item .dc-facts a.idlink')].map(a => a.textContent),
                              stray: document.querySelectorAll('#dc-item a.doclink:not(.idlink)').length })""")
    p.js("document.querySelector('.rv-opt[data-key=\"rebut\"] input').click(); 1")
    res["rebutNeedsReason"] = p.js("({ disabled: document.querySelector('#dc-go').disabled, placeholder: document.querySelector('#dc-note').placeholder })")
    p.js("(() => { const t = document.querySelector('#dc-note'); t.value = 'a toast shows it'; t.dispatchEvent(new Event('input', { bubbles: true })); })()")
    res["rebutWithReason"] = p.js("document.querySelector('#dc-go').disabled")
    p.js("document.querySelector('#dc-go').click(); 1")
    wait(p, "document.querySelector('#dc-item') && document.querySelector('#dc-item').dataset.id === 'CH2'")
    res["sentAfter1"] = p.js("window.__sent.length")
    res["second"] = p.js("""({ facts: [...document.querySelectorAll('.dc-facts dt')].map(t => t.innerText.trim() + ': ' + t.nextElementSibling.innerText.trim()), go: document.querySelector('#dc-go').textContent,
                              opts: [...document.querySelectorAll('.rv-opt')].map(o => o.dataset.key) })""")
    p.js("document.querySelector('.rv-opt[data-key=\"dismiss\"] input').click(); document.querySelector('#dc-go').click(); 1")
    wait(p, "document.querySelector('#dc-item') && document.querySelector('#dc-item').dataset.id === 'P2'")
    res["sentAfter2"] = p.js("window.__sent.length")
    res["proposal"] = p.js("""({ context: (document.querySelector('.dc-context') || {}).innerText, facts: [...document.querySelectorAll('.dc-facts dt')].map(t => t.innerText.trim() + ': ' + t.nextElementSibling.innerText.trim()),
                                take: (document.querySelector('.dc-take') || {}).innerText, doc: (document.querySelector('#dc-doc') || {}).innerText,
                                opts: [...document.querySelectorAll('.rv-opt')].map(o => o.innerText.replace(/\\s+/g, ' ').trim()), go: document.querySelector('#dc-go').textContent })""")
    p.js("document.querySelector('.rv-opt[data-key=\"B\"] input').click(); document.querySelector('#dc-go').click(); 1")
    wait(p, "document.querySelector('#dc-item') && document.querySelector('#dc-item').dataset.id === 'Q1'")
    res["sentAfter3"] = p.js("window.__sent.length")
    res["question"] = p.js("""({ chips: document.querySelector('#dc-item .rv-chips').innerText.replace(/\\s+/g, ' ').trim(),
                                context: [...document.querySelectorAll('.dc-context > div')].map(x => x.innerText),
                                opts: [...document.querySelectorAll('.rv-opt')].map(o => o.innerText.replace(/\\s+/g, ' ').trim()) })""")
    p.js("document.querySelector('.rv-opt[data-key=\"failed\"] input').click(); 1")
    res["failedNeedsWords"] = p.js("({ disabled: document.querySelector('#dc-go').disabled, placeholder: document.querySelector('#dc-note').placeholder })")
    p.js("(() => { const t = document.querySelector('#dc-note'); t.value = 'a beep, no toast'; t.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#dc-go').click(); })()")
    # the last one sends all four together; the toolbox refuses P2, which comes back with its reason
    wait(p, "document.querySelector('#dc-item') && document.querySelector('#dc-item').dataset.id === 'P2' && !!document.querySelector('#dc-msg').textContent")
    res["sentAll"] = p.js("window.__sent.map(b => b.answers)")
    res["refused"] = p.js("""({ id: document.querySelector('#dc-item').dataset.id, msg: document.querySelector('#dc-msg').textContent,
                               picked: [...document.querySelectorAll('.rv-opt.picked')].map(o => o.dataset.key), dots: [...document.querySelectorAll('.rv-dot')].map(d => d.textContent),
                               go: document.querySelector('#dc-go').textContent, draft: Object.keys(JSON.parse(localStorage.getItem('tatty.decide.Demo') || '{}')) })""")
    # choose again: only P2 is sent this time
    p.js("document.querySelector('.rv-opt[data-key=\"A\"] input').click(); document.querySelector('#dc-go').click(); 1")
    wait(p, "document.querySelector('#dc-main').innerText.includes('Every one is decided')")  # (the bar holds a moment first)
    res["sentAgain"] = p.js("window.__sent.slice(1).map(b => b.answers)")
    res["draftAfter"] = p.js("localStorage.getItem('tatty.decide.Demo')")
    res["finished"] = p.js("""(() => { const a = document.querySelector('#dc-main a[href^="#workflows/"]');
                                return { text: document.querySelector('#dc-main').innerText.replace(/\\s+/g, ' ').trim().slice(0, 200), link: a ? a.getAttribute('href') : null }; })()""")
    # Choices survive leaving. A pick (Decide not pressed) is held at once in the browser and written to Tatty's home a
    # moment later; a restart of Tatty (a new port, so no browser storage) brings it back from the home; Decide's choice too.
    p.js("""window.__drafted = []; window.__serverDraft = {}; localStorage.removeItem('tatty.decide.Demo');
            window.__redo = () => { const m = document.querySelector('#dc-main'); m.replaceChildren(); decidePage({ name: 'Demo' }, m); };
            window.__redo(); 1""")
    wait(p, "!!document.querySelector('#dc-item')")
    p.js("document.querySelector('.rv-opt[data-key=\"defer\"] input').click(); 1")
    res["pickHeld"] = p.js("Object.values(JSON.parse(localStorage.getItem('tatty.decide.Demo') || '{}')).map(v => [v.key, v.decided])")
    time.sleep(0.9)
    res["pickInHome"] = p.js("window.__drafted.length ? Object.values(window.__drafted[window.__drafted.length - 1].entries).map(v => [v.key, v.decided]) : null")
    p.js("window.__serverDraft = window.__drafted[window.__drafted.length - 1].entries; localStorage.removeItem('tatty.decide.Demo'); window.__redo(); 1")
    wait(p, "!!document.querySelector('#dc-item')")
    res["afterRestart"] = p.js("""({ id: document.querySelector('#dc-item').dataset.id, picked: [...document.querySelectorAll('.rv-opt.picked')].map(o => o.dataset.key),
                                    goDisabled: document.querySelector('#dc-go').disabled })""")
    p.js("document.querySelector('#dc-go').click(); 1")  # Decide: instant, and kept too
    wait(p, "document.querySelector('#dc-item').dataset.id === 'CH2'")
    time.sleep(0.9)
    p.js("window.__serverDraft = window.__drafted[window.__drafted.length - 1].entries; localStorage.removeItem('tatty.decide.Demo'); window.__redo(); 1")
    wait(p, "!!document.querySelector('#dc-item')")
    res["decidedKept"] = p.js("""({ now: document.querySelector('#dc-item').dataset.id, dots: [...document.querySelectorAll('.rv-dot')].map(d => d.textContent),
                                    sent: window.__sent.length, entries: Object.values(window.__drafted[window.__drafted.length - 1].entries).map(v => [v.key, v.decided]) })""")
    # Sending shows how far it has got: a bar of how many are sent and how many are to go, which the server's "decided"
    # events fill one by one, and each decision's coins leave from the bar's leading edge as it moves.
    p.js("""window.__sent = []; window.__refuse = {}; window.__slow = 500; window.__drafted = []; window.__serverDraft = {};
            localStorage.removeItem('tatty.decide.Demo'); TattyWallet.setMotion(true); window.__redo(); 1""")
    wait(p, "!!document.querySelector('#dc-item')")
    for ident, key in (("CH1", "accept"), ("CH2", "accept"), ("P2", "A"), ("Q1", "passed")):
        wait(p, f"document.querySelector('#dc-item') && document.querySelector('#dc-item').dataset.id === '{ident}'")
        p.js(f"document.querySelector('.rv-opt[data-key=\"{key}\"] input').click(); document.querySelector('#dc-go').click(); 1")
    wait(p, "!!document.querySelector('#dc-bar')")
    res["barAtStart"] = p.js("({ label: document.querySelector('#dc-bar em').textContent, width: document.querySelector('#dc-bar span').style.width, line: document.querySelector('#dc-sending').innerText.trim() })")
    wait(p, "document.querySelector('#dc-bar') && document.querySelector('#dc-bar em').textContent.startsWith('2 of 4')")
    res["barHalfway"] = p.js("""(() => { const bar = document.querySelector('#dc-bar'), t = bar.getBoundingClientRect(), head = t.left + t.width * 2 / 4;
        const coins = [...document.querySelectorAll('#coin-layer .fly-coin')].map(c => parseFloat(c.style.left));
        const src = TattyWallet.source({ kind: 'decision' }), other = TattyWallet.source({ kind: 'big' });
        return { label: bar.querySelector('em').textContent, width: bar.querySelector('span').style.width, coinsFlying: coins.length,
                 coinFromTheHead: coins.some(x => Math.abs(x - head) < 3), sourceAtHead: Math.abs(src.x - head) < 3 && Math.abs(src.y - (t.top + t.height / 2)) < 2, otherKindsUnchanged: other === null }; })()""")
    wait(p, "!document.querySelector('#dc-bar')", tries=60)
    res["barDone"] = {"sourceGivenBack": p.js("TattyWallet.source === null"), "finished": p.js("document.querySelector('#dc-main').innerText.includes('Every one is decided')"),
                      "sent": p.js("window.__sent.map(b => [b.batch.length > 3, b.answers.length])")}
    p.js("window.__slow = 0; 1")
    # Sending drops the feature as it was read before (it says the decisions still wait), and the Decisions Needed
    # buttons on screen take the count the server gave back at once.
    p.js("""window.__sent = []; window.__refuse = {}; window.__drafted = []; window.__serverDraft = {}; localStorage.removeItem('tatty.decide.Demo');
            featureCache.set('Demo', { name: 'Demo', docList: [], notes: [], decide: { open: 4, apply: 0, kinds: ['challenge'] } });
            window.__liveBtn = document.createElement('a'); window.__liveBtn.className = 'live-decide'; window.__liveBtn.dataset.feature = 'Demo'; document.body.append(window.__liveBtn);
            paintDecideButton(window.__liveBtn, featureCache.get('Demo')); window.__redo(); 1""")
    res["staleBefore"] = p.js("({ cached: (featureCache.get('Demo') || {}).decide, button: window.__liveBtn.hidden ? null : window.__liveBtn.textContent })")
    wait(p, "!!document.querySelector('#dc-item')")
    for ident, key in (("CH1", "accept"), ("CH2", "accept"), ("P2", "A"), ("Q1", "passed")):
        wait(p, f"document.querySelector('#dc-item') && document.querySelector('#dc-item').dataset.id === '{ident}'")
        p.js(f"document.querySelector('.rv-opt[data-key=\"{key}\"] input').click(); document.querySelector('#dc-go').click(); 1")
    wait(p, "document.querySelector('#dc-main').innerText.includes('Every one is decided')", tries=60)
    res["afterSend"] = p.js("""(() => { const f = featureCache.get('Demo'); const r = { cachedOpen: f && f.decide ? f.decide.open : null, buttonHidden: window.__liveBtn.hidden };
                                window.__liveBtn.remove(); return r; })()""")
    # the overview line and the rail item
    res["overview"] = p.js("""(() => {
        const f = { name: "Demo", stages: [], merge: {}, review: {}, sessions: [], toolbox: true, unitList: [], events: [], docList: [], notes: [], tasks: { done: 0, total: 0 }, units: { done: 0, total: 0 },
                    decide: { open: 2, apply: 0, kinds: ['challenge'] }, sections: window.__secs({}), suggested: '', gate: null, unitGate: null };
        let o; try { o = overview(f); } catch (e) { return 'overview threw: ' + e.stack; }
        const w = o.querySelector('#decide-waiting');
        const nav = featureNav(f, null, false, {});
        const item = [...nav.querySelectorAll('.fnav-item')].find(a => a.textContent.startsWith('Decisions'));
        return { line: w ? w.closest('.sec-attn-line').innerText.replace(/\\s+/g, ' ').trim() : null, href: w ? w.getAttribute('href') : null,
                 rail: item ? item.innerText.replace(/\\s+/g, ' ').trim() : null };
      })()""")
    p.js("window.api = window.__real.api; document.querySelector('#dc-main').remove(); location.hash = '#home'; 1")
    return res


def check_debug(p):
    """Settings' Debug section (unlocked) with the page's api() stood in: coins out as well as in (fixed amounts, a typed
    amount, all of them), and the unlocks that can be locked again, each one and all, with what each sends; and the shop
    saying whose wallet it is. Nothing is written."""
    res = {}
    p.js("""window.__real = { api: window.api }; window.__calls = [];
            window.__w = { coins: 250, owned: ['polished', 'owl', 'party'], avatar: 'owl', outfit: { hat: 'party' }, log: [], project: { id: 'p1', name: 'Alpha', number: 1 },
              catalogue: { welcome: 100, rewards: {}, slots: [{ id: 'hat' }], avatars: [{ id: 'polished', name: 'Polished Tatty' }, { id: 'owl', name: 'Owl', price: 600 }],
                           items: [{ id: 'party', name: 'Party hat', slot: 'hat', price: 40 }] } };
            window.api = async (path, body) => {
              if (path === '/api/wallet') return JSON.parse(JSON.stringify(window.__w));
              if (path === '/api/debug/coins') { window.__calls.push({ coins: body.amount }); window.__w.coins = Math.max(0, window.__w.coins + body.amount); return { ok: true, ...window.__w }; }
              if (path === '/api/debug/lock') {
                window.__calls.push({ lock: body.id });
                window.__w.owned = body.id === 'all' ? ['polished'] : window.__w.owned.filter(x => x !== body.id);
                if (body.id === 'all' || body.id === 'owl') window.__w.avatar = 'polished';
                return { ok: true, ...window.__w };
              }
              return window.__real.api(path, body);
            };
            sessionStorage.setItem('tt-debug', 'x'); location.hash = '#settings'; 1""")
    wait(p, "!!document.querySelector('#debug-unlocks .debug-relock')")
    res["controls"] = p.js("""({ give: [...document.querySelectorAll('.debug-give')].map(b => b.textContent), take: [...document.querySelectorAll('.debug-take')].map(b => b.textContent),
                              buttons: ['debug-award', 'debug-take', 'debug-take-all', 'debug-relock-all'].map(id => !!document.getElementById(id)),
                              unlocks: [...document.querySelectorAll('.debug-relock')].map(b => b.textContent), blurb: document.querySelector('#debug-unlocks p').innerText })""")
    p.js("document.querySelectorAll('.debug-take')[1].click(); 1")                       # −100
    wait(p, "window.__calls.length === 1")
    p.js("document.getElementById('debug-amount').value = '30'; document.getElementById('debug-take').click(); 1")   # Take 30
    wait(p, "window.__calls.length === 2")
    p.js("document.getElementById('debug-amount').value = '-7'; document.getElementById('debug-award').click(); 1")   # a minus sign is not a take
    wait(p, "window.__calls.length === 3")
    p.js("document.getElementById('debug-take-all').click(); 1")   # asks the balance (0), then takes all of it
    wait(p, "window.__calls.length === 5")
    res["coins"] = {"sent": p.js("window.__calls"), "balance": p.js("window.__w.coins"), "said": p.js("document.getElementById('debug-said').textContent")}
    p.js("document.querySelector('.debug-relock[data-id=\"owl\"]').click(); 1")
    wait(p, "!document.querySelector('.debug-relock[data-id=\"owl\"]')")
    res["lockOne"] = {"sent": p.js("window.__calls[5]"), "left": p.js("[...document.querySelectorAll('.debug-relock')].map(b => b.textContent)"), "said": p.js("document.getElementById('debug-said').textContent")}
    p.js("document.getElementById('debug-relock-all').click(); 1")
    wait(p, "!document.querySelector('.debug-relock')")
    res["lockAll"] = {"sent": p.js("window.__calls[6]"), "text": p.js("document.querySelector('#debug-unlocks p').innerText")}
    # the shop says whose wallet it is
    p.js("window.__w.owned = ['polished', 'owl']; location.hash = '#shop'; 1")
    wait(p, "!!document.querySelector('#shop-project')")
    res["shop"] = p.js("document.querySelector('#shop-project').innerText")
    p.js("window.api = window.__real.api; sessionStorage.removeItem('tt-debug'); location.hash = '#home'; 1")
    return res


def check_modes(p):
    """Choosing a mode in the top bar while in the shop leaves the shop for that mode's home page, the mode it was
    entered from included; on a mode's own home page, choosing the mode it is in does nothing. Modes are set on the
    page (three installed), so this needs no plugins. Nothing is written."""
    res = {}
    seg = label = "[...document.querySelectorAll('.mode-switch .mode-seg')].find(b => b.offsetParent !== null && b.textContent === '%s')"
    click = lambda name: p.js((seg % name) + ".click(); 1")
    p.js("setInstalledModes(['engineering', 'design', 'production']); applyMode('engineering'); location.hash = '#shop'; 1")
    wait(p, "document.querySelector('#page-shop').classList.contains('on')")
    res["inShop"] = p.js("({ hash: location.hash, mode: currentMode, shop: document.querySelector('#page-shop').classList.contains('on') })")
    click("Engineering")  # the mode it is already in
    wait(p, "document.querySelector('#page-mode').classList.contains('on')")
    res["sameModeLeavesShop"] = p.js("({ hash: location.hash, mode: currentMode, home: document.querySelector('#page-mode').classList.contains('on'), shop: document.querySelector('#page-shop').classList.contains('on') })")
    p.js("location.hash = '#shop'; 1")
    wait(p, "document.querySelector('#page-shop').classList.contains('on')")
    click("Design")
    wait(p, "document.querySelector('#page-mode').classList.contains('on') && currentMode === 'design'")
    res["otherModeLeavesShop"] = p.js("({ hash: location.hash, mode: currentMode, colour: document.body.dataset.mode, home: document.querySelector('#page-mode').classList.contains('on'), shop: document.querySelector('#page-shop').classList.contains('on') })")
    # on a home page, the mode it is in is a no-op (nothing is redrawn)
    p.js("window.__marker = document.querySelector('#page-mode').firstChild; 1")
    click("Design")
    time.sleep(0.4)
    res["sameModeOnHomeIsQuiet"] = p.js("({ hash: location.hash, same: document.querySelector('#page-mode').firstChild === window.__marker })")
    p.js("applyMode('engineering'); location.hash = '#home'; 1")
    return res


def check_launcher(p):
    """The Hub stays the launcher: with the page's api() stood in, Open on a card asks for the project's window without
    closeHub, the page stays on the Hub (no turning into a project's page), the card shows it open with a note, a second
    project opens straight after, a window closed elsewhere turns its card back (the page looks every few seconds), and
    that look leaves a half-typed New project form alone. Nothing is opened."""
    res = {}
    card = lambda n: "{ chip: (c => c ? c.textContent : null)(document.querySelector('.hub-card[data-project=\"%s\"] .chip')), button: document.querySelector('.hub-card[data-project=\"%s\"] .actions .primary').textContent, active: document.querySelector('.hub-card[data-project=\"%s\"]').classList.contains('hub-active') }" % (n, n, n)
    p.js("""window.__real = { api: window.api }; window.__calls = [];
            const mk = (id, name, number) => ({ id, name, root: '/t/' + name, repo: '', created: 1, lastOpened: 10 - number, number, open: false, exists: true, features: 2, repoExists: false });
            window.__hub = { projects: [mk('p1', 'Alpha', 1), mk('p2', 'Beta', 2)], active: '', pending: true, locked: false, self: '', default: '/t/Tatty', picker: false };
            window.api = async (path, body) => {
              if (path === '/api/hub' && body === undefined) return JSON.parse(JSON.stringify(window.__hub));
              if (path === '/api/hub') {
                window.__calls.push(body);
                const q = window.__hub.projects.find(x => x.id === body.id); if (q) q.open = true;
                return { project: q, hub: window.__hub, window: 'started' };
              }
              if (path === '/api/llm-setup') return { tools: [], toolbox: true, winget: true };
              return window.__real.api(path, body);
            };
            hubPending = true; location.hash = '#hub'; 1""")
    wait(p, "document.querySelectorAll('#page-hub .hub-card').length === 2")
    res["before"] = {"alpha": p.js("(" + card("p1") + ")"), "beta": p.js("(" + card("p2") + ")")}
    p.js("document.querySelector('.hub-card[data-project=\"p1\"] .actions .primary').click(); 1")
    wait(p, "document.querySelector('.hub-card[data-project=\"p1\"]').classList.contains('hub-active')")
    res["afterOpen"] = {"alpha": p.js("(" + card("p1") + ")"), "sent": p.js("window.__calls[0]"), "hash": p.js("location.hash"),
                        "hubOpen": p.js("document.body.classList.contains('hub-open')"), "onHubPage": p.js("document.querySelector('#page-hub').classList.contains('on')"),
                        "note": p.js("(document.querySelector('#page-hub .home-note') || { textContent: '' }).textContent")}
    p.js("document.querySelector('.hub-card[data-project=\"p2\"] .actions .primary').click(); 1")
    wait(p, "document.querySelector('.hub-card[data-project=\"p2\"]').classList.contains('hub-active')")
    res["secondOpens"] = {"alpha": p.js("(" + card("p1") + ")"), "beta": p.js("(" + card("p2") + ")"), "calls": p.js("window.__calls.map(c => c.id)")}
    # Alpha's window is closed on its own: the Hub notices
    p.js("window.__hub.projects[0].open = false; 1")
    res["noticesClosed"] = wait(p, "!document.querySelector('.hub-card[data-project=\"p1\"]').classList.contains('hub-active')", tries=40)
    res["alphaBack"] = p.js("(" + card("p1") + ")")
    # something half typed is not wiped by that look
    p.js("""const i = document.querySelector('.hub-new input'); i.value = 'half typed'; i.dispatchEvent(new Event('input', { bubbles: true }));
            window.__hub.projects[1].open = false; 1""")
    time.sleep(7)
    res["formKept"] = {"value": p.js("document.querySelector('.hub-new input').value"), "betaStillShownOpen": p.js("document.querySelector('.hub-card[data-project=\"p2\"]').classList.contains('hub-active')")}
    p.js("document.querySelector('.hub-new input').value = ''; 1")
    res["thenCaughtUp"] = wait(p, "!document.querySelector('.hub-card[data-project=\"p2\"]').classList.contains('hub-active')", tries=40)
    p.js("window.api = window.__real.api; hubPending = false; location.hash = '#home'; 1")
    return res


def check_validate(p):
    """The Validation page, drawn with the page's api() stood in for: three checks on one page at once, a result
    for each from the list's own options, Failed needing its words, Validate sending only the checks given a
    result (the rest stay open), the session told, and the one pulsing button / rail item pointing at the page.
    Nothing is written."""
    res = {}
    install_section_helpers(p)
    p.js("""window.__real = { api: window.api }; window.__sent = []; window.__drafted = []; localStorage.removeItem('tatty.validate.Demo');
            const doc = '.tt/Demo - Questions/validation-WU1.md';
            window.__items = [1, 2, 3].map(n => ({ doc, kind: 'question', id: 'Q' + n, state: 'open', group: 'Demo: WU1 engineer checks', severity: 'WU1 check ' + n, title: 'Check ' + n + ' of R1', scope: 'validate' }));
            const opts = [{ key: 'passed', title: 'Passed', detail: 'It worked', recommended: true, needsNote: false },
                          { key: 'failed', title: 'Failed', detail: 'Say what you saw', recommended: false, needsNote: true },
                          { key: 'waived', title: 'Waived', detail: 'Say why', recommended: false, needsNote: true }];
            window.__show = {}; window.__items.forEach(i => { window.__show[i.id] = { doc, fields: { id: i.id, title: i.title, ref: i.severity, context: 'Open the panel. / Press Save, then R1 applies. / You should see: a toast.', take: 'A toast shows', decision: '', state: 'open' }, options: opts }; });
            window.api = async (path, body) => {
              if (path.startsWith('/api/items')) return { ids: { R1: { file: 'Demo - Tech Plan.md' } } };
              if (path.startsWith('/api/decide/item')) { const id = new URLSearchParams(path.split('?')[1]).get('id'); return window.__show[id]; }
              if (path.startsWith('/api/decide?')) return { items: window.__items.filter(i => i.state === 'open'), drafts: {} };
              if (path === '/api/decide/draft') { window.__drafted.push(body); return { kept: 0 }; }
              if (path === '/api/decide') {
                window.__sent.push(body);
                body.answers.forEach(a => { window.__items.find(i => i.id === a.id).state = 'apply'; });
                return { results: body.answers.map(a => ({ doc: a.doc, id: a.id, ok: true })), open: window.__items.filter(i => i.state === 'open').length, apply: body.answers.length, nudged: { tag: 's-test9999', name: 'Demo : Build' } };
              }
              return window.__real.api(path, body);
            };
            1""")
    p.js("""(() => { const m = document.createElement('div'); m.id = 'vl-main'; document.body.append(m); validatePage({ name: 'Demo' }, m); })(); 1""")
    wait(p, "document.querySelectorAll('#vl-main .vl-check').length === 3")
    res["first"] = p.js("""({ checks: document.querySelectorAll('.vl-check').length, steps: document.querySelectorAll('.vl-check')[0].querySelectorAll('.vl-steps li').length,
                             options: [...document.querySelectorAll('.vl-check')[0].querySelectorAll('.vl-opt')].map(o => o.dataset.key),
                             go: document.querySelector('#vl-go').textContent, disabled: document.querySelector('#vl-go').disabled,
                             status: document.querySelector('#vl-status').textContent })""")
    wait(p, "document.querySelectorAll('#vl-main a.idlink').length >= 3")
    res["idLinks"] = p.js("document.querySelectorAll('#vl-main .vl-check a.idlink').length")
    p.js("document.querySelector('.vl-check[data-id=\"Q1\"] input[value=\"passed\"]').click(); 1")
    res["afterPass"] = p.js("({ go: document.querySelector('#vl-go').textContent, disabled: document.querySelector('#vl-go').disabled, status: document.querySelector('#vl-status').textContent })")
    p.js("document.querySelector('.vl-check[data-id=\"Q2\"] input[value=\"failed\"]').click(); 1")
    res["failedNeedsWords"] = p.js("({ go: document.querySelector('#vl-go').textContent, msg: document.querySelector('#vl-msg').textContent, placeholder: document.querySelector('.vl-check[data-id=\"Q2\"] .vl-note').placeholder })")
    p.js("(() => { const t = document.querySelector('.vl-check[data-id=\"Q2\"] .vl-note'); t.value = 'no toast'; t.dispatchEvent(new Event('input', { bubbles: true })); })()")
    res["failedWithWords"] = p.js("({ go: document.querySelector('#vl-go').textContent, msg: document.querySelector('#vl-msg').textContent, status: document.querySelector('#vl-status').textContent })")
    p.js("document.querySelector('#vl-go').click(); 1")
    wait(p, "!!document.querySelector('.vl-sent')")
    res["sent"] = p.js("""({ answers: window.__sent.map(b => b.answers.map(a => [a.id, a.choice, a.note])), said: document.querySelector('.vl-sent').innerText,
                            link: (document.querySelector('.vl-sent a') || {}).getAttribute('href'),
                            locked: [...document.querySelectorAll('.vl-check')].map(c => c.querySelector('input:checked') ? c.querySelector('input:checked').value + (c.querySelector('input').disabled ? ' (locked)' : '') : 'open'),
                            go: document.querySelector('#vl-go').textContent, disabled: document.querySelector('#vl-go').disabled })""")
    # a draft survives leaving: a result on the last check is kept in the browser
    p.js("document.querySelector('.vl-check[data-id=\"Q3\"] input[value=\"passed\"]').click(); 1")
    res["draft"] = p.js("Object.entries(JSON.parse(localStorage.getItem('tatty.validate.Demo') || '{}')).map(([k, v]) => [k, v.key])")
    # the one button: decisions first, else validation
    res["button"] = p.js("""(() => { const f = { name: 'Demo', decide: null, validate: { open: 3, apply: 0, lists: [] } };
                                    const w = waitingOn(f); const both = waitingItems({ ...f, decide: { open: 2, apply: 0 } }).map(x => x.rail);
                                    const nav = featureNav({ ...f, docList: [], notes: [], sections: window.__secs({ build: 'doing' }) }, null, false, {}); const it = [...nav.querySelectorAll('.fnav-item')].find(a => /Validation/.test(a.innerText));
                                    return { label: w.label, n: w.n, href: w.href, both, rail: it ? it.innerText.replace(/\\s+/g, ' ') : null, pulses: it ? it.classList.contains('decide-pulse') : null,
                                             sig: decideSig({ decide: { open: 1, apply: 0 }, validate: { open: 3, apply: 2 } }) }; })()""")
    return res


def check_loading(p):
    """A feature's page is drawn before it is read: the page's api() is stood in for with a feature that takes as
    long as the test says. The frame (the rail's "← Features" and the name, an empty main, no "Reading…") is on
    screen at once; the data goes in when it arrives; a page chosen later is not overwritten by a slower one chosen
    earlier; a visit to a feature seen before is drawn from what is known; a decision written while the page is open
    is picked up (the rail's Decisions item and the overview's Decisions Needed button). Nothing is written."""
    res = {}
    install_section_helpers(p)
    p.js("""window.__real = { api: window.api }; window.__gate = {}; window.__calls = []; window.__open = 0; window.__auto = false;
            window.__feat = (name, open) => ({ name, folder: '/x/' + name, updated: Date.now() / 1000,
              docs: 0, units: { done: 0, total: 0 }, tasks: { done: 0, total: 0 }, merge: {}, review: {}, stages: [], sessions: [], toolbox: true, unitList: [], events: [],
              docList: [], notes: [], profile: null, project: '', projectFrom: '', task: null, ticket: '', ticketOnly: false, live: null,
              sections: window.__secs({}), suggested: '', gate: null, unitGate: null, validate: null,
              decide: open ? { open, apply: 0, kinds: ['challenge'] } : null });
            window.api = (path, body) => {
              window.__calls.push(path);
              if (path.startsWith('/api/feature?')) {
                const name = decodeURIComponent(path.split('name=')[1]);
                return new Promise(res => { const go = () => res(window.__feat(name, window.__open)); window.__gate[name] = go; if (window.__auto) go(); });
              }
              if (path.startsWith('/api/decide?')) return Promise.resolve({ items: Array.from({ length: window.__open }, (_, i) =>
                ({ doc: 'x - Challenges.md', kind: 'challenge', id: 'CH' + (i + 1), state: 'open', group: '', severity: 'minor', title: 'a question' })) });
              return window.__real.api(path, body);
            };
            window.__frame = () => ({ loading: !!document.querySelector('#page-feature .fpage.loading'), name: (document.querySelector('#page-feature .fnav h3') || {}).textContent || null,
                                      back: !!document.querySelector('#page-feature .fnav-back'), main: (document.querySelector('#page-feature .fmain') || { innerText: null }).innerText,
                                      overview: !!document.querySelector('#page-feature .overview'), reading: /Reading the feature|Looking for features/.test(document.body.innerText),
                                      decisions: [...document.querySelectorAll('#page-feature .fnav-item')].some(a => a.textContent.startsWith('Decisions')),
                                      throbber: !!document.querySelector('#page-feature .fmain .sp'), busy: !document.querySelector('#busy').hidden,
                                      button: !!document.querySelector('#page-feature #decide-waiting') });
            1""")
    # a feature not seen before: the frame at once, then the data
    p.js("location.hash = '#feature/Alpha'; 1")
    wait(p, "window.__gate.Alpha")
    res["frameAtOnce"] = p.js("window.__frame()")
    p.js("window.__gate.Alpha(); 1")
    wait(p, "document.querySelector('#page-feature .overview')")
    res["loaded"] = p.js("window.__frame()")
    # the same feature again: drawn from what is known without waiting for the read, which comes after
    p.js("location.hash = '#home'; 1")
    time.sleep(0.5)
    p.js("window.__gate = {}; window.__calls = []; location.hash = '#feature/Alpha'; 1")
    wait(p, "window.__gate.Alpha")
    res["fromCache"] = p.js("window.__frame()")
    # a slow read of Alpha must not land on Beta, chosen after it
    p.js("location.hash = '#feature/Beta'; 1")
    wait(p, "window.__gate.Beta")
    p.js("window.__gate.Alpha(); 1")
    time.sleep(0.5)
    res["slowAlphaThenBeta"] = p.js("window.__frame()")
    p.js("window.__gate.Beta(); 1")
    wait(p, "document.querySelector('#page-feature .overview')")
    res["beta"] = p.js("window.__frame()")
    # a decision written while the page is open: found without a reload
    p.js("window.__open = 2; window.__auto = true; pollDecisions(); 1")
    wait(p, "window.__frame().decisions")
    res["pickedUp"] = p.js("window.__frame()")
    wait(p, "document.querySelector('#busy').hidden")
    res["busyAtRest"] = p.js("window.__frame().busy")
    res["throbberTurns"] = p.js("(() => { const t = document.createElement('span'); t.className = 'sp-ring'; document.body.append(t); const a = getComputedStyle(t).animationName; t.remove(); return a; })()")
    res["railItem"] = p.js("[...document.querySelectorAll('#page-feature .fnav-item')].find(a => a.textContent.startsWith('Decisions')).innerText.replace(/\\\\s+/g, ' ').trim()")
    # and the way to the Decide page is the page it says
    p.js("document.querySelector('#decide-waiting').click(); 1")
    wait(p, "location.hash.endsWith('/decide')")
    time.sleep(0.5)
    res["decideRoute"] = p.js("({ hash: location.hash, onDecide: !!document.querySelector('#page-feature .dc-page'), name: (document.querySelector('#page-feature .fnav h3') || {}).textContent })")
    # Back on a workflow tab once everything is decided: a rail drawn from the cache before the decisions were sent
    # is read again and drawn anew, even when the cache has caught up already (the poll compares with what the rail
    # was drawn with, not with the cache).
    p.js("location.hash = '#home'; 1")
    wait(p, "document.querySelector('#page-home').classList.contains('on') && !document.querySelector('#page-feature').classList.contains('on')")
    wait(p, "document.querySelector('#page-home').children.length > 0 && document.querySelector('#busy').hidden")  # (the features list drawn: it would draw over the rail)
    time.sleep(1)
    p.js("""window.__auto = true; window.__open = 2;
            window.__tabRail = f => { const r = documentsRail(featureNav(f, null, false, { side: true }), f.name); document.querySelector('#page-home').replaceChildren(r); return r; };
            window.__railDecide = () => { const a = [...document.querySelectorAll('#page-home .fnav-item')].find(a => a.textContent.startsWith('Decisions')); return a ? a.innerText.replace(/\\\\s+/g, ' ').trim() : null; };
            window.__tabRail(window.__feat('Beta', 2)); window.__open = 0; featureCache.set('Beta', window.__feat('Beta', 0)); pollDecisions(); 1""")
    res["tabRailStale"] = {"caughtUp": wait(p, "!!document.querySelector('#page-home .frail .fnav') && !window.__railDecide()"), "decide": p.js("window.__railDecide()"),
                           "sig": p.js("((document.querySelector('#page-home .fnav') || {}).dataset || {}).sig || null")}
    # A read asked for while one is going is not lost, and what comes back goes into the rail on screen then (the tab
    # was drawn again from the old cache meanwhile), not the one it was asked for.
    p.js("""window.__auto = false; window.__gate = {}; window.__calls = []; window.__tabRail(window.__feat('Beta', 2)); refreshRail(); 1""")
    wait(p, "window.__gate.Beta")
    p.js("""window.__first = window.__gate.Beta; window.__gate = {}; window.__tabRail(window.__feat('Beta', 2)); refreshRail(); window.__first(); 1""")
    res["tabRailRedrawn"] = {"caughtUp": wait(p, "!!document.querySelector('#page-home .frail .fnav') && !window.__railDecide()"), "decide": p.js("window.__railDecide()")}
    res["tabRailAskedAgain"] = wait(p, "!!window.__gate.Beta")
    p.js("window.__auto = true; if (window.__gate.Beta) window.__gate.Beta(); 1")
    time.sleep(0.3)
    res["tabRailAfter"] = {"decide": p.js("window.__railDecide()"), "reads": p.js("window.__calls.filter(c => c.startsWith('/api/feature?')).length")}
    p.js("window.api = window.__real.api; location.hash = '#home'; 1")
    return res


def check_new_panel(p, page, button, form):
    """The list page's "create new": no form on the page, the cards first, and the
    form in a panel from the right that Esc, x and the dimmed page each close."""
    res = {}
    root = f"#page-{page}"
    res["formOnPage"] = p.js(f"!!document.querySelector('{root} {form}')")
    res["cardsFirst"] = p.js(f"(document.querySelector('{root} .fgrid') || document.querySelector('{root} .empty-state')).getBoundingClientRect().top")
    for how in ("Esc", "x", "shade"):
        p.js(f"document.querySelector('{button}').click(); 1")
        res[how + "Open"] = p.js(f"!!document.querySelector('.spanel {form}') && document.activeElement.closest('.spanel') !== null")
        if how == "Esc":
            p.js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1")
        elif how == "x":
            p.js("document.querySelector('.spanel-head button').click(); 1")
        else:
            p.js("document.querySelector('.sshade').click(); 1")
        res[how + "Closed"] = p.js("!document.querySelector('.spanel') && !document.querySelector('.sshade')")
    return res


def check_tasks(p):
    """The production mode's task boards, with real mouse input: the boards list,
    a board's columns, a card dragged to another column and back, a reorder in a
    column and back, a backlog card dragged onto the board and back, Alt+arrows,
    the task panel (Write/Preview, Cancel, Esc), the backlog list and the
    Completed page under both motion settings. Every move is undone and the done
    column is never used, so each task's file ends as it began (board.json's
    order may not: Alt+left puts a card at the end of its column)."""
    res = {}
    p.call("Emulation.setDeviceMetricsOverride", width=1400, height=900, deviceScaleFactor=1, mobile=False)
    was = p.js("({ modes: installedModes, mode: currentMode })")
    p.js("setInstalledModes(['engineering', 'production']); applyMode('engineering'); 1")
    res["navInEngineering"] = p.js("!document.querySelector('.pnav a[data-page=tasks]').classList.contains('hidden')")
    p.js("location.hash = '#tasks'; 1")
    wait(p, "currentMode === 'production' && document.querySelectorAll('#page-tasks .task-board-card, #page-tasks .empty-state').length > 0")
    res["navInProduction"] = p.js("!document.querySelector('.pnav a[data-page=tasks]').classList.contains('hidden')")
    res["list"] = p.js("[...document.querySelectorAll('#page-tasks .task-board-card')].map(c => c.innerText.replace(/\\s+/g, ' ').trim())")
    res["newPanel"] = check_new_panel(p, "tasks", "#new-task-board", "#new-task-board-form")
    if not res["list"]:
        return {**res, "board": "no board to open"}
    name = p.js("document.querySelector('#page-tasks .task-board-card').dataset.board")
    p.js("document.querySelector('#page-tasks .task-board-card').click(); 1")
    wait(p, "document.querySelectorAll('#tasks-board .tcard').length > 0")
    cols = "[...document.querySelectorAll('#tasks-board .tcol[data-col]')].map(c => c.dataset.col + ':' + [...c.querySelectorAll('.tcard')].map(x => x.dataset.id).join(','))"
    res["board"] = {"columns": p.js("[...document.querySelectorAll('#tasks-board .tcol h3')].map(h => h.textContent)"), "cards": p.js(cols),
                    "clear": p.js("document.querySelector('#tasks-clear').textContent")}
    status = lambda tid: p.js(f"api('/api/tasks/task?name=' + encodeURIComponent({json.dumps(name)}) + '&id={tid}').then(d => d.status)")
    centre = lambda sel: p.js(f"(() => {{ const n = document.querySelector({json.dumps(sel)}); if (!n) return null; const r = n.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }})()")
    settle = lambda: (time.sleep(0.6), wait(p, "!document.querySelector('.tghost')"))

    # a card dragged from the first column to the second, then back
    first, second = p.js("[...document.querySelectorAll('#tasks-board .tcol[data-col^=c]')].slice(0, 2).map(c => c.dataset.col)")
    tid = p.js(f"document.querySelector('.tcol[data-col={first}] .tcard').dataset.id")
    a, b = centre(f".tcol[data-col={first}] .tcard[data-id='{tid}']"), centre(f".tcol[data-col={second}] .tcards")
    drag(p, a[0], a[1], b[0], b[1])
    settle()
    res["dragAcross"] = {"id": tid, "status": status(tid), "inSecond": p.js(f"!!document.querySelector('.tcol[data-col={second}] .tcard[data-id=\"{tid}\"]')"),
                         "live": p.js("document.querySelector('#tasks-live').textContent")}
    a, b = centre(f".tcard[data-id='{tid}']"), centre(f".tcol[data-col={first}] .tcard")
    drag(p, a[0], a[1], b[0], b[1] - 12)  # onto the top half of the first card: before it
    settle()
    res["dragBack"] = {"status": status(tid), "cards": p.js(cols)}

    # a reorder in the first column, and back
    ids = p.js(f"[...document.querySelectorAll('.tcol[data-col={first}] .tcard')].map(x => x.dataset.id)")
    if len(ids) >= 2:
        a, b = centre(f".tcard[data-id='{ids[0]}']"), p.js(f"(() => {{ const r = document.querySelector('.tcard[data-id=\"{ids[1]}\"]').getBoundingClientRect(); return [r.left + r.width / 2, r.bottom - 4]; }})()")
        drag(p, a[0], a[1], b[0], b[1] + 2)
        settle()
        res["reorder"] = p.js(f"[...document.querySelectorAll('.tcol[data-col={first}] .tcard')].map(x => x.dataset.id)")
        a, b = centre(f".tcard[data-id='{ids[0]}']"), centre(f".tcard[data-id='{ids[1]}']")
        drag(p, a[0], a[1], b[0], b[1] - 12)
        settle()
        res["reorderBack"] = p.js(f"[...document.querySelectorAll('.tcol[data-col={first}] .tcard')].map(x => x.dataset.id)")

    # the backlog rail: a card onto the board, and back
    if p.js("!document.querySelector('.tcol.trail')"):
        p.js("document.querySelector('#tasks-rail').click(); 1")
    back = p.js("(document.querySelector('.tcol.trail .tcard') || {}).dataset?.id || ''")
    if back:
        a, b = centre(f".tcol.trail .tcard[data-id='{back}']"), centre(f".tcol[data-col={first}] .tcards")
        drag(p, a[0], a[1], b[0], b[1] + 200)
        settle()
        res["fromBacklog"] = {"id": back, "status": status(back)}
        a, b = centre(f".tcard[data-id='{back}']"), centre(".tcol.trail .tcard")
        drag(p, a[0], a[1], b[0], b[1] - 12)
        settle()
        res["toBacklog"] = {"status": status(back), "railFirst": p.js("document.querySelector('.tcol.trail .tcard').dataset.id")}

    # Alt+→ and Alt+← on a focused card
    def key(k, code, vk):
        for kind in ("rawKeyDown", "keyUp"):
            p.call("Input.dispatchKeyEvent", type=kind, key=k, code=code, windowsVirtualKeyCode=vk, modifiers=1)
    p.js(f"document.querySelector('.tcard[data-id=\"{tid}\"]').focus(); 1")
    key("ArrowRight", "ArrowRight", 39)
    time.sleep(0.8)
    res["altRight"] = {"status": status(tid), "focused": p.js("(document.activeElement || {}).dataset?.id || ''"),
                       "live": p.js("document.querySelector('#tasks-live').textContent")}
    key("ArrowLeft", "ArrowLeft", 37)
    time.sleep(0.8)
    res["altLeft"] = {"status": status(tid), "cards": p.js(cols)}

    # a click (no movement) opens the panel; Write / Preview; Cancel; Esc
    a = centre(f".tcard[data-id='{tid}']")
    mouse(p, "mousePressed", a[0], a[1])
    mouse(p, "mouseReleased", a[0], a[1])
    wait(p, "!!document.querySelector('.tpanel #task-title')")
    res["panel"] = p.js("""({ hash: decodeURIComponent(location.hash), title: document.querySelector('#task-title').value,
                             status: document.querySelector('#task-status').selectedOptions[0].textContent,
                             preview: !document.querySelector('#task-preview').hidden, previewText: document.querySelector('#task-preview').innerText.slice(0, 60),
                             start: !!document.querySelector('#task-start'),
                             workdirPicker: !!document.querySelector('#task-workdir'),
                             startOff: [document.querySelector('#task-start')].map(b => b && b.disabled),
                             sections: document.querySelectorAll('.tsection').length })""")
    p.js("document.querySelector('#task-write').click(); document.querySelector('#task-desc').value += ' (typed)'; 1")
    res["write"] = p.js("({ textarea: !document.querySelector('#task-desc').hidden, preview: document.querySelector('#task-preview').hidden })")
    p.js("document.querySelector('#task-show').click(); 1")
    res["previewTyped"] = p.js("document.querySelector('#task-preview').innerText.includes('(typed)')")
    p.js("window.confirm = () => true; document.querySelector('#task-cancel').click(); 1")
    res["cancelled"] = p.js("!document.querySelector('.tpanel') && !decodeURIComponent(location.hash).includes('/task/')")
    p.js("location.hash = location.hash + '/task/new'; 1")
    wait(p, "!!document.querySelector('.tpanel #task-title')")
    res["new"] = p.js("({ save: document.querySelector('#task-save').textContent, focus: document.activeElement.id })")
    # Write it for me: the choices and their tooltips, a run (the server's stand-in model answers), the answer in
    # the box and in Preview, Undo, and nothing saved. Closing it unsaved leaves the board's files as they were.
    res["ai"] = p.js("""({ button: !!document.querySelector('#task-write-ai'),
                           shape: [...document.querySelectorAll('#task-ai-shape button')].map(b => [b.textContent, b.title.length > 20, b.classList.contains('on')]),
                           context: [...document.querySelectorAll('#task-ai-context button')].map(b => [b.textContent, b.title.length > 20, b.disabled]) })""")
    p.js("document.querySelector('#task-write-ai').click(); 1")
    res["aiEmpty"] = p.js("document.querySelector('#task-ai-note').textContent")
    p.js("""const t = document.querySelector('#task-title'); t.value = 'Pause menu'; t.dispatchEvent(new Event('input', { bubbles: true }));
            document.querySelector('#task-write').click(); document.querySelector('#task-desc').value = 'Esc opens it'; 1""")
    p.js("document.querySelector('#task-ai-shape-criteria').click(); 1")
    res["aiShapePicked"] = p.js("document.querySelector('#task-ai-shape-criteria').classList.contains('on') && !document.querySelector('#task-ai-shape-both').classList.contains('on')")
    # reading the project: the folder is the person's to choose (empty here: the fixture board has none), kept for next time
    p.js("document.querySelector('#task-ai-context-project').click(); 1")
    res["aiFolderRow"] = p.js("""({ row: !!document.querySelector('#task-ai-where'), input: document.querySelector('#task-ai-folder').value,
                                    browse: !!document.querySelector('#task-ai-browse'), tip: document.querySelector('#task-ai-folder').title.length > 20 })""")
    p.js("document.querySelector('#task-write-ai').click(); 1")
    res["aiNoFolder"] = p.js("document.querySelector('#task-ai-note').textContent")
    p.js("""const f = document.querySelector('#task-ai-folder'); f.value = 'C:/Windows'; f.dispatchEvent(new Event('input', { bubbles: true }));
            document.querySelector('#task-write-ai').click(); 1""")
    wait(p, "document.querySelector('#task-desc').value.includes('A fuller description.')", 150)
    res["aiProjectDone"] = p.js("""({ desc: document.querySelector('#task-desc').value.slice(0, 22),
                                     remembered: JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('tt-task-read:')).map(([, v]) => v)),
                                     folderKept: document.querySelector('#task-ai-folder').value })""")
    p.js("document.querySelector('#task-write-undo').click(); document.querySelector('#task-ai-context-board').click(); 1")
    res["aiBoardAgain"] = p.js("({ row: !!document.querySelector('#task-ai-where'), desc: document.querySelector('#task-desc').value })")
    p.js("document.querySelector('#task-write-ai').click(); 1")
    res["aiRunning"] = p.js("({ button: document.querySelector('#task-write-ai').disabled, stop: !!document.querySelector('#task-write-stop') })")
    wait(p, "document.querySelector('#task-desc').value.includes('A fuller description.')", 150)
    res["aiDone"] = p.js("""({ desc: document.querySelector('#task-desc').value, preview: !document.querySelector('#task-preview').hidden,
                             previewHead: !!document.querySelector('#task-preview h3, #task-preview h4'), note: document.querySelector('#task-ai-note').textContent,
                             undo: !!document.querySelector('#task-write-undo'), button: document.querySelector('#task-write-ai').disabled })""")
    p.js("document.querySelector('#task-write-undo').click(); 1")
    res["aiUndone"] = p.js("({ desc: document.querySelector('#task-desc').value, undo: !!document.querySelector('#task-write-undo') })")
    p.js("window.confirm = () => true; 1")
    p.js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); 1")
    res["closedByEsc"] = p.js("!document.querySelector('.tpanel') && !document.querySelector('.tshade')")

    # the backlog list, and Completed (its cheer is there whatever the motion setting)
    p.js("document.querySelector('.ttab[data-view=backlog]').click(); 1")
    wait(p, "!!document.querySelector('.tlist-page')")
    res["backlog"] = p.js("[...document.querySelectorAll('.tlist .tcard')].map(x => x.dataset.id)")
    for media in ("reduce", "no-preference"):
        p.call("Emulation.setEmulatedMedia", features=[{"name": "prefers-reduced-motion", "value": media}])
        p.js("location.hash = '#tasks/' + encodeURIComponent(" + json.dumps(name) + ") + '/completed'; 1")
        wait(p, "!!document.querySelector('#tasks-cheer')")
        res["completed-" + media] = p.js("""({ total: document.querySelector('#tasks-total').textContent,
                                               stats: [...document.querySelectorAll('.tstat')].map(s => s.innerText.replace(/\\s+/g, ' ')),
                                               cheer: document.querySelector('#tasks-cheer').textContent,
                                               bars: document.querySelectorAll('#tasks-weeks .tbar').length,
                                               barHeights: [...document.querySelectorAll('#tasks-weeks .tbar')].map(b => b.style.height).filter(h => h !== '3px'),
                                               rows: [...document.querySelectorAll('.tdone-list .tcard')].map(x => x.dataset.id),
                                               groups: [...document.querySelectorAll('.tgroup')].map(g => g.textContent) })""")
        p.js("location.hash = '#tasks/' + encodeURIComponent(" + json.dumps(name) + "); 1")
        wait(p, "!!document.querySelector('#tasks-board')")
    p.js(f"setInstalledModes({json.dumps(was['modes'])}); applyMode({json.dumps(was['mode'])}); location.hash = '#home'; 1")
    return res


def check_diff(p):
    """The Code Diff section of the Demo feature: its Task Status gets T03 In Progress (put
    back afterwards), a session is started (no terminal opens) and reports one edit, and the
    page's section is read: the rail item, the red and green cells, the progress bar and the
    task's chip. It writes to Demo's Task Status, so a throwaway root and home only."""
    p.js("window.__r = null; api('/api/root').then(r => { window.__r = r; }); 1")
    wait(p, "!!window.__r")
    status = Path(p.js("window.__r.features")) / "Demo" / "Demo - Task Status.md"
    if not status.is_file():
        return {"error": "no Demo - Task Status.md in " + str(status.parent)}
    original = status.read_bytes()
    res = {}
    try:
        rows = original.decode("utf-8").split("\n")
        status.write_bytes("\n".join(r.replace("| Implemented |", "| In Progress |") if r.startswith("| T03 ") else r
                                     for r in rows).encode("utf-8"))
        p.js("""window.__t = null; window.__err = '';
                api('/api/start', { name: 'Demo', section: 'build', project: window.__r.root }).then(a =>
                  api('/api/hello', { session: 'sess-diff', tag: a.tag }).then(() =>
                    api('/api/change', { tag: a.tag, tool: 'Edit', agent: 'a1', file: 'src/greet.sh', type: 'update',
                      hunks: [{ oldStart: 3, oldLines: 1, newStart: 3, newLines: 1, lines: ['-echo hi', '+echo hello'] }] }))
                  .then(() => { window.__t = a.tag; }))
                .catch(e => { window.__err = String(e.message || e); window.__t = ''; }); 1""")
        wait(p, "window.__t !== null")
        res["started"] = p.js("window.__err || window.__t")
        p.js("location.hash = '#feature/Demo/code-diff'; 1")
        wait(p, "document.querySelectorAll('.diff-page td.code.del').length > 0")
        res["section"] = p.js("""({ hash: decodeURIComponent(location.hash),
              rail: (document.querySelector('.fnav > .fnav-item.on span') || {}).textContent || '',
              railItems: [...document.querySelectorAll('.fnav > .fnav-item span:first-child')].map(s => s.textContent),
              del: document.querySelectorAll('td.code.del').length, add: document.querySelectorAll('td.code.add').length,
              progress: (document.querySelector('.diff-page .bar em') || {}).textContent || '',
              line: (document.querySelector('.diff-page .diff-line') || {}).textContent || '',
              chips: [...document.querySelectorAll('.diff-task-head')].map(h => ((h.querySelector('code') || {}).textContent || '') + ': ' + ((h.querySelector('.chip') || {}).textContent || '')) })""")
        p.js("location.hash = '#home'; api('/api/bye', { tag: window.__t }); 1")
    finally:
        status.write_bytes(original)
    return res


def check_settings(p):
    """The Settings page's model sections and the Start panel's picker, against the
    toolbox the server was started with: the LLM connections table, the workflow
    session setting, the step table (a step's model changed and put back), and a
    model picker drawn on the page. Changes the toolbox's model choices (its tt-config),
    so only ever on a server with a throwaway TT_CONFIG_DIR."""
    res = {}
    p.js("location.hash = '#settings'; 1")
    # the step table comes after the connections and the catalog: several seconds on a fresh server
    wait(p, "!!document.querySelector('#llm-table') && !!document.querySelector('#step-coder-model') && !!document.querySelector('#set-sessionModel option:nth-child(2)')", tries=160)
    res["connections"] = p.js("""[...document.querySelectorAll('#llm-table tr[id]')].map(r => r.id + ': ' + r.children[1].textContent)""")
    res["sessionModels"] = p.js("""[...document.querySelectorAll('#set-sessionModel option')].map(o => o.value + (o.disabled ? ' (disabled)' : ''))""")
    res["steps"] = p.js("document.querySelectorAll('#step-table tr[id]').length")
    res["noSessionRow"] = p.js("!document.querySelector('#step-session')")
    # a step is offered the model families only; a specific version is for the session (the setting above)
    res["stepModels"] = p.js("[...document.querySelectorAll('#step-coder-model option')].map(o => o.value)")
    # the session can have no blank model: every Start that chooses none starts on it
    res["sessionBlankDisabled"] = p.js("(o => !!o && o.value === '' && o.disabled)(document.querySelector('#set-sessionModel option'))")
    # a specific version is listed indented under its alias (no-break spaces), with the catalog's own id
    res["sessionVersionsListed"] = p.js("[...document.querySelectorAll('#set-sessionModel option')].some(o => o.textContent.startsWith('\\u00a0'))")
    # change one step's model, as a person would, and wait for the table to redraw with it marked; then put it back
    coder = p.js("document.querySelector('#step-coder-model').value")
    other = "claude:haiku" if coder != "claude:haiku" else "claude:opus"
    p.js("""(() => { const s = document.querySelector('#step-coder-model'); s.value = '%s'; s.dispatchEvent(new Event('change')); return 1; })()""" % other)
    res["changed"] = wait(p, "document.querySelector('#step-coder.current') && document.querySelector('#step-coder-model').value === '%s'" % other)
    p.js("""(() => { const s = document.querySelector('#step-coder-model'); s.value = '%s'; s.dispatchEvent(new Event('change')); return 1; })()""" % coder)
    res["restored"] = wait(p, "!document.querySelector('#step-coder.current') && document.querySelector('#step-coder-model').value === '%s'" % coder)
    # a model picker, as a Start panel draws it
    p.js("""(() => { const m = modelPicker('zz'); m.node.id = 'zz-holder'; document.body.append(m.node); return 1; })()""")
    wait(p, "document.querySelectorAll('#zz-model option').length > 1")
    res["picker"] = p.js("""({ blank: document.querySelector('#zz-model option').textContent,
                              models: [...document.querySelectorAll('#zz-model option')].map(o => o.value + (o.disabled ? ' (disabled)' : '')),
                              efforts: [...document.querySelectorAll('#zz-effort option')].map(o => o.value),
                              fields: document.querySelector('#zz-holder') ? 1 : 0 })""")
    p.js("""(() => { const s = document.querySelector('#zz-model'); s.value = 'claude:opus'; s.dispatchEvent(new Event('change')); return 1; })()""")
    res["opusEfforts"] = p.js("[...document.querySelectorAll('#zz-effort option')].map(o => o.value)")
    # a specific version can be picked, and shows indented under its alias
    p.js("""(() => { const s = document.querySelector('#zz-model');
      const v = [...s.options].find(o => o.textContent.startsWith('\\u00a0') && !o.disabled);
      if (v) { s.value = v.value; s.dispatchEvent(new Event('change')); } return 1; })()""")
    res["versionPicked"] = p.js("""({ value: document.querySelector('#zz-model').value,
                                     label: (document.querySelector('#zz-model option:checked') || {}).textContent || '',
                                     efforts: [...document.querySelectorAll('#zz-effort option')].map(o => o.value) })""")
    p.js("document.querySelector('#zz-holder').remove(); 1")
    # the panel an update leaves, from sample answers: the server to restart with a session going,
    # and sessions only (a toolbox update): no button then
    p.js("""(() => {
      const s = { tag: 's-1', name: 'Demo : Build', feature: 'Demo', status: 'running', stale: true };
      const a = restartPanel({ installed: '99.0.0', running: '0.11.0', restart: { server: true, sessions: [s], stale: 1, openQuestions: 0, busy: 0, cached: true } });
      const b = restartPanel({ installed: '', running: '0.11.0', restart: { server: false, sessions: [s], stale: 1, openQuestions: 0, busy: 0, cached: false } });
      const c = restartPanel({ installed: '', running: '0.11.0', restart: { server: false, sessions: [], stale: 0, openQuestions: 0, busy: 0, cached: false } });
      a.id = 'zz-restart-a'; b.id = 'zz-restart-b'; document.body.append(a, b); window.__noPanel = c === null; return 1; })()""")
    res["restartServer"] = p.js("""({ text: document.querySelector('#zz-restart-a').innerText.replace(/\\s+/g, ' '),
                                     button: !!document.querySelector('#zz-restart-a #update-restart') })""")
    res["restartSessionsOnly"] = p.js("""({ text: document.querySelector('#zz-restart-b').innerText.replace(/\\s+/g, ' '),
                                          button: !!document.querySelector('#zz-restart-b #update-restart') })""")
    res["nothingToRestart"] = p.js("window.__noPanel")
    p.js("document.querySelector('#zz-restart-a').remove(); document.querySelector('#zz-restart-b').remove(); 1")
    res["sectionSkills"] = check_section_skills(p)
    return res


def check_section_skills(p):
    """The settings page's "Skills for each section" table, drawn by sectionSkillSettings() with the page's api()
    stood in for (nothing is saved): a project override made, edited and reset on the explore row, your own default
    edited, and the older merge skill setting shown on the merge row and cleared by Use the default."""
    res = {}
    p.js("""(() => {
      window.__realApi = window.api; window.__ss = [];
      const st = { user: {}, project: {}, merge: 'old-merge' };
      const skills = [{ id: 'tt-familiarise', label: 'Familiarise' }, { id: 'tt-familiarisation-doc', label: 'Familiarisation doc' }, { id: 'tatty:merge', label: 'Merge' }];
      window.api = async (path, body) => {
        if (path === '/api/hub') return { projects: [{ id: 'p1', name: 'Proj', open: true }] };
        if (path === '/api/merge/skill') { if (body) { window.__ss.push({ path, ...body }); st.merge = body.skill; } return { skill: st.merge }; }
        if (path === '/api/settings') { window.__ss.push({ path, ...body }); st.user = body.sectionSkills; return { sectionSkills: st.user }; }
        if (path.startsWith('/api/section-skills')) {
          if (body) { window.__ss.push({ path, ...body }); if (body.skills) st.project[body.section] = body.skills; else delete st.project[body.section]; return { table: { ...st.project } }; }
          return { skills, defaults: { explore: ['tt-familiarise', 'tt-familiarisation-doc'], merge: ['tatty:merge'] }, user: st.user, project: st.project };
        }
        return window.__realApi(path, body);
      };
      const h = document.createElement('div'); h.id = 'zz-ss'; h.append(sectionSkillSettings()); document.body.append(h); return 1; })()""")
    wait(p, "!!document.querySelector('#zz-ss #section-skills-merge .dim')")
    row = lambda k: "document.querySelector('#zz-ss #section-skills-%s')" % k
    text = lambda k: row(k) + ".innerText.replace(/\\s+/g, ' ')"
    res["mergeLegacy"] = p.js(text("merge"))
    p.js("document.querySelector('#use-default-merge').click(); 1")
    wait(p, "!!document.querySelector('#override-merge')")
    res["mergeCleared"] = {"text": p.js(text("merge")), "sent": p.js("window.__ss.filter(x => x.path === '/api/merge/skill')")}
    # a project override of the explore row, made, edited (a skill added), then reset
    p.js("window.__ss = []; document.querySelector('#override-explore').click(); 1")
    wait(p, "!!document.querySelector('#use-default-explore')")
    res["overridden"] = p.js("window.__ss")
    p.js("""(() => { const s = [...document.querySelectorAll('#zz-ss #section-skills-explore td')][2].querySelector('select'); s.value = 'tatty:merge'; s.dispatchEvent(new Event('change')); return 1; })()""")
    wait(p, "window.__ss.length === 2")
    res["edited"] = p.js("window.__ss[1]")
    p.js("document.querySelector('#use-default-explore').click(); 1")
    wait(p, "!!document.querySelector('#override-explore')")
    res["reset"] = p.js("window.__ss[2]")
    # your own default, edited on the same row
    p.js("""(() => { const s = [...document.querySelectorAll('#zz-ss #section-skills-explore td')][1].querySelector('select'); s.value = 'tatty:merge'; s.dispatchEvent(new Event('change')); return 1; })()""")
    wait(p, "window.__ss.length === 4")
    res["userEdited"] = p.js("window.__ss[3]")
    p.js("window.api = window.__realApi; document.querySelector('#zz-ss').remove(); 1")

    problems = []
    if "old-merge" not in res["mergeLegacy"]:
        problems.append("the merge row did not show the older merge skill")
    if "old-merge" in res["mergeCleared"]["text"] or res["mergeCleared"]["sent"] != [{"path": "/api/merge/skill", "skill": ""}]:
        problems.append("Use the default did not clear the older merge skill: %r" % res["mergeCleared"])
    o = res["overridden"][0] if res["overridden"] else {}
    if (o.get("path"), o.get("section"), o.get("skills"), o.get("project")) != ("/api/section-skills", "explore", ["tt-familiarise", "tt-familiarisation-doc"], "p1"):
        problems.append("the override sent %r" % res["overridden"])
    if res["edited"].get("skills") != ["tt-familiarise", "tt-familiarisation-doc", "tatty:merge"]:
        problems.append("the edited override sent %r" % res["edited"])
    if res["reset"].get("skills") is not None or res["reset"].get("section") != "explore":
        problems.append("the reset sent %r" % res["reset"])
    if res["userEdited"].get("sectionSkills", {}).get("explore") != ["tt-familiarise", "tt-familiarisation-doc", "tatty:merge"]:
        problems.append("your default's edit sent %r" % res["userEdited"])
    res["problems"] = problems
    return res


def check_qa(p):
    """The QA mode, with real clicks on a throwaway root whose server has a stand-in claude (TATTY_CLAUDE) and
    the toolbox's qa plugin: the home, a bug described, drafted and saved, a feature taken to a plan, its areas
    drafted, results marked, a failure raised as a bug, and the dashboard's counts. It writes bugs and plans,
    so a throwaway root and home only. Expects a feature named T-0001 under features/."""
    res = {}
    p.call("Emulation.setDeviceMetricsOverride", width=1400, height=900, deviceScaleFactor=1, mobile=False)
    p.js("setInstalledModes(['engineering', 'qa']); applyMode('engineering'); 1")
    res["navInEngineering"] = p.js("!document.querySelector('.pnav a[data-page=qa]').classList.contains('hidden')")
    p.js("location.hash = '#qa'; 1")
    wait(p, "currentMode === 'qa' && !!document.querySelector('#page-qa .qa-home')")
    res["mode"] = p.js("document.body.dataset.mode")
    res["navInQa"] = p.js("!document.querySelector('.pnav a[data-page=qa]').classList.contains('hidden')")
    res["home"] = p.js("""({ head: document.querySelector('#page-qa h2').textContent,
                           plans: document.querySelectorAll('#page-qa .qa-plan').length,
                           bugRows: document.querySelectorAll('#page-qa tr[data-bug]').length,
                           note: (document.querySelector('#page-qa .home-note') || {}).textContent || '' })""")

    # a bug: described, drafted by the (stand-in) model, checked, saved
    p.js("document.querySelector('#qa-new-bug').click(); 1")
    wait(p, "!!document.querySelector('#qa-desc')")
    p.js("document.querySelector('#qa-desc').value = 'login retry does nothing'; document.querySelector('#qa-draft').click(); 1")
    wait(p, "document.querySelector('#qa-f-title').value !== ''", 60)
    res["draft"] = p.js("""({ title: document.querySelector('#qa-f-title').value, severity: document.querySelector('#qa-f-severity').value,
                            steps: document.querySelector('#qa-f-steps').value, notStated: [...document.querySelectorAll('.qa-notstated .chip')].map(c => c.textContent),
                            msg: document.querySelector('#qa-msg').textContent })""")
    # the same work in a Claude session (a dry run: the server only says what it would open)
    p.js("document.querySelector('.qa-session').click(); 1")
    wait(p, "/^Opened a Claude session/.test(document.querySelector('#qa-msg').textContent)")
    res["session"] = p.js("document.querySelector('#qa-msg').textContent")
    p.js("document.querySelector('#qa-f-feature').value = 'T-0001'; document.querySelector('#qa-save').click(); 1")
    wait(p, "/^#qa\\/bug\\/BUG-/.test(location.hash)")
    wait(p, "!!document.querySelector('#qa-copy')")
    res["saved"] = p.js("""({ hash: location.hash, h2: document.querySelector('#page-qabug h2').textContent,
                            status: document.querySelector('#qa-status-set').value, steps: document.querySelector('#qa-f-steps').value })""")
    p.js("(() => { const s = document.querySelector('#qa-status-set'); s.value = 'Confirmed'; s.dispatchEvent(new Event('change')); })(); 1")
    wait(p, "document.querySelector('#qa-msg').textContent === 'Status set.'")
    res["statusSet"] = p.js("document.querySelector('#qa-msg').textContent")
    # Create in Jira (needs the server signed in to a stand-in Jira, tools/jira-stub.py, that answers ABC-77): the key lands on the bug and the controls go
    p.js("document.querySelector('#qa-jira-project').value = 'abc'; document.querySelector('#qa-jira-create').click(); 1")
    wait(p, "document.querySelector('#qa-jira').value === 'ABC-77'", 60)
    res["jira"] = p.js("""({ key: document.querySelector('#qa-jira').value, createHidden: document.querySelector('#qa-jira-create').hidden,
                            projectHidden: document.querySelector('#qa-jira-project').hidden, msg: document.querySelector('#qa-msg').textContent,
                            remembered: localStorage.getItem('tt-qa-jira-project') })""")
    p.js("location.hash = '#qa'; 1")
    wait(p, "document.querySelectorAll('#page-qa tr[data-bug]').length > 0")
    res["homeAfterBug"] = p.js("[...document.querySelectorAll('#page-qa tr[data-bug]')].map(r => r.innerText.replace(/\\s+/g, ' ').trim())")

    # a feature under test: start, draft the areas, mark results
    p.js("document.querySelector('#qa-feature').value = 'T-0001'; document.querySelector('#qa-start').click(); 1")
    wait(p, "!!document.querySelector('#qa-plan-draft')")
    res["empty"] = p.js("({ hash: location.hash, draft: !!document.querySelector('#qa-plan-draft'), addArea: !!document.querySelector('#qa-area-add') })")
    p.js("document.querySelector('#qa-plan-draft').click(); 1")
    wait(p, "document.querySelectorAll('.qa-area').length > 0", 80)
    res["dashboard"] = p.js("""({ areas: [...document.querySelectorAll('.qa-area')].map(a => a.innerText.replace(/\\s+/g, ' ').trim()),
                                 tiles: [...document.querySelectorAll('.tstat')].map(t => t.innerText.replace(/\\s+/g, ' ').trim()),
                                 notSpecified: (document.querySelector('.qa-step ul') || {}).innerText || '' })""")
    p.js("document.querySelector('.qa-area').click(); 1")
    wait(p, "document.querySelectorAll('.qa-item').length > 0")
    res["area"] = p.js("[...document.querySelectorAll('.qa-item')].map(i => i.dataset.item + ' ' + i.className)")
    p.js("document.querySelector('.qa-item[data-item=\"A1.1\"] .qa-res-pass').click(); 1")
    wait(p, "!!document.querySelector('.qa-item.done[data-item=\"A1.1\"]')")
    p.js("(() => { const i = document.querySelector('.qa-item[data-item=\"A1.2\"]'); i.querySelector('.qa-note').value = 'nothing happened'; i.querySelector('.qa-res-fail').click(); })(); 1")
    wait(p, "!!document.querySelector('.qa-item.bad[data-item=\"A1.2\"] .qa-raise')")
    res["marked"] = p.js("[...document.querySelectorAll('.qa-item')].map(i => i.dataset.item + ' ' + i.className + ' ' + i.querySelector('.qa-note').value)")

    # the failure raised as a bug: the form starts filled in, and the item points at the bug once it is saved
    p.js("document.querySelector('.qa-item[data-item=\"A1.2\"] .qa-raise').click(); 1")
    wait(p, "location.hash === '#qa/bug/new' && document.querySelector('#qa-f-title').value !== ''")
    res["raised"] = p.js("""({ title: document.querySelector('#qa-f-title').value, source: document.querySelector('#qa-f-source').value,
                             feature: document.querySelector('#qa-f-feature').value, actual: document.querySelector('#qa-f-actual').value,
                             steps: document.querySelector('#qa-f-steps').value })""")
    p.js("document.querySelector('#qa-save').click(); 1")
    res["raisedSaved"] = wait(p, "/^#qa\\/bug\\/BUG-02/.test(location.hash)")
    p.js("location.hash = '#qa/test/T-0001/A1'; 1")
    wait(p, "!!document.querySelector('.qa-item[data-item=\"A1.2\"] a[href^=\"#qa/bug/\"]')")
    res["linked"] = p.js("(document.querySelector('.qa-item[data-item=\"A1.2\"] a[href^=\"#qa/bug/\"]') || {}).textContent || ''")
    p.js("location.hash = '#qa/test/T-0001'; 1")
    wait(p, "document.querySelectorAll('.tstat').length > 0")
    time.sleep(0.4)
    res["final"] = p.js("""({ tiles: [...document.querySelectorAll('.tstat')].map(t => t.innerText.replace(/\\s+/g, ' ').trim()),
                             bar: (document.querySelector('#page-qaplan .bar span') || {style: {}}).style.width,
                             barClass: (document.querySelector('#page-qaplan .bar') || {}).className,
                             bugs: [...document.querySelectorAll('.qa-fails a')].map(a => a.textContent) })""")
    p.js("location.hash = '#mode'; 1")
    wait(p, "!!document.querySelector('#page-mode .mode-tile')")
    res["modeTiles"] = p.js("[...document.querySelectorAll('#page-mode .mode-tile strong')].map(s => s.textContent)")
    return res


def check_brainstorm(p):
    """Design mode's Brainstorm, with real mouse input where a person clicks: the nav item, the tile and the list (Cards and
    Rows), a new brainstorm, the whole feature's session (Start, the playback, a quick pick, the Overview written and three
    sections proposed), a proposal kept from the preview, its planning session (a question, a pick, the playback, the
    section written on the notepad with Undo), a second rewrite with only its change marked, Undo, the person's own edit on
    the notepad, and Export into Documents. Its replies come from a stand-in claude (tools/fixtures/claude-brainstorm.sh).
    It writes a brainstorm and a document under the root: a throwaway root and home only, on a server started with
    TATTY_CLAUDE=<tools/fixtures/claude-brainstorm.sh> and a toolbox new enough for Tatty's model settings.
    `failed` lists the checks that did not hold."""
    res = {"checks": {}}
    try:
        brainstorm_steps(p, res)
    except Exception as e:  # report how far it got
        res["error"] = str(e)[:400]
    res["failed"] = [k for k, v in res["checks"].items() if not v]
    return res


def brainstorm_steps(p, res):
    ck = res["checks"]
    where = lambda sel: p.js(f"(() => {{ const n = document.querySelector({json.dumps(sel)}); n.scrollIntoView({{block: 'center'}}); const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }})()")

    def press(sel):
        click(p, *where(sel))
        time.sleep(0.25)

    def pick(label):  # a quick pick, by its words
        sel = f"[...document.querySelectorAll('.bs-pick')].find(b => b.textContent === {json.dumps(label)})"
        if not p.js(f"!!{sel}"):
            return False
        xy = p.js(f"(() => {{ const r = {sel}.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }})()")
        click(p, *xy)
        return True

    has_pick = lambda label: f"[...document.querySelectorAll('.bs-pick')].some(b => b.textContent === {json.dumps(label)})"
    view_text = "(document.querySelector('#bspad-view') || {innerText: ''}).innerText"
    name = "Walk brainstorm"
    href = "#brainstorm/" + name.replace(" ", "%20")
    p.call("Emulation.setDeviceMetricsOverride", width=1500, height=900, deviceScaleFactor=1, mobile=False)
    p.js("localStorage.removeItem('tt-brainstorms-view'); localStorage.removeItem('tt-notepad-mode'); location.hash = '#brainstorms'; 1")
    ck["the list opens"] = wait(p, "!!document.querySelector('#new-brainstorm') && !document.querySelector('#new-brainstorm').disabled", 120)
    ck["Brainstorm is in the design mode's nav"] = p.js("document.body.dataset.mode === 'design' && !!document.querySelector('.pnav a[data-page=brainstorms].on')")
    ck["it is a tile on the design home"] = p.js("(async () => { location.hash = '#mode'; await new Promise(r => setTimeout(r, 700)); const ok = !!document.querySelector('#page-mode a[href=\"#brainstorms\"]'); location.hash = '#brainstorms'; await new Promise(r => setTimeout(r, 500)); return ok; })()")
    wait(p, "!!document.querySelector('#new-brainstorm')")
    press("#new-brainstorm")
    ck["New brainstorm opens a panel"] = wait(p, "!!document.querySelector('#new-brainstorm-form')")
    p.js(f"document.querySelector('#brainstorm-name').value = {json.dumps(name)}; 1")
    press("#brainstorm-go")
    ck["a new brainstorm opens on its feature page"] = wait(p, f"location.hash === {json.dumps(href)} && !!document.querySelector('#bs-start')", 80)
    ck["in three panes: the parts, a preview, the whole feature's session"] = p.js("!!document.querySelector('.bs-three .bs-rail') && !!document.querySelector('.bs-three .bs-mid .bs-preview') && !!document.querySelector('.bs-three .bs-chat .chat')")
    ck["the Overview is picked, with nothing written yet"] = p.js("document.querySelector('.bs-item.on').dataset.part === 'overview' && !!document.querySelector('.bs-preview .bs-empty')")

    # the planning session's width: dragged wider by the divider on its left edge, kept, and reset by a double-click
    chat_w = "Math.round(document.querySelector('.bs-three .bs-chat').getBoundingClientRect().width)"
    p.js("localStorage.removeItem('tt-bs-chat-w'); 1")
    w0 = p.js(chat_w)
    x, y = where(".bs-three .bs-div")
    drag(p, x, y, x - 300, y)
    time.sleep(0.3)
    w1 = p.js(chat_w)
    ck["dragging the divider gives the session more of the page"] = abs(w1 - (w0 + 300)) <= 8
    ck["and the width is kept"] = abs(int(p.js("localStorage.getItem('tt-bs-chat-w') || 0")) - w1) <= 8
    x, y = where(".bs-three .bs-div")
    drag(p, x, y, 40, y)
    time.sleep(0.3)
    ck["but never so wide the text has no room"] = p.js("document.querySelector('.bs-three .bs-mid').getBoundingClientRect().width >= 295")
    p.js("(() => { const d = document.querySelector('.bs-three .bs-div'); d.focus(); d.dispatchEvent(new KeyboardEvent('keydown', {key: 'End', bubbles: true})); return 1; })()")
    time.sleep(0.2)
    ck["the arrow and End keys move it too"] = abs(p.js(chat_w) - 300) <= 4
    p.js("document.querySelector('.bs-three .bs-div').dispatchEvent(new MouseEvent('dblclick', {bubbles: true})); 1")
    time.sleep(0.3)
    ck["a double-click puts it back"] = abs(p.js(chat_w) - w0) <= 4 and not p.js("localStorage.getItem('tt-bs-chat-w')")

    # the whole feature's session: Start, the playback, Yes
    press("#bs-start")
    ck["Start sends the first message, and the playback comes back with quick picks"] = wait(p, has_pick("Mostly"), 120)
    ck["the reply is Tatty's, with no block showing"] = p.js("(() => { const m = [...document.querySelectorAll('.bs-chat .chat-msg.claude')].pop(); return !!m && m.querySelector('.who').textContent === 'Tatty' && !m.textContent.includes('tatty-brainstorm'); })()")
    # the session's live line: what the server sees running, and a way to open the conversation in a terminal
    ck["the session's live line says it is connected and idle"] = wait(p, "(() => { const l = document.querySelector('.bs-chat .chat-live'); return !!l && l.dataset.state === 'idle' && l.textContent.includes('Connected'); })()")
    ck["with Open in terminal"] = p.js("(() => { const b = document.querySelector('.bs-chat .chat-live .chat-terminal'); return !!b && b.textContent === 'Open in terminal'; })()")
    pick("Yes")
    ck["after a yes, three sections are proposed"] = wait(p, "document.querySelectorAll('.bs-item.proposed').length === 3", 120)
    ck["the Overview is written, and previewed"] = wait(p, "document.querySelector('.bs-preview .bs-text').innerText.includes('Out of scope')")
    ck["the reply says what it changed"] = p.js("[...document.querySelectorAll('.bs-note .bs-ok')].some(n => n.textContent.includes('Text rewritten') && n.textContent.includes('3 proposed'))")
    ck["the bar counts them"] = p.js("[...document.querySelectorAll('.bs-bar .chip')].some(c => c.textContent === '3 proposed')")
    ck["a quick pick that names a section is a way to it"] = wait(p, has_pick("Queue slots →"))

    # the Overview's open question: set aside and restored, then settled in a thread of its own, edited in the tray,
    # and worked into the text
    press(".bs-item[data-part=overview]")
    ck["an open question in the summary can be acted on"] = wait(p, "[...document.querySelectorAll('.bs-preview .bs-qi')].some(li => li.querySelector('.bs-q').textContent === 'Does VIP add slots?' && li.querySelectorAll('.bs-q-acts button').length === 4)")
    press(".bs-preview .bs-qi .bs-q-dismiss")
    ck["Not helpful sets it aside"] = wait(p, "!document.querySelector('.bs-preview .bs-qi') && (document.querySelector('.bs-preview .bs-set-aside > summary') || {}).textContent === '1 set aside as not helpful'", 40)
    press(".bs-preview .bs-set-aside > summary")
    ck["the questions set aside unfold under their count"] = wait(p, "[...document.querySelectorAll('.bs-preview .bs-aside-list li .bs-q')].map(s => s.textContent).join('|') === 'Does VIP add slots?'")
    press(".bs-preview .bs-aside-list .bs-q-restore")
    ck["Restore opens it again"] = wait(p, "[...document.querySelectorAll('.bs-preview .bs-qi .bs-q')].some(s => s.textContent === 'Does VIP add slots?') && !document.querySelector('.bs-preview .bs-set-aside')", 40)
    shown_chat = "document.querySelector('.bs-chatbox > .bs-chat:not([hidden]) .chat')"
    press(".bs-preview .bs-qi .bs-q-talk")
    ck["Talk it through opens a thread in a tab beside the planning session"] = wait(p, "(() => { const t = document.querySelector('.bs-tabs:not([hidden]) .bs-tab.on button[role=tab]'); return !!t && t.title === 'Does VIP add slots?' && document.querySelectorAll('.bs-tabs .bs-tab').length === 2; })()", 60)
    ck["its first message goes at once"] = wait(p, f"(() => {{ const c = {shown_chat}; return !!c && [...c.querySelectorAll('.chat-msg.you .text')].map(n => n.textContent).join('|') === 'Let\\'s settle this question.'; }})()", 60)
    ck["the thread asks, with quick picks"] = wait(p, has_pick("Four"), 120)
    ck["the question says it is in a thread"] = p.js("[...document.querySelectorAll('.bs-preview .bs-qi')].some(li => /In a thread/.test(li.textContent))")
    pick("Two")
    ck["once agreed, the thread says the answer waits in the tray"] = wait(p, f"(() => {{ const c = {shown_chat}; return !!c && [...c.querySelectorAll('.bs-note .bs-ok')].some(n => n.textContent.includes('waits in the tray')); }})()", 120)
    ck["the tray holds it, settled in a thread"] = wait(p, "(() => { const t = document.querySelector('.bs-preview #bs-tray'); return !!t && t.querySelectorAll('.bs-tray-card').length === 1 && t.textContent.includes('VIP players get two more queue slots.') && t.textContent.includes('Settled in a thread'); })()", 60)
    ck["the question is marked answered, and its tab ticked"] = p.js("[...document.querySelectorAll('.bs-preview .bs-qi')].some(li => li.textContent.includes('✓ Answered')) && !!document.querySelector('.bs-tab .bs-tab-mark.ok')")
    press(".bs-preview .bs-tray-card .bs-tray-acts button.linkish")
    ck["Edit turns the answer into a box"] = wait(p, "!!document.querySelector('.bs-preview .bs-tray-card textarea')")
    p.js("(() => { const b = document.querySelector('.bs-preview .bs-tray-card textarea'); b.value = 'VIP players get two more queue slots, shown with a crown.'; b.dispatchEvent(new Event('input', {bubbles: true})); return 1; })()")
    press(".bs-preview .bs-tray-card button.primary")
    ck["saved, it is the person's"] = wait(p, "(() => { const t = document.querySelector('.bs-preview #bs-tray'); return !!t && t.textContent.includes('shown with a crown.') && t.textContent.includes('Typed by you'); })()", 40)
    press(".bs-tabs .bs-tab button[role=tab]")
    ck["the first tab is the planning session again"] = wait(p, f"(() => {{ const c = {shown_chat}; return !!c && !!c.closest('.bs-chat') && !c.closest('.bs-chat').previousElementSibling.matches('.bs-chat'); }})()", 20)
    press("#bs-merge")
    ck["Work in writes the answers into the text"] = wait(p, "document.querySelector('.bs-preview .bs-text').innerText.includes('shown with a crown.')", 120)
    ck["and empties the tray, and the question leaves the list"] = wait(p, "!document.querySelector('.bs-preview #bs-tray') && ![...document.querySelectorAll('.bs-preview .bs-qi .bs-q')].some(s => s.textContent === 'Does VIP add slots?')", 40)
    ck["the page says it was worked in"] = wait(p, "(document.querySelector('.bs-note-line') || {textContent: ''}).textContent === 'Worked 1 answer into the text.'", 20)
    press(".bs-tabs .bs-tab-x")
    ck["closing the thread takes its tab away"] = wait(p, "!!document.querySelector('.bs-tabs[hidden]')", 40)

    # a proposal, kept from the preview
    press(".bs-item[data-part=queue]")
    ck["a proposed section previews with Keep and Drop"] = wait(p, "document.querySelector('.bs-title').textContent.startsWith('Queue slots') && [...document.querySelectorAll('.bs-acts button')].map(b => b.textContent).join('|') === '✓ Keep|✕ Drop'")
    press(".bs-acts button.primary")
    ck["kept, it is an idea"] = wait(p, "!document.querySelector('.bs-item[data-part=queue]').classList.contains('proposed') && !!document.querySelector('#bs-open')")
    press("#bs-open")
    ck["its planning session opens on the section's page"] = wait(p, f"location.hash === {json.dumps(href + '/queue')} && !!document.querySelector('#bs-start')", 80)
    ck["the contents rail marks where you are"] = p.js("document.querySelector('.bs-section .bs-item.on').dataset.part === 'queue'")
    ck["the text is on the notepad"] = p.js("!!document.querySelector('.bs-textpage .np')")

    # a message half written in the session's box is kept while you go to another section and back
    p.js("(() => { const b = document.querySelector('.bs-chat .chat-box'); b.value = 'Half a thought'; b.dispatchEvent(new Event('input', {bubbles: true})); return 1; })()")
    press(".bs-item[data-part=timers]")
    ck["another section opens"] = wait(p, f"location.hash === {json.dumps(href + '/timers')} && !!document.querySelector('.bs-chat .chat-box')", 60)
    ck["with its own box, empty"] = wait(p, "document.querySelector('.bs-chat .chat-box').value === ''")
    ck["looking at a proposed section doesn't keep it"] = p.js("document.querySelector('.bs-item[data-part=timers]').classList.contains('proposed')")
    press(".bs-item[data-part=queue]")
    ck["back again, the half-written message is still there"] = wait(p, f"location.hash === {json.dumps(href + '/queue')} && (document.querySelector('.bs-chat .chat-box') || {{}}).value === 'Half a thought'", 60)
    p.js("(() => { const b = document.querySelector('.bs-chat .chat-box'); b.value = ''; b.dispatchEvent(new Event('input', {bubbles: true})); return 1; })()")
    ck["emptied, it is forgotten"] = p.js(f"!localStorage.getItem('tt-bs-draft:' + {json.dumps(name)} + ':queue')")

    # the section's session: a question, a pick, the playback, yes
    press("#bs-start")
    ck["it asks a question, with quick picks"] = wait(p, has_pick("Five"), 120)
    pick("Five")
    ck["the answer is played back"] = wait(p, has_pick("Not quite"), 120)
    ck["a message sent leaves no draft behind"] = p.js(f"!localStorage.getItem('tt-bs-draft:' + {json.dumps(name)} + ':queue') && document.querySelector('.bs-chat .chat-box').value === ''")
    pick("Yes")
    ck["after a yes, the section is written"] = wait(p, f"{view_text}.includes('five slots')", 120)
    ck["it can be undone, from the chat and above the text"] = wait(p, "!!document.querySelector('#bs-undo') && !!document.querySelector('.bs-note .bs-undo')")
    ck["a first text is all new: nothing is marked"] = p.js("document.querySelectorAll('#bspad-view .np-mark').length === 0")
    ck["the summary is above the text"] = p.js("document.querySelector('.bs-textpage .bs-sum').textContent.startsWith('Five slots')")
    pick("Yes, drag them")
    ck["a second rewrite"] = wait(p, f"{view_text}.includes('Reordering')", 120)
    ck["marks only what it changed"] = wait(p, "document.querySelectorAll('#bspad-view .np-mark').length === 2 && [...document.querySelectorAll('#bspad-view .np-mark')].every(m => /Reordering|drag/.test(m.innerText))")
    press("#bs-undo")
    ck["Undo puts the text back"] = wait(p, f"!{view_text}.includes('Reordering') && {view_text}.includes('five slots')", 60)

    # renamed in place, from the ✎ beside its name
    press(".bs-crumb .bs-rename")
    ck["the ✎ beside its name opens a box"] = wait(p, "(document.querySelector('.bs-rename-box') || {}).value === 'Queue slots'")
    p.js("(() => { const b = document.querySelector('.bs-rename-box'); b.value = 'Queue and slots'; b.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true})); return 1; })()")
    ck["Enter renames it, in the bar and the rail"] = wait(p, "(document.querySelector('.bs-crumb .bs-name') || {}).textContent === 'Queue and slots' && document.querySelector('.bs-item[data-part=queue]').textContent.includes('Queue and slots')", 40)

    # the person's own edit, on the notepad
    press("#bspad .np-top [data-mode=edit]" if p.js("!!document.querySelector('#bspad .np-top [data-mode=edit]')") else ".bs-textpage .np-top [data-mode=edit]")
    ok = wait(p, "!!document.querySelector('#bspad-edit') && !document.querySelector('#bspad-edit').hidden")
    p.js("(() => { const t = document.querySelector('#bspad-edit'); t.value += '\\n\\nMy own line.\\n'; t.dispatchEvent(new Event('input', {bubbles: true})); return 1; })()")
    url = "'/api/brainstorm/text?name=' + encodeURIComponent(" + json.dumps(name) + ") + '&section=queue'"
    ck["the person's own edit is saved by itself"] = ok and wait(p, f"(async () => (await api({url})).text.includes('My own line.'))()", 40)

    # the export
    p.js(f"location.hash = {json.dumps(href)}; 1")
    wait(p, "!!document.querySelector('#bs-export')", 80)
    press("#bs-export")
    ck["Export writes a document in Documents"] = wait(p, "!!document.querySelector('.bs-note-line a')", 60)
    doc = name + " - Feature Design"
    ck["with the Overview and the section in it"] = p.js(f"(async () => {{ const d = await api('/api/document?name=' + encodeURIComponent({json.dumps(doc)})); return d.text.includes('## Overview') && d.text.includes('## Queue and slots') && d.text.includes('My own line.'); }})()")
    ck["and the export is up to date"] = wait(p, "[...document.querySelectorAll('.bs-bar .chip')].some(c => c.textContent === 'Exported · up to date')")

    # the list, as Cards and as Rows
    p.js("location.hash = '#brainstorms'; 1")
    ck["the list shows it as a card"] = wait(p, f"[...document.querySelectorAll('.bs-lcard strong')].some(s => s.textContent === {json.dumps(name)})", 60)
    press(".bs-seg button:not(.on)")
    ck["or as rows"] = wait(p, f"[...document.querySelectorAll('.bs-row strong')].some(s => s.textContent === {json.dumps(name)})")
    ck["and the choice is kept"] = p.js("localStorage.getItem('tt-brainstorms-view') === 'rows'")
    p.js("localStorage.removeItem('tt-brainstorms-view'); 1")


def check_documents(p):
    """Design mode's Documents, with real mouse input: the nav item and the list, a new document, text typed and
    saved by itself, a passage selected in the preview and commented on (the Comment button, the card, the mark in
    the text, the same after a reload), a review run by a stand-in claude (tools/fixtures/claude-design-review.sh,
    which writes two suggestions through design-review.sh), Accept, the wording edited, Confirm, and the added text
    marked in the preview (and the mark switched off and on), then Take to a feature (a new feature whose Ticket is the document)
    and Break into user stories (a board, and its draft run). It writes a document, a feature and a board under the root and runs the
    toolbox's design-review.sh: a throwaway root and home only, on a server started with
    TATTY_CLAUDE=<tools/fixtures/claude-design-review.sh> and TATTY_TOOLBOX=<a toolbox with tt-design-review>.
    `failed` lists the checks that did not hold."""
    res = {"checks": {}}
    try:
        documents_steps(p, res)
    except Exception as e:  # report how far it got
        res["error"] = str(e)[:400]
    res["failed"] = [k for k, v in res["checks"].items() if not v]
    return res


def documents_steps(p, res):
    ck = res["checks"]
    where = lambda sel: p.js(f"(() => {{ const n = document.querySelector({json.dumps(sel)}); n.scrollIntoView({{block: 'center'}}); const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }})()")

    def press(sel):
        click(p, *where(sel))
        time.sleep(0.25)

    name = "Walk documents"
    text = "# Bag\\n\\n## Pickup\\n\\nWalking over an item puts it in the bag.\\n\\n## Sorting\\n\\nBy rarity.\\n"
    p.call("Emulation.setDeviceMetricsOverride", width=1400, height=900, deviceScaleFactor=1, mobile=False)
    p.js("localStorage.removeItem('tt-notepad-mode'); location.hash = '#documents'; 1")
    ck["the list opens"] = wait(p, "!!document.querySelector('#new-document') && !document.querySelector('#new-document').disabled", 120)
    ck["Documents is in the design mode's nav"] = p.js("document.body.dataset.mode === 'design' && !!document.querySelector('.pnav a[data-page=documents].on')")
    ck["it is a tile on the design home"] = p.js("(async () => { location.hash = '#mode'; await new Promise(r => setTimeout(r, 700)); const ok = !!document.querySelector('#page-mode a[href=\"#documents\"]'); location.hash = '#documents'; await new Promise(r => setTimeout(r, 500)); return ok; })()")
    press("#new-document")
    ck["New document opens a panel"] = wait(p, "!!document.querySelector('#new-document-form')")
    p.js(f"document.querySelector('#document-name').value = {json.dumps(name)}; 1")
    press("#new-document-form button[type=submit]")
    ck["a new document opens on the notepad"] = wait(p, "!!document.querySelector('#docpad-edit')", 80)
    ck["with no review yet, and a button to make one"] = p.js("(document.querySelector('#dr-run') || {}).textContent === 'Review this document' && !document.querySelector('.dr-card')")
    url = "'/api/document?name=' + encodeURIComponent(" + json.dumps(name) + ")"
    p.js(f"(() => {{ const t = document.querySelector('#docpad-edit'); t.value = \"{text}\"; t.dispatchEvent(new Event('input', {{bubbles: true}})); return 1; }})()")
    ck["typed text is saved by itself"] = wait(p, f"(async () => (await api({url})).text === document.querySelector('#docpad-edit').value)()", 40)

    # a comment, from a selection in the preview
    press(".np-top [data-mode=view]")
    ck["the preview shows the document"] = wait(p, "document.querySelector('#docpad-view').innerText.includes('Walking over an item')")
    p.js("""(() => { const p = [...document.querySelectorAll('#docpad-view p')].find(p => p.textContent.includes('Walking')); const r = document.createRange();
             r.setStart(p.firstChild, 8); r.setEnd(p.firstChild, 24); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
             document.querySelector('#docpad-view').dispatchEvent(new MouseEvent('mouseup', {bubbles: true})); return 1; })()""")
    ck["a selection offers the Comment button, by it"] = wait(p, "!document.querySelector('#dr-fab').hidden")
    press("#dr-fab")
    ck["it opens a comment box with the passage"] = wait(p, "!!document.querySelector('#dr-new-comment') && document.querySelector('#dr-comments .dr-quote').textContent === 'over an item put'")
    p.js("document.querySelector('#dr-new-comment').value = 'What if the bag is full?'; 1")
    press("#dr-save-comment")
    ck["the comment is a card"] = wait(p, "document.querySelectorAll('#dr-comments .dr-comment-card:not(.new)').length === 1")
    ck["and a mark on the passage in the text"] = p.js("(document.querySelector('#docpad-view mark.dr-comment') || {}).textContent === 'over an item put'")
    ck["kept under the heading it is under"] = p.js(f"(async () => (await api({url})).comments[0].heading === 'Pickup')()")
    press("#docpad-view mark.dr-comment")
    ck["a click on the mark finds its card"] = p.js("!!document.querySelector('.dr-comment-card.flash')")
    ck["no style attributes on the page (the CSP)"] = p.js("document.querySelectorAll('#docpad-view [style], #dr-comments [style], #dr-review [style]').length === 0")

    # a reload brings the comment back on its passage
    p.js("location.reload(); 1")
    time.sleep(1.5)
    ck["after a reload"] = wait(p, "!!document.querySelector('#docpad-view') && !!document.querySelector('#docpad-view mark.dr-comment')", 120)
    ck["the comment is still on its passage"] = p.js("document.querySelector('#docpad-view mark.dr-comment').textContent === 'over an item put'")

    # a review, and a decision on one of its suggestions
    press("#dr-run")
    ck["a run shows what it is doing"] = wait(p, "!!document.querySelector('#dr-run-strip') || document.querySelectorAll('.dr-card.open').length > 0", 40)
    ck["the suggestions arrive"] = wait(p, "document.querySelectorAll('.dr-card.open').length === 2", 240)
    ck["each says where it would go"] = p.js("[...document.querySelectorAll('.dr-card.open')].every(c => c.textContent.includes('Goes'))")
    ck["the run's end is said, with its cost"] = wait(p, "document.querySelector('#dr-note').textContent.startsWith('Added 2 suggestions')", 20)
    press(".dr-card[data-id=DR01] [data-act=accept]")
    ck["Accept opens the wording to edit"] = wait(p, "!!document.querySelector('.dr-card.accepted textarea') && document.querySelector('.dr-card.accepted .dr-where').value === 'Pickup'", 60)
    p.js("""(() => { const t = document.querySelector('.dr-card.accepted textarea'); t.value = 'When the bag is full the item stays on the ground.\\n\\nA message says "Bag full".';
             t.dispatchEvent(new Event('input', {bubbles: true})); return 1; })()""")
    ck["the edit is saved"] = wait(p, "document.querySelector('.dr-card.accepted .dr-saved').textContent === 'Saved'", 160)
    ck["and marked edited"] = p.js(f"(async () => (await api({url})).review.items[0].edited === true)()")
    ck["the document has not changed yet"] = p.js(f"(async () => !(await api({url})).text.includes('Bag full'))()")
    press(".dr-card.accepted [data-act=confirm]")
    ck["Confirm adds it to the document"] = wait(p, f"(async () => (await api({url})).text.includes('A message says \"Bag full\".'))()", 160)
    ck["and marks it in the preview"] = wait(p, "document.querySelectorAll('.np-mark').length === 1 && document.querySelector('.np-mark').innerText.includes('Bag full')", 40)
    ck["after its section, before the next"] = p.js("""(() => { const t = document.querySelector('#docpad-view').innerText; return t.indexOf('Walking') < t.indexOf('Bag full') && t.indexOf('Bag full') < t.indexOf('Sorting'); })()""")
    ck["the comment is still marked"] = p.js("document.querySelectorAll('#docpad-view mark.dr-comment').length === 1")
    ck["the suggestion is under Added"] = wait(p, "document.querySelectorAll('.dr-card.added').length === 1 && document.querySelectorAll('.dr-card.open').length === 1", 40)
    ck["the document file is plain markdown (no marks in it)"] = p.js(f"(async () => {{ const t = (await api({url})).text; return !t.includes('np-mark') && !t.includes('<mark') && !t.includes('DR01'); }})()")
    press("#dr-show-marks")
    ck["the highlight can be turned off"] = wait(p, "document.querySelectorAll('.np-mark').length === 0", 20)
    press("#dr-show-marks")
    ck["and on"] = wait(p, "document.querySelectorAll('.np-mark').length === 1", 20)
    press(".dr-card.open [data-act=reject]")
    ck["Reject puts it under Rejected, where it can be reopened"] = wait(p, "document.querySelectorAll('details.dr-group .dr-card.rejected').length === 1 && !!document.querySelector('.dr-card.rejected [data-act=reopen]')", 40)

    # taking it on: to a feature, and to a User Stories board
    ck["the header offers both"] = p.js("!!document.querySelector('#doc-to-feature') && !!document.querySelector('#doc-to-stories')")
    press("#doc-to-feature")
    ck["Take to a feature opens a panel, titled with the document's name"] = wait(p, f"!!document.querySelector('#doc-feature-form') && document.querySelector('#doc-feature-title').value === {json.dumps(name)}")
    press("#doc-feature-go")
    ck["and opens the new feature"] = wait(p, "location.hash.startsWith('#feature/')", 80)
    feature = p.js("decodeURIComponent(location.hash.split('/')[1])")
    ck["whose Ticket is the document, ready to start"] = wait(p, f"(async () => {{ const f = await api('/api/feature?name=' + encodeURIComponent({json.dumps(feature)})); return f.ticketOnly === true; }})()", 40)
    ck["the document text is in it"] = p.js(f"(async () => {{ const r = await fetch('/api/doc?name=' + encodeURIComponent({json.dumps(feature)}) + '&file=' + encodeURIComponent({json.dumps(feature + ' - Ticket.md')}), {{ headers: {{ 'X-TT-Token': token }} }}); return (await r.json()).text.includes('Walking over an item'); }})()")
    p.js(f"location.hash = '#document/' + encodeURIComponent({json.dumps(name)}); 1")
    ck["back on the document, it says which feature it became"] = wait(p, f"[...document.querySelectorAll('#dr-links a')].some(a => a.textContent === 'Feature {feature}')", 80)
    press("#doc-to-stories")
    ck["Break into user stories opens a panel"] = wait(p, "!!document.querySelector('#doc-stories-form')")
    ck["offering to write the stories"] = p.js("document.querySelector('#doc-stories-go').textContent === 'Make the board and write the stories'")
    press("#doc-stories-go")
    ck["and opens the new board"] = wait(p, "location.hash.startsWith('#design/')", 80)
    p.js(f"location.hash = '#document/' + encodeURIComponent({json.dumps(name)}); 1")
    ck["back on the document, it says which board it became"] = wait(p, f"[...document.querySelectorAll('#dr-links a')].some(a => a.textContent === 'Stories: {name}')", 80)
    # the mode is remembered for the other pages; put it back
    p.js("localStorage.removeItem('tt-notepad-mode'); 1")
    return res


def main(argv):
    if len(argv) < 2:
        print(__doc__, file=sys.stderr)
        return 2
    feature = argv[2] if len(argv) > 2 else "Demo"
    proc = None
    if argv[0] == "attach":
        port, url = int(argv[1]), None
    else:
        port, url = 9300 + os.getpid() % 500, argv[1]
        proc = subprocess.Popen([argv[0], "--headless=new", "--disable-gpu", "--no-first-run", "--window-size=1400,900",
                                 f"--user-data-dir={tempfile.mkdtemp()}", f"--remote-debugging-port={port}", "about:blank"],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(100):
            try:
                tabs = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=2))
                page = next(t for t in tabs if t.get("type") == "page" and (url or "127.0.0.1" in t.get("url", "")))
                break
            except (OSError, StopIteration, ValueError):
                time.sleep(0.2)
        else:
            print("the browser's DevTools port never answered", file=sys.stderr)
            return 2
        p = pc.Page(pc.ws_connect(page["webSocketDebuggerUrl"]))
        p.call("Runtime.enable")
        if url:
            p.call("Page.navigate", url=url)
            time.sleep(1)
            p.js("location.hash = '#home'; 1")  # a window opens on its mode's home page
        else:  # the companion: open its full panel on the Features page
            p.js("document.querySelector('#expand') && document.querySelector('#expand').click(); location.hash = '#home'; 1")
        time.sleep(0.5)
        leave_hub(p)
        out = {}
        if feature in ("--stories", "--tasks", "--jira", "--export", "--whiteboard", "--notepad", "--diagram", "--tabs", "--needs", "--actions", "--sections", "--split", "--chats", "--settings", "--archive", "--stages", "--review", "--commit", "--mr", "--mrs", "--pool", "--suggestions", "--decide", "--validate", "--intake", "--loading", "--launcher", "--modes", "--debug", "--diff", "--qa", "--documents", "--brainstorm", "--viewers", "--iterations"):
            out[feature[2:]] = {"--stories": check_stories, "--tasks": check_tasks, "--jira": check_jira, "--export": check_export,
                                "--whiteboard": check_whiteboard, "--notepad": check_notepad, "--diagram": check_diagram, "--tabs": check_tabs, "--needs": check_needs, "--actions": check_actions, "--sections": check_sections, "--split": check_split,
                                "--chats": check_chats, "--settings": check_settings, "--archive": check_archive, "--stages": check_stages, "--review": check_review, "--commit": check_commit, "--mr": check_mr, "--mrs": check_mrs, "--pool": check_pool, "--suggestions": check_suggestions, "--decide": check_decide, "--validate": check_validate, "--intake": check_intake, "--loading": check_loading, "--launcher": check_launcher, "--modes": check_modes, "--debug": check_debug, "--diff": check_diff, "--qa": check_qa, "--documents": check_documents, "--brainstorm": check_brainstorm, "--viewers": check_viewers, "--iterations": check_iterations}[feature](p)
            print(json.dumps(out, indent=1))
            return 1 if (out.get("actions", {}).get("problems") or out.get("needs", {}).get("problems") or out.get("settings", {}).get("sectionSkills", {}).get("problems")
                         or out.get("viewers", {}).get("problems") or out.get("iterations", {}).get("problems")) else 0
        wait(p, "document.querySelectorAll('#page-home .ag-frow, #page-hub .hub-card, #page-hub .hub-new').length > 0")
        leave_hub(p)
        wait(p, "document.querySelectorAll('#page-home .ag-frow').length > 0")
        out["home"] = p.js("""({ rows: [...document.querySelectorAll('#page-home .ag-frow')].map(r => r.dataset.name + ' · ' + [...r.querySelectorAll('td.ag-gc')].map(td => td.title).filter(Boolean).join(', ')),
                               setup: false,
                               done: [...document.querySelectorAll('#page-home .ag-frow .ag-mini b')].map(b => b.textContent),
                               meter: (document.querySelector('#page-home .ag-meter i') || {style: {}}).style.transform || '' })""")
        p.js(f"location.hash = '#feature/' + encodeURIComponent({json.dumps(feature)}); 1")
        wait(p, "!!document.querySelector('#page-feature .overview.ag')")
        out["feature"] = p.js("""({ groups: [...document.querySelectorAll('.overview .ag-grp')].map(g => g.querySelector('.ag-grp-h').firstChild.textContent + ': ' + [...g.querySelectorAll('.ag-row')].map(r => r.dataset.key).join(',')),
                                  shown: (document.querySelector('#sections > [data-key]:not([hidden])') || { dataset: {} }).dataset.key || null,
                                  progress: (document.querySelector('#overview-progress') || {}).innerText || '',
                                  sections: [...document.querySelectorAll('#sections .sec-row')].map(r => r.id.slice(4) + ':' + r.className.replace('sec-row', '').trim() + ' / ' + (r.querySelector('.sec-state') ? r.querySelector('.sec-state').textContent : '')),
                                  docs: [...document.querySelectorAll('.fnav > .fnav-item')].map(a => a.querySelector('span').textContent),
                                  notes: document.querySelectorAll('.fnav-notes .fnav-item').length,
                                  units: [...document.querySelectorAll('table.units tr')].map(tr => tr.innerText.replace(/\\s+/g, ' ').trim()),
                                  timeline: [...document.querySelectorAll('.timeline li')].map(li => li.innerText.replace(/\\s+/g, ' ').trim()),
                                  starts: [...document.querySelectorAll('#sections [id^="start-"]')].map(b => b.id + ':' + b.textContent + (b.disabled ? ' (disabled)' : '')),
                                  attention: (document.querySelector('#attention') || {}).innerText || '',
                                  merge: ((document.querySelector('.merge-card') || {}).innerText || '').replace(/\\s+/g, ' ').trim(),
                                  mergeButtons: [...document.querySelectorAll('.merge-card button')].map(b => b.textContent) })""")
        # open the first document from the left rail
        p.js("document.querySelector('.fnav > .fnav-item[href*=\"/doc/\"]').click(); 1")
        wait(p, "!!document.querySelector('.fmain .doc-head')")
        out["doc"] = p.js("""({ hash: decodeURIComponent(location.hash), title: document.querySelector('.doc-head h2').textContent,
                              viewer: (document.querySelector('.fmain .doc-body > .dv') || {}).className || '',
                              headings: document.querySelectorAll('.fmain .md :is(h1, h2, h3), .fmain .dv h2').length,
                              doclinks: [...document.querySelectorAll('.fmain a.doclink:not(.idlink), .fmain a.dv-doclink, .fmain .dv-family a:not(.on)')].map(a => a.dataset.doc || a.dataset.kind || a.title) })""")
        # follow a link to another document of the feature: a [[wikilink]], or the viewer's documents strip
        followed = p.js("""(() => { const t = document.querySelector('.doc-head h2').textContent;
                                    const a = [...document.querySelectorAll('.fmain a.doclink:not(.idlink)')].find(a => a.dataset.doc !== t)
                                      || [...document.querySelectorAll('.fmain a.dv-doclink')].find(a => a.dataset.kind !== t)
                                      || document.querySelector('.fmain .dv-family a:not(.on)');
                                    if (!a) return 'no doclink'; a.click(); return a.dataset.doc || a.dataset.kind || a.title; })()""")
        time.sleep(1.2)
        out["wikilink"] = {"clicked": followed, "hash": p.js("decodeURIComponent(location.hash)"),
                           "title": p.js("(document.querySelector('.doc-head h2') || {}).textContent || ''")}
        p.js("history.back(); history.back(); 1")
        time.sleep(1.2)
        out["back"] = {"hash": p.js("decodeURIComponent(location.hash)"), "overview": p.js("!!document.querySelector('.overview')")}
        out["usage"] = check_usage(p, feature)
        out["hub"] = check_hub(p)
        out["docModes"] = check_doc_modes(p)
        out["breakdown"] = check_breakdown(p, feature)
        out["ids"] = check_ids(p)
        out["tabs"] = check_tabs(p)
        out["split"] = check_split(p)
        out["jira"] = check_jira(p)
        out["tasks"] = check_tasks(p)
        out["stories"] = check_stories(p)  # last: it sets the viewport and the motion setting
        print(json.dumps(out, indent=1))
        return 0
    finally:
        if proc:
            proc.kill()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
