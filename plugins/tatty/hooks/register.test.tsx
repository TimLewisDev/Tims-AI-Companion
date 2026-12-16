import { expect, test } from 'claude-code/testing'

const QUESTIONS = [
  { question: 'Go ahead?', header: 'Update', multiSelect: false, options: [{ label: 'Go ahead', description: '' }, { label: 'No', description: '' }] },
]
const TERMINAL = { questions: QUESTIONS, answers: { 'Go ahead?': 'from the terminal' } }

// engine: the hooks that stand for the engine beneath the mod. `answer` is what
// Tatty's /api/answer says; `open` whether server.json is there; `tag` the
// session's TATTY_SESSION (a session Tatty started from a feature page); `join`
// its TATTY_JOIN (Tatty's own session, started by the Desktop app);
// `bodies` collects what was POSTed.
function engine(on: any, open: boolean, answer: object, seen: string[], tag = '', bodies: any[] = [], join = false, toolResult: object = { result: TERMINAL }) {
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 's1' }))
  on('command.register', () => ({ value: { command: 'tatty' } }))
  on('env.get', (_: unknown, e: { name: string }) => ({
    value: e.name === 'TATTY_HOME' ? '/h' : e.name === 'TATTY_SESSION' && tag ? tag : e.name === 'TATTY_JOIN' && join ? '1' : undefined,
  }))
  on('fs.read', () => (open ? { value: JSON.stringify({ port: 9, token: 't', url: 'http://127.0.0.1:9/#token=t' }) } : { deny: 'no such file' }))
  on('http.fetch', (_: unknown, e: { url: string; init?: { body?: string } }) => {
    const path = e.url.replace('http://127.0.0.1:9', '')
    seen.push(path.split('?')[0])
    if (e.init?.body) bodies.push({ path: path.split('?')[0], ...JSON.parse(e.init.body) })
    const body = path.startsWith('/api/status') ? { open: true }
      : path.startsWith('/api/ask') ? { id: 'q1' }
        : path.startsWith('/api/answer/q1') ? answer
          : path.startsWith('/api/inbox') ? { status: 'empty' }
            : { ok: true }
    return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify(body) } }
  })
  on('tool.call', () => toolResult)
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', (_: unknown, e: { answer: string }) => ({ text: e.answer }))
  on('session.usage', () => ({ value: { startedAt: 0, rateLimits: [], context: { tokens: 52000, window: 200000 }, cost: { usd: 0.42 } } }))
}

const TURN = (usage: object, extra: object = {}) =>
  ({ answer: 'ok', durationMs: 1, isAborted: false, turnId: 't', reason: 'end_turn', usage: { model: 'm', ...usage }, ...extra }) as any
const COUNTS = { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 5000, cache_creation_input_tokens: 300 }

const START = { cwd: '/', surface: 'terminal', isInteractive: true } as const
const attach = ($: any) => $.command.run({ command: 'tatty', args: 'attach' })

test('a session that has not joined Tatty is left alone', async ($, on) => {
  const seen: string[] = []
  engine(on, true, { status: 'answered', answers: { 'Go ahead?': 'No' } }, seen)
  await $.session.start(START)

  const got = await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as any)
  await $.tool.call({ tool: 'Bash', command: 'ls' } as any)
  await new Promise(r => setTimeout(r, 50))
  expect((got as any).result.answers).toEqual(TERMINAL.answers)
  expect(seen).toEqual([]) // not one request to Tatty
})

test("Tatty's own session (TATTY_JOIN) joins by itself, untagged, and asks in Tatty", async ($, on) => {
  const seen: string[] = []
  const bodies: any[] = []
  engine(on, true, { status: 'answered', answers: { 'Go ahead?': 'No' } }, seen, '', bodies, true)
  await $.session.start(START)

  const got = await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as any)
  await $.tool.call({ tool: 'Bash', command: 'ls' } as any)
  await new Promise(r => setTimeout(r, 50))
  expect((got as any).result.answers).toEqual({ 'Go ahead?': 'No' })
  expect(seen).toContain('/api/hello')
  expect(bodies.every(b => b.tag === undefined)).toBe(true) // the main feed, not a feature's page
  expect(seen).not.toContain('/api/activity') // and no per-tool reports
})

