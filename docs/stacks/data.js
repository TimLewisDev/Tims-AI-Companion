// The made-up boards the mock-ups draw: a Tatty Tasks board (Starfall), a Jira board (ORB) and QA's bug
// list. A stack is a group of cards that sit in one place on the board and move together; its own ID is the
// board's next number, so the feature it starts is named by it (an open question, see Notes).
// A board list is an array of refs: "SF-0038" is a card, "@SF-0040" a stack.
"use strict";
window.STACK_DATA = (function () {
  const T = (id, type, title, extra) => ({ id, type, title, priority: "", labels: [], desc: "", ...extra });

  const tasks = [
    // Hangar screen polish (mixed)
    T("SF-0021", "Task", "Show ship class icons on the hangar list", { labels: ["ui"], desc: "Each row gets the class icon from the fleet atlas, left of the name." }),
    T("SF-0023", "Story", "Sort the hangar by fleet", { priority: "High", labels: ["ui"], desc: "As a commander I want my hangar grouped by fleet so that I can find a ship quickly." }),
    T("SF-0027", "Bug", "Hangar list jumps to the top after a repair", { priority: "High", labels: ["ui"], desc: "Repairing a ship rebuilds the list and loses the scroll position.", source: "BUG-09" }),
    T("SF-0029", "Task", "Tidy the hangar's empty state", { labels: ["ui"], desc: "The empty hangar shows a placeholder string; use the art and the 'Build a ship' button." }),
    // Docking crashes (all bugs)
    T("SF-0041", "Bug", "Crash when docking during warp-out", { priority: "Highest", labels: ["crash"], desc: "Docking in the last second of a warp-out throws in DockingPort.Attach.", source: "BUG-11" }),
    T("SF-0042", "Bug", "Null reference in DockingPort.Release", { priority: "High", labels: ["crash"], desc: "Release is called twice when the port is destroyed while undocking.", source: "BUG-12" }),
    T("SF-0043", "Bug", "Docking camera snaps on Android", { priority: "Medium", labels: ["android"], desc: "The camera blend is skipped when the frame rate drops under 20.", source: "BUG-14" }),
    // Flight AI tune-up (started)
    T("SF-0030", "Task", "Wingmen keep formation while turning", { priority: "High", labels: ["flight"], desc: "Wingmen drift outward on tight turns; keep the slot offsets in the leader's frame." }),
    T("SF-0031", "Bug", "Frigate overshoots its target", { priority: "High", labels: ["flight"], desc: "Arrival slows too late at high speed." }),
    T("SF-0032", "Task", "A tuning profile per ship class", { labels: ["flight"], desc: "Move the tuning numbers out of the prefab into a profile asset." }),
    T("SF-0033", "Story", "Tune wing spacing in the editor", { labels: ["tools"], desc: "As a designer I want to change spacing live so that I can tune without a rebuild." }),
    T("SF-0034", "Task", "Debug arrows for the flight forces", { labels: ["tools"], desc: "Draw the pull of each flight force as a coloured arrow in the scene view." }),
    // Settings screen (six, in the backlog)
    T("SF-0051", "Task", "Audio sliders", { labels: ["settings"] }),
    T("SF-0052", "Task", "Graphics presets", { labels: ["settings"] }),
    T("SF-0053", "Story", "Remember the last tab", { labels: ["settings"] }),
    T("SF-0054", "Bug", "Toggles reset when you press Back", { labels: ["settings"], source: "BUG-17" }),
    T("SF-0055", "Task", "Controller rebinding", { labels: ["settings", "input"] }),
    T("SF-0056", "Task", "Language picker", { labels: ["settings"] }),
    // loose cards
    T("SF-0045", "Task", "Daily login reward pop-up", { labels: ["meta"] }),
    T("SF-0046", "Bug", "Typo in the mission brief", { priority: "Low" }),
    T("SF-0047", "Story", "Show crew morale on the bridge", { labels: ["ui"] }),
    T("SF-0038", "Task", "Replace the placeholder fleet icons", { labels: ["art"] }),
    T("SF-0039", "Bug", "Tooltip stays after closing a menu", { priority: "Medium", labels: ["ui"] }),
    T("SF-0035", "Task", "Wing shape for scout drones", { priority: "High", labels: ["flight"], feature: "SF-0035" }),
    T("SF-0026", "Task", "Wing shape, first pass", { labels: ["flight"] }),
    T("SF-0028", "Bug", "Frigate faces the wrong way on spawn", { priority: "Medium", labels: ["flight"] }),
    T("SF-0019", "Task", "Rename the tuning asset", {}),
    T("SF-0020", "Story", "Runtime wing shape", { labels: ["flight"] }),
  ];

  const stacks = [
    { id: "SF-0040", title: "Hangar screen polish", members: ["SF-0021", "SF-0023", "SF-0027", "SF-0029"] },
    { id: "SF-0044", title: "Docking crashes", members: ["SF-0041", "SF-0042", "SF-0043"] },
    { id: "SF-0036", title: "Flight AI tune-up", members: ["SF-0030", "SF-0031", "SF-0032", "SF-0033", "SF-0034"],
      started: "SF-0036", wf: ["2 of 6 sections done", "Next: Plan", "working"] },
    { id: "SF-0050", title: "Settings screen", members: ["SF-0051", "SF-0052", "SF-0053", "SF-0054", "SF-0055", "SF-0056"] },
  ];

  const board = {
    name: "Starfall", prefix: "SF", next: 57, done: "done", start: "doing",
    columns: [
      { id: "todo", name: "To Do", items: ["@SF-0040", "SF-0038", "@SF-0044", "SF-0039"] },
      { id: "doing", name: "In Progress", cat: "inprogress", items: ["@SF-0036", "SF-0035"] },
      { id: "qa", name: "QA Ready", items: ["SF-0026", "SF-0028"] },
      { id: "done", name: "Done", items: ["SF-0019", "SF-0020"] },
    ],
    backlog: ["@SF-0050", "SF-0045", "SF-0046", "SF-0047"],
    workflows: { "SF-0035": ["1 of 5 sections done", "Next: Build", "idle"] },
  };

  // ---------------------------------------------------------------- Jira
  const jiraTasks = [
    T("ORB-1207", "Story", "Wingman formation shapes", { priority: "High" }),
    T("ORB-1206", "Task", "Runtime wing shape", { priority: "High" }),
    T("ORB-1219", "Bug", "Drones clip through the frigate", { priority: "Medium" }),
    T("ORB-1302", "Story", "Flight AI", { priority: "High" }),
    T("ORB-1305", "Task", "Flight debug arrows", {}),
    T("ORB-1221", "Task", "Fleet view loading spinner", {}),
    T("ORB-1218", "Bug", "Fleet list sorts by ID, not by name", { priority: "Low" }),
    T("ORB-1188", "Task", "Engagement range ring", { feature: "ORB-1188" }),
    T("ORB-1150", "Task", "Ship movement prototype", {}),
  ];
  const jiraStacks = [
    { id: "ORB-1207", jira: true, title: "Wing shapes pass", members: ["ORB-1207", "ORB-1206", "ORB-1219"] },
    { id: "ORB-1302", jira: true, title: "Flight AI", members: ["ORB-1302", "ORB-1305"],
      started: "ORB-1302", wf: ["1 of 6 sections done", "Next: Familiarise", "waiting for you"] },
  ];
  const jira = {
    name: "ORB board", done: "jdone", start: "jdoing",
    columns: [
      { id: "jtodo", name: "To Do", items: ["@ORB-1207", "ORB-1221", "ORB-1218"] },
      { id: "jdoing", name: "In Progress", cat: "inprogress", items: ["@ORB-1302"] },
      { id: "jreview", name: "In Review", items: ["ORB-1188"] },
      { id: "jdone", name: "Done", cat: "done", items: ["ORB-1150"] },
    ],
    workflows: { "ORB-1188": ["5 of 6 sections done", "Next: Merge", "ended"] },
  };

  // ---------------------------------------------------------------- QA's bug list
  const bugs = [
    { id: "BUG-09", title: "Hangar list jumps to the top after a repair", severity: "Major", status: "Confirmed", feature: "SF-0011", task: "SF-0027" },
    { id: "BUG-11", title: "Crash when docking during warp-out", severity: "Critical", status: "Confirmed", feature: "SF-0017", task: "SF-0041" },
    { id: "BUG-12", title: "Null reference in DockingPort.Release", severity: "Major", status: "Confirmed", feature: "SF-0017", task: "SF-0042" },
    { id: "BUG-14", title: "Docking camera snaps on Android", severity: "Minor", status: "New", feature: "SF-0017", task: "SF-0043" },
    { id: "BUG-15", title: "Shield bar flickers at low health", severity: "Minor", status: "New", feature: "SF-0020" },
    { id: "BUG-16", title: "Missions list is empty after a reconnect", severity: "Major", status: "New", feature: "" },
    { id: "BUG-17", title: "Toggles reset when you press Back", severity: "Minor", status: "Confirmed", feature: "", task: "SF-0054" },
    { id: "BUG-18", title: "Sound cuts out after Alt+Tab", severity: "Major", status: "New", feature: "" },
    { id: "BUG-19", title: "Fleet icon missing on the minimap", severity: "Trivial", status: "New", feature: "SF-0020" },
  ];

  // The feature page: SF-0036, started from its stack.
  const feature = {
    name: "SF-0036", stack: "SF-0036",
    sections: [["Explore", "done"], ["Requirements", "done"], ["Plan", "now"], ["Breakdown", "todo"], ["Build", "todo"], ["Review", "todo"], ["Merge", "todo"]],
    session: "Planning · working · 4 min",
    docs: [["SF-0036 - Ticket.md", "Ticket", "2 h ago"], ["SF-0036 - Familiarisation.md", "Familiarisation", "1 h ago"], ["SF-0036 - Comprehensive Tech Plan.md", "Plan (draft)", "4 min ago"]],
  };

  return { tasks, stacks, board, jiraTasks, jiraStacks, jira, bugs, feature };
})();
