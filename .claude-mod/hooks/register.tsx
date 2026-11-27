import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Project, Task } from '../types'
import { makeColors } from './make-colors.js'

/* ---------- Konfiguration: hier anpassen ---------- */
const NAME = 'Jelly'
const FRAMES = ['·  ', '·· ', '···', ' ··', '  ·', '   '] // sanftes Pulsieren (Punkte)
const TICK_MS = 140
const CHECK_CMD = ['bash', '-c', "awk '/<script>/{f=1;next}/<\\/script>/{f=0}f' jelly.html > /tmp/jelly-check.js && node --check /tmp/jelly-check.js && for f in templates/*.js; do node --check \"$f\" || exit 1; done && echo OK"]

// Jelly-Palette: Körper #96CE40, Schatten #5C9422, sonst neutral weiß/grau.
const { theme } = makeColors({
  label: 'Jelly',
  roles: { accent: '#5C9422', danger: '#b3392f', success: '#5C9422', warning: '#a86f14', pro: '#6d4f94' },
  light: { gray: { anchors: { 'surface-0': '#ffffff', 'surface-1': '#f6f6f4', 'surface-2': '#eeeeea', 'text-primary': '#1b1d18', 'text-secondary': '#4a4d44', 'text-muted': '#6a6d62' } } },
  dark: { gray: { anchors: { 'surface-0': '#14160f', 'surface-1': '#1b1e15', 'surface-2': '#23271b', 'surface-3': '#2c3122', 'text-primary': '#eef2e4', 'text-secondary': '#c8cfb8', 'text-muted': '#9ea68c' } } },
})

const frame = atom({ plugin: 'jelly-design-mod', key: 'frame' } as const, 0)
const tasks = atom({ plugin: 'jelly-design-mod', key: 'tasks' } as const, [] as Task[])
const project = atom({ plugin: 'jelly-design-mod', key: 'project' } as const, null as Project | null)
const lastResult = atom({ plugin: 'jelly-design-mod', key: 'lastResult' } as const, null as string | null)
const isHidden = atom({ plugin: 'jelly-design-mod', key: 'isHidden' } as const, false)

const short = (p: string) => p.split('/').slice(-2).join('/')

function describe(tool: string, input: unknown): string {
  const i = (input ?? {}) as Record<string, unknown>
  const path = typeof i.file_path === 'string' ? short(i.file_path) : ''
  switch (tool) {
    case 'Read': return `liest ${path}`
    case 'Edit': case 'Write': case 'NotebookEdit': return `ändert ${path}`
    case 'Bash': return `führt aus: ${String(i.command ?? '').slice(0, 48)}`
    case 'Grep': case 'Glob': return `sucht ${String(i.pattern ?? '').slice(0, 40)}`
    default: return tool
  }
}

async function refresh($: any) {
  const [b, s] = await Promise.all([
    $.process.run(['git', 'rev-parse', '--abbrev-ref', 'HEAD']),
    $.process.run(['git', 'status', '--porcelain']),
  ])
  const lines = s.stdout.split('\n').filter(Boolean)
  await update($, project, () => ({
    branch: b.stdout.trim() || '?',
    dirty: lines.length,
    files: lines.slice(0, 3).map((l: string) => l.slice(3)),
  }))
}

export const register: Register = (on) => {
  let tick: { cancel: () => void } | undefined
  let touched = new Set<string>()

  on('session.start', async ($, e, next) => {
    await $.theme.set({ colors: theme })
    $.command.register({ name: 'jelly-check', description: 'Syntaxcheck jelly.html + templates/*.js' })
    $.command.register({ name: 'jelly-diff', description: 'Kurzfassung der Änderungen (git diff --stat)' })
    $.command.register({ name: 'jelly-status', description: 'Branch und geänderte Dateien' })
    await refresh($)
    $.ui.toast(`${NAME} bereit`)
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    touched = new Set()
    tick?.cancel()
    tick = $.clock.every(TICK_MS, () => update($, frame, (n) => (n + 1) % FRAMES.length))
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    tick?.cancel()
    tick = undefined
    await update($, frame, () => 0)
    await refresh($)
    if (touched.size > 0) $.ui.toast(`${touched.size} Datei(en) geändert`)
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const id = e.tool_use_id ?? `${Date.now()}`
    const label = describe(e.tool, e)
    await update($, tasks, (t) => [...t, { id, label, startedAt: Date.now() }])
    $.ui.status(label)
    const input = e as unknown as { file_path?: string }
    if ((e.tool === 'Edit' || e.tool === 'Write') && input.file_path) touched.add(short(input.file_path))
    const ran = await next(e)
    await update($, tasks, (t) => t.filter((x) => x.id !== id))
    $.ui.status(undefined)
    if (ran.deny === undefined && (ran as { isError?: boolean }).isError === true) $.ui.toast(`Fehler: ${label}`)
    return ran
  })

  on('command.run', async ($, e, next) => {
    const run = async (argv: readonly string[]) => $.process.run(argv, { timeoutMs: 60000 })
    if (e.command === 'jelly-check') {
      const r = await run(CHECK_CMD)
      const ok = r.exitCode === 0
      await update($, lastResult, () => (ok ? 'Check ok' : 'Check fehlgeschlagen'))
      $.ui.toast(ok ? 'Syntaxcheck ok' : 'Syntaxcheck fehlgeschlagen')
      return { text: ok ? 'Syntaxcheck ok (jelly.html + templates).' : `Fehler:\n${r.stderr || r.stdout}` }
    }
    if (e.command === 'jelly-diff') {
      const r = await run(['git', 'diff', '--stat'])
      return { text: r.stdout.trim() || 'Keine Änderungen.' }
    }
    if (e.command === 'jelly-status') {
      await refresh($)
      const p = await read($, project)
      return { text: p ? `Branch ${p.branch}, ${p.dirty} geänderte Datei(en)${p.files.length ? ': ' + p.files.join(', ') : ''}` : 'Kein Git-Status.' }
    }
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const [p, t, f, hidden, res] = await Promise.all([read($, project), read($, tasks), read($, frame), read($, isHidden), read($, lastResult)])
    if (e.props.hasSurvey || hidden || p === null) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const dots = e.props.isWorking ? FRAMES[f] : '···'
    const cur = t[t.length - 1]
    return (
      <Box>
        <Text color="accent" bold>{`🪼 ${NAME} `}</Text>
        <Text dimColor>{`${p.branch}${p.dirty ? ` · ${p.dirty}±` : ' · sauber'} `}</Text>
        {cur ? <Text color="accent">{`${dots} ${cur.label} `}</Text> : res ? <Text dimColor>{`${res} `}</Text> : null}
        <Button key="check" label="Check" onPress={() => $.command.run({ command: 'jelly-check', args: '' } as never)} />
        <Button key="diff" label="Diff" onPress={() => $.command.run({ command: 'jelly-diff', args: '' } as never)} />
        <Button key="hide" label="×" onPress={() => update($, isHidden, () => true)} />
      </Box>
    )
  })
}