test('after /tatty attach a question is answered in Tatty', async ($, on) => {
  const seen: string[] = []
  engine(on, true, { status: 'answered', answers: { 'Go ahead?': 'No' } }, seen)
  await $.session.start(START)
  await attach($)

  const got = await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as any)
  expect((got as any).result.answers).toEqual({ 'Go ahead?': 'No' })
  expect(seen).toContain('/api/hello')
  expect(seen).toContain('/api/ask')
})

test("a question carries the session's id, which tells Tatty the feature it is about", async ($, on) => {
  const bodies: any[] = []
  engine(on, true, { status: 'answered', answers: { 'Go ahead?': 'No' } }, [], '', bodies)
  await $.session.start(START)
  await attach($)

  await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as any)
  const ask = bodies.find(b => b.path === '/api/ask')
  expect(ask.session).toBe('s1')
  expect(ask.questions).toEqual(QUESTIONS)
  expect('tag' in ask).toBe(false) // an untagged session sends no tag
})

test('"answer in terminal instead" falls back to the dialog', async ($, on) => {
  engine(on, true, { status: 'declined' }, [])
  await $.session.start(START)
  await attach($)

  const got = await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as any)
  expect((got as any).result.answers).toEqual(TERMINAL.answers)
})

test("with Tatty not open the dialog is the engine's", async ($, on) => {
  const seen: string[] = []
  engine(on, false, {}, seen)
  await $.session.start(START)
  await attach($)

  const got = await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as any)
  expect((got as any).result.answers).toEqual(TERMINAL.answers)
  expect(seen).not.toContain('/api/ask')
})

test('a session Tatty started joins by itself and reports its tool calls, tagged', async ($, on) => {
  const seen: string[] = []
  const bodies: any[] = []
  engine(on, true, {}, seen, 's-1', bodies)
  await $.session.start(START)

  await $.tool.call({ tool: 'Bash', command: 'ls', description: 'List the files' } as any)
  // reports are sent without waiting on Tatty: let them land
  await new Promise(r => setTimeout(r, 50))
  const acts = bodies.filter(b => b.path === '/api/activity')
  expect(acts.map(a => a.kind)).toEqual(['tool', 'tool-done'])
  expect(acts[0].text).toBe('List the files')
  expect(acts.every(a => a.tag === 's-1')).toBe(true)
  expect(bodies.find(b => b.path === '/api/hello')?.tag).toBe('s-1')
})

// hunk: a patch hunk of `n` added lines, each `width` characters wide
const hunk = (n: number, width = 5) => ({
  oldStart: 1, oldLines: 0, newStart: 1, newLines: n, lines: Array.from({ length: n }, () => '+' + 'x'.repeat(width - 1)),
})

async function waitFor(done: () => boolean, ms = 2000) {
  const end = Date.now() + ms
  while (!done() && Date.now() < end) await new Promise(r => setTimeout(r, 5))
}

// changes: what a started session posts for `call` when the tool answers `result` (or,
// as `raw`, the whole answer, for a denied or failed call). Reports are sent without
// waiting on Tatty and in order, so a tagged session then makes one more call and waits
// for its report: once that has landed, so has any report `call` made, or none was made.
// That call's reports are left out of `bodies`. `seen` is every path requested, its own
// activity included.
async function changes($: any, on: any, tag: string, result: object, call: object, raw?: object) {
  const seen: string[] = []
  const bodies: any[] = []
  engine(on, true, {}, seen, tag, bodies, false, raw ?? { result })
  await $.session.start(START)
  await $.tool.call(call as any)
  if (tag) {
    await $.tool.call({ tool: 'Bash', command: 'true', tool_use_id: 'sentinel' } as any)
    await waitFor(() => bodies.some(b => b.id === 'sentinel' && b.kind === 'tool-done'))
  } else {
    await new Promise(r => setTimeout(r, 0)) // nothing is ever posted: there is nothing to wait for
  }
  const mine = bodies.filter(b => b.id !== 'sentinel')
  return { seen, bodies: mine, posts: mine.filter(b => b.path === '/api/change') }
}

const EDIT = { tool: 'Edit', file_path: '/w/a.ts', old_string: 'a', new_string: 'b' }

