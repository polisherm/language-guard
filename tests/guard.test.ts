import { describe, expect, mock, test } from 'claude-code/testing'
import { formatLocalTime, formatStatus, formatLog } from '../hooks/guard'
import { LANGUAGES, toEnglishName } from '../hooks/languages'

describe('formatLog', () => {
  test('says so when nothing was caught', async () => {
    expect(formatLog([])).toBe('No English caught yet.')
  })

  test('counts actions in plain words and lists the latest first, in local time', async () => {
    const text = formatLog([
      { at: '2026-11-25T09:00:00.000Z', lang: 'ja', action: 'translated', chars: 120, ms: 900 },
      { at: '2026-11-25T09:05:00.000Z', lang: 'ja', action: 'askedRewrite', chars: 300 },
      { at: '2026-11-25T09:10:00.000Z', lang: 'ja', action: 'translated', chars: 40, ms: 1250 },
    ])
    const lines = text.split('\n')
    expect(lines[0]).toBe(`Last 3 actions (since ${formatLocalTime('2026-11-25T09:00:00.000Z').slice(0, 10)})`)
    expect(lines[1]).toBe('Translated: 2, Asked Claude to rewrite: 1')
    expect(lines[3]).toBe(`${formatLocalTime('2026-11-25T09:10:00.000Z')}  Translated: 40 characters of English in 1.3 s (ja)`)
    expect(lines[4]).toBe(`${formatLocalTime('2026-11-25T09:05:00.000Z')}  Asked Claude to rewrite: 300 characters of English (ja)`)
  })

  test('shows the latest 10 and points to the rest', async () => {
    const at = '2026-11-25T09:00:00.000Z'
    const lines = formatLog(Array.from({ length: 12 }, (_, i) => ({ at, lang: 'ja', action: 'translated' as const, chars: i, ms: 1 }))).split('\n')
    expect(lines.length).toBe(3 + 10 + 2)
    expect(lines[3]).toContain('11 characters')
    expect(lines.at(-1)).toBe('2 older entries. To show more: /language-guard <number>')
  })

  test('shows as many entries as asked, counts them all, and drops actions that are no longer recorded', async () => {
    const at = '2026-11-25T09:00:00.000Z'
    const log = Array.from({ length: 50 }, () => [{ at, lang: 'ja', action: 'translated', chars: 1, ms: 1 }, { at, lang: 'ja', action: 'step', chars: 0 }]).flat()
    const text = formatLog(log as never, 30)
    expect(text.split('\n').length).toBe(3 + 30 + 2)
    expect(text).toContain('Translated: 50')
    expect(text).toContain('20 older entries')
    expect(text).not.toContain('step')
    expect(formatLog(log as never, 1000).split('\n').length).toBe(3 + 50)
  })

  test('formatLocalTime pads and uses the local clock', async () => {
    expect(formatLocalTime(new Date(2026, 0, 2, 3, 4, 5).toISOString())).toBe('2026-01-02 03:04:05')
  })
})

describe('formatStatus', () => {
  test('names the language in force', async () => {
    expect(formatStatus('japanese')).toBe('Language: 日本語')
  })

  test('says how to set one when it is missing or not supported', async () => {
    expect(formatStatus(undefined)).toContain('no language is set')
    expect(formatStatus('klingon')).toContain('"klingon" is not supported')
  })
})

test('every language has an English name that selects it', async () => {
  for (const l of LANGUAGES) expect([l.code, l.aliases.includes(toEnglishName(l)), toEnglishName(l).length > 3]).toEqual([l.code, true, true])
})

/** The answer of `/language-guard <args>`. The engine fills in the origin and presentation the type asks for */
async function run($: { command: { run: (input: never) => Promise<unknown> } }, args: string): Promise<string> {
  return ((await $.command.run({ command: 'language-guard', args } as never)) as { text: string }).text
}

describe('/language-guard <language>', () => {
  for (const [typed, saved, answer] of [
    ['japanese', 'japanese', 'Language set to 日本語.'],
    ['ja', 'japanese', 'Language set to 日本語.'],
    ['zh-tw', 'zh-tw', 'Language set to 中文.'],
  ] as const) {
    test(`${typed} sets the language setting to ${saved}`, async ($, on) => {
      const set: unknown[] = []
      on('config.set', (_, e) => {
        set.push([e.key, e.value])
        return { value: e.value }
      })
      const text = await run($, typed)
      expect(text).toBe(answer)
      expect(set).toEqual([['language', saved]])
    })
  }

  test('an unsupported language changes nothing and lists the supported ones', async ($, on) => {
    const set: unknown[] = []
    on('config.set', (_, e) => {
      set.push(e.value)
      return { value: e.value }
    })
    const text = await run($, 'klingon')
    expect(text).toContain('was not changed')
    expect(text).toContain('japanese (日本語)')
    expect(set).toEqual([])
  })

  test('a number shows that many log entries and does not change the language', async ($, on) => {
    const set: unknown[] = []
    on('config.set', (_, e) => {
      set.push(e.value)
      return { value: e.value }
    })
    on('settings.read', async () => ({ value: { language: 'japanese' } }))
    mock.store(on, { log: Array.from({ length: 60 }, () => ({ at: '2026-11-25T09:00:00.000Z', lang: 'ja', action: 'translated', chars: 1, ms: 1 })) })
    const text = await run($, '50')
    expect(text).toContain('Language: 日本語')
    expect(text.match(/characters of English/g)?.length).toBe(50)
    expect(text).toContain('10 older entries')
    expect(set).toEqual([])
  })
})