test("a subagent's edit is reported with the engine's hunks, and is not a tool row", async ($, on) => {
  const h = { oldStart: 3, oldLines: 1, newStart: 3, newLines: 1, lines: ['-a', '+b'] }
  const { bodies, posts } = await changes($, on, 's-1', { structuredPatch: [h] }, { ...EDIT, agentId: 'a1' })
  expect(posts.length).toBe(1)
  expect(posts[0]).toEqual(expect.objectContaining({ tool: 'Edit', file: '/w/a.ts', type: 'update', hunks: [h], agent: 'a1', tag: 's-1' }))
  expect(posts[0].truncated).toBe(false)
  expect(bodies.filter(b => b.path === '/api/activity')).toEqual([])
})

test("a subagent's new file is reported as one added hunk", async ($, on) => {
  const { posts } = await changes($, on, 's-1', { type: 'create', structuredPatch: [] },
    { tool: 'Write', file_path: '/w/new.ts', content: 'a\nb', agentId: 'a1' })
  expect(posts.length).toBe(1)
  expect(posts[0].type).toBe('create')
  expect(posts[0].hunks).toEqual([{ oldStart: 0, oldLines: 0, newStart: 1, newLines: 2, lines: ['+a', '+b'] }])
})

test("a new file that ends with a newline has no empty added line after it", async ($, on) => {
  const { posts } = await changes($, on, 's-1', { type: 'create', structuredPatch: [] },
    { tool: 'Write', file_path: '/w/new.ts', content: 'a\nb\n', agentId: 'a1' })
  expect(posts.length).toBe(1)
  expect(posts[0].hunks).toEqual([{ oldStart: 0, oldLines: 0, newStart: 1, newLines: 2, lines: ['+a', '+b'] }])
})

test('an empty new file reports nothing, there being nothing to show', async ($, on) => {
  const { posts } = await changes($, on, 's-1', { type: 'create', structuredPatch: [] },
    { tool: 'Write', file_path: '/w/empty.ts', content: '', agentId: 'a1' })
  expect(posts).toEqual([])
})

test("a Write over an existing file is an update, shown by the engine's hunks", async ($, on) => {
  const h = { oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ['-a', '+b'] }
  const { posts } = await changes($, on, 's-1', { type: 'update', structuredPatch: [h] },
    { tool: 'Write', file_path: '/w/a.ts', content: 'b\n', agentId: 'a1' })
  expect(posts.length).toBe(1)
  expect(posts[0].type).toBe('update')
  expect(posts[0].hunks).toEqual([h])
})

test('an edit with no hunks reports nothing', async ($, on) => {
  const { posts } = await changes($, on, 's-1', { structuredPatch: [] }, { ...EDIT, agentId: 'a1' })
  expect(posts).toEqual([])
})

test('a denied edit reports no change', async ($, on) => {
  const { posts } = await changes($, on, 's-1', {}, { ...EDIT, agentId: 'a1' }, { deny: 'not allowed' })
  expect(posts).toEqual([])
})

test('a failed edit reports no change', async ($, on) => {
  const { posts } = await changes($, on, 's-1', {}, { ...EDIT, agentId: 'a1' }, { isError: true, result: { structuredPatch: [hunk(2)] } })
  expect(posts).toEqual([])
})

test('a patch that cannot be read reports nothing and does not stop the edit', async ($, on) => {
  const { posts } = await changes($, on, 's-1', { structuredPatch: [null] }, { ...EDIT, agentId: 'a1' })
  expect(posts).toEqual([])
})

test("the main session's edit is not reported as a change, and still shows as a tool", async ($, on) => {
  const { bodies, posts } = await changes($, on, 's-1', { structuredPatch: [hunk(2)] }, EDIT)
  expect(posts).toEqual([])
  expect(bodies.filter(b => b.path === '/api/activity').map(b => b.kind)).toEqual(['tool', 'tool-done'])
})

test("a subagent's other tools post nothing", async ($, on) => {
  const { bodies, posts } = await changes($, on, 's-1', { structuredPatch: [hunk(2)] }, { tool: 'Read', file_path: '/w/a.ts', agentId: 'a1' })
  expect(posts).toEqual([])
  expect(bodies.filter(b => b.path === '/api/activity')).toEqual([])
})

test('an edit with more than 2000 lines is cut to 2000 and says so', async ($, on) => {
  const { posts } = await changes($, on, 's-1', { structuredPatch: [hunk(3000)] }, { ...EDIT, agentId: 'a1' })
  expect(posts.length).toBe(1)
  expect(posts[0].hunks.reduce((n: number, h: any) => n + h.lines.length, 0)).toBe(2000)
  expect(posts[0].truncated).toBe(true)
})

test('a session Tatty did not start reports no changes', async ($, on) => {
  const { seen } = await changes($, on, '', { structuredPatch: [hunk(2)] }, { ...EDIT, agentId: 'a1' })
  expect(seen).toEqual([])
})

test('an edit held for approval reports no change', async ($, on) => {
  const { posts } = await changes($, on, 's-1', { structuredPatch: [hunk(2)], staged: true }, { ...EDIT, agentId: 'a1' })
  expect(posts).toEqual([])
})

test('very long lines are cut, so the post stays well under the size the server takes', async ($, on) => {
  const { posts } = await changes($, on, 's-1', { structuredPatch: [hunk(100, 5000)] }, { ...EDIT, agentId: 'a1' })
  expect(posts.length).toBe(1)
  const lines: string[] = posts[0].hunks.flatMap((h: any) => h.lines)
  expect(lines.every(l => l.length <= 1000)).toBe(true)
  expect(posts[0].truncated).toBe(true)
  expect(JSON.stringify(posts[0]).length).toBeLessThan(1024 * 1024 / 4)
})

test('many long lines are cut at the total the post may carry', async ($, on) => {
  const { posts } = await changes($, on, 's-1', { structuredPatch: [hunk(1000, 1000)] }, { ...EDIT, agentId: 'a1' })
  expect(posts.length).toBe(1)
  expect(posts[0].hunks.reduce((n: number, h: any) => n + h.lines.length, 0)).toBeLessThan(1000)
  expect(posts[0].truncated).toBe(true)
  expect(JSON.stringify(posts[0]).length).toBeLessThan(1024 * 1024 / 2)
})

test('the total is counted in bytes, so multi-byte text stays under the size the server takes', async ($, on) => {
  const wide = { oldStart: 1, oldLines: 0, newStart: 1, newLines: 1000, lines: Array.from({ length: 1000 }, () => '+' + '漢'.repeat(999)) }
  const { posts } = await changes($, on, 's-1', { structuredPatch: [wide] }, { ...EDIT, agentId: 'a1' })
  expect(posts.length).toBe(1)
  expect(posts[0].truncated).toBe(true)
  expect(new TextEncoder().encode(JSON.stringify(posts[0])).length).toBeLessThan(1024 * 1024 / 2)
})

test('a started session reports its running token total, the context and the cost', async ($, on) => {
  const seen: string[] = []
  const bodies: any[] = []
  engine(on, true, {}, seen, 's-1', bodies)
  await $.session.start(START)

  await $.turn.complete(TURN(COUNTS))
  await $.turn.complete(TURN(COUNTS))
  await new Promise(r => setTimeout(r, 50))
  const usage = bodies.filter(b => b.path === '/api/activity' && b.kind === 'usage').map(b => b.usage)
  expect(usage.length).toBe(2)
  expect(usage[0]).toEqual({
    input: 100, output: 20, cacheRead: 5000, cacheWrite: 300, model: 'm',
    context: { tokens: 52000, window: 200000 }, costUsd: 0.42,
  })
  expect(usage[1]).toEqual(expect.objectContaining({ input: 200, output: 40, cacheRead: 10000, cacheWrite: 600 }))
})

test('a started session reports when its main turn begins and ends, and its subagents', async ($, on) => {
  const seen: string[] = []
  const bodies: any[] = []
  engine(on, true, {}, seen, 's-1', bodies)
  let roster = [{ id: 'a1', type: 'Explore', description: 'map the stream code', status: 'running' }]
  on('agent.list', () => ({ value: roster }))
  await $.session.start(START)

  await $.turn.start({ text: 'go', turnId: 't1' } as any)
  await $.turn.start({ text: 'map it', turnId: 't2', agentId: 'a1' } as any) // a subagent's turn
  await new Promise(r => setTimeout(r, 50))
  let acts = bodies.filter(b => b.path === '/api/activity')
  expect(acts.filter(a => a.kind === 'turn')).toEqual([expect.objectContaining({ kind: 'turn', state: 'start' })])
  const agents = acts.filter(a => a.kind === 'agents')
  expect(agents.length).toBe(1)
  expect(agents[0].agents).toEqual(roster)

  // the same roster again says nothing; a change is sent
  await $.turn.complete(TURN(COUNTS, { agentId: 'a1' }))
  roster = [{ ...roster[0], status: 'completed' }]
  await $.turn.complete(TURN(COUNTS, { agentId: 'a1' }))
  await $.turn.complete(TURN(COUNTS))
  await new Promise(r => setTimeout(r, 50))
  acts = bodies.filter(b => b.path === '/api/activity')
  expect(acts.filter(a => a.kind === 'agents').length).toBe(2)
  expect(acts.filter(a => a.kind === 'turn').map(a => a.state)).toEqual(['start', 'end'])
})

test('a started session reports the model each subagent was asked for and the one it runs on', async ($, on) => {
  const seen: string[] = []
  const bodies: any[] = []
  engine(on, true, {}, seen, 's-1', bodies)
  const roster = [
    { id: 'a1', type: 'general-purpose', description: 'adversary', status: 'running' },
    { id: 'a2', type: 'Explore', description: 'map it', status: 'running' },
  ]
  on('agent.list', () => ({ value: roster }))
  // the engine's own spawn: the first asked for opus and got it, the second asked for haiku and got the session's model
  on('agent.spawn', (_: unknown, e: { model?: string }) =>
    e.model === 'opus' ? { model: 'us.anthropic.claude-opus-5-5', agentId: 'a1' } : { model: 'us.anthropic.claude-sonnet-5-5', agentId: 'a2' })
  await $.session.start(START)

  await $.agent.spawn({ prompt: 'attack it', description: 'adversary', model: 'opus' } as any)
  await $.agent.spawn({ prompt: 'map it', description: 'map it', model: 'haiku' } as any)
  await new Promise(r => setTimeout(r, 50))
  const agents = bodies.filter(b => b.path === '/api/activity' && b.kind === 'agents').map(b => b.agents)
  const last = agents[agents.length - 1]
  expect(last[0]).toEqual(expect.objectContaining({ id: 'a1', model: 'us.anthropic.claude-opus-5-5', asked: 'opus' }))
  expect(last[1]).toEqual(expect.objectContaining({ id: 'a2', model: 'us.anthropic.claude-sonnet-5-5', asked: 'haiku' }))
})

test('a started session reports its commands running in the background, until each one is notified or stopped', async ($, on) => {
  const seen: string[] = []
  const bodies: any[] = []
  engine(on, true, {}, seen, 's-1', bodies, false, { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bg1' } })
  on('prompt.submit', (_: unknown, e: { text: string }) => ({ text: e.text }))
  await $.session.start(START)

  await $.tool.call({ tool: 'Bash', command: 'bash tools/test-tatty.sh', description: 'Run the suite', run_in_background: true } as any)
  await waitFor(() => bodies.some(b => b.kind === 'shells'))
  let lists = bodies.filter(b => b.kind === 'shells').map(b => b.shells)
  expect(lists).toEqual([[{ id: 'bg1', command: 'bash tools/test-tatty.sh', description: 'Run the suite' }]])

  // the notification says it has finished: the list empties
  await $.prompt.submit({ text: '<task-notification>\n<task-id>bg1</task-id>\n<status>completed</status>\n</task-notification>',
    wait: false, origin: { kind: 'task-notification' } } as any)
  await waitFor(() => bodies.filter(b => b.kind === 'shells').length === 2)
  lists = bodies.filter(b => b.kind === 'shells').map(b => b.shells)
  expect(lists[1]).toEqual([])
  expect(bodies.some(b => b.kind === 'prompt')).toBe(true) // and it is still a row in the feed

  // one stopped by TaskStop goes too
  await $.tool.call({ tool: 'Bash', command: 'sleep 99', run_in_background: true } as any)
  await waitFor(() => bodies.filter(b => b.kind === 'shells').length === 3)
  await $.tool.call({ tool: 'TaskStop', task_id: 'bg1' } as any)
  await waitFor(() => bodies.filter(b => b.kind === 'shells').length === 4)
  expect(bodies.filter(b => b.kind === 'shells').map(b => b.shells.length)).toEqual([1, 0, 1, 0])
})

test('a session Tatty did not start reports no turns or subagents', async ($, on) => {
  const seen: string[] = []
  engine(on, true, {}, seen)
  on('agent.list', () => ({ value: [] }))
  await $.session.start(START)
  await attach($)

  await $.turn.start({ text: 'go', turnId: 't1' } as any)
  await $.turn.complete(TURN(COUNTS))
  await new Promise(r => setTimeout(r, 50))
  expect(seen).not.toContain('/api/activity')
})

test('a session Tatty did not start reports no usage', async ($, on) => {
  const seen: string[] = []
  engine(on, true, {}, seen)
  await $.session.start(START)
  await attach($)

  await $.turn.complete(TURN(COUNTS))
  await new Promise(r => setTimeout(r, 50))
  expect(seen).not.toContain('/api/activity')
})

test('an attached session that Tatty did not start reports no activity', async ($, on) => {
  const seen: string[] = []
  engine(on, true, {}, seen)
  await $.session.start(START)
  await attach($)

  await $.tool.call({ tool: 'Bash', command: 'ls' } as any)
  await new Promise(r => setTimeout(r, 50))
  expect(seen).not.toContain('/api/activity')
})

test('/tatty detach leaves: questions come back to the terminal', async ($, on) => {
  const seen: string[] = []
  engine(on, true, { status: 'answered', answers: { 'Go ahead?': 'No' } }, seen)
  await $.session.start(START)
  await attach($)
  await $.command.run({ command: 'tatty', args: 'detach' })

  const got = await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as any)
  expect((got as any).result.answers).toEqual(TERMINAL.answers)
  expect(seen).toContain('/api/bye')
})

// asker: an engine whose /api/answer gives each of `answers` in turn (the last one
// over and over), an Error standing for a request that failed; `hold` is the
// session's TATTY_ASK_HOLD_MS. `inits` collects each answer poll's fetch options.
function asker(on: any, answers: (object | Error)[], inits: any[] = [], hold = '') {
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 's1' }))
  on('command.register', () => ({ value: { command: 'tatty' } }))
  on('env.get', (_: unknown, e: { name: string }) => ({
    value: e.name === 'TATTY_HOME' ? '/h' : e.name === 'TATTY_ASK_HOLD_MS' && hold ? hold : undefined,
  }))
  on('fs.read', () => ({ value: JSON.stringify({ port: 9, token: 't', url: 'http://127.0.0.1:9/#token=t' }) }))
  let n = 0
  on('http.fetch', (_: unknown, e: { url: string; init?: any }) => {
    const path = e.url.replace('http://127.0.0.1:9', '')
    let body: object = { ok: true }
    if (path.startsWith('/api/status')) body = { open: true }
    else if (path.startsWith('/api/ask')) body = { id: 'q1' }
    else if (path.startsWith('/api/inbox')) body = { status: 'empty' }
    else if (path.startsWith('/api/answer/q1')) {
      inits.push(e.init)
      const got = answers[Math.min(n++, answers.length - 1)]
      if (got instanceof Error) return { deny: got.message }
      body = got
    }
    return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify(body) } }
  })
  on('tool.call', () => ({ result: TERMINAL }))
}

test('a wait for an answer gives the long poll well past its 25 seconds, not the fetch default', async ($, on) => {
  const inits: any[] = []
  asker(on, [{ status: 'answered', answers: { 'Go ahead?': 'No' } }], inits)
  await $.session.start(START)
  await attach($)

  await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as any)
  expect(inits.length).toBe(1)
  expect(inits[0].timeoutMs).toBeGreaterThan(25000 + 30000)
})

test('a poll that fails is tried again, and the answer given in Tatty still counts', async ($, on) => {
  asker(on, [new Error('dropped'), { status: 'pending' }, new Error('dropped'), { status: 'answered', answers: { 'Go ahead?': 'No' } }])
  await $.session.start(START)
  await attach($)

  const got = await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as any)
  expect((got as any).result.answers).toEqual({ 'Go ahead?': 'No' })
})

test('polls that keep failing give the question back to the terminal', async ($, on) => {
  const inits: any[] = []
  asker(on, [new Error('gone')], inits)
  await $.session.start(START)
  await attach($)

  const got = await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as any)
  expect((got as any).result.answers).toEqual(TERMINAL.answers)
  expect(inits.length).toBe(3)
})

test("a question left unanswered is handed back to the model to ask again, before the engine's limit on the wait", async ($, on) => {
  const inits: any[] = []
  asker(on, [{ status: 'pending' }], inits, '1')
  await $.session.start(START)
  await attach($)

  const got = await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS } as any)
  expect((got as any).deny).toContain('Call AskUserQuestion again')
  expect((got as any).result).toBeUndefined() // not the terminal's dialog
  expect(inits.length).toBe(1)
})
