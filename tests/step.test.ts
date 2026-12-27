import { describe, expect, mock, test } from 'claude-code/testing'

const ENGLISH = 'The parser reads the header before the body is loaded, so the length is zero.'
const JAPANESE = '本文より先にヘッダーを読むので、長さが 0 になります。'

type Answer = { text: string; tokens?: number } | 'timeout'

/**
 * Streams `reply` as Claude's reply through the mod, with `answer` in place of Sonnet.
 * @returns the text that reaches the screen, and the requests the translator got
 */
async function show($: any, on: any, reply: string, answer: (text: string) => Answer) {
  const requests: { prompt: string; timeoutMs?: number }[] = []
  mock.env(on, {})
  mock.store(on)
  on('settings.read', async () => ({ value: { language: 'japanese' } }))
  on('session.messages', async () => ({ value: [] }))
  on('model.complete', async (_: unknown, e: any) => {
    requests.push(e)
    const usage = { input_tokens: 1, output_tokens: 1 }
    const a = answer(e.prompt)
    if (a === 'timeout') return { value: { isAnswered: false, reason: 'aborted', usage } }
    return { value: { isAnswered: true, text: a.text, usage: { ...usage, output_tokens: a.tokens ?? 1 }, model: 'sonnet' } }
  })
  on('turn.step', async function* (_: unknown, e: any) {
    for (let i = 0; i < reply.length; i += 7) yield { kind: 'text', index: 0, text: reply.slice(i, i + 7) }
    yield { kind: 'stop', stopReason: 'end_turn', usage: null }
    return { turnId: e.turnId, index: e.index, answer: reply, toolUses: [], stopReason: 'end_turn', usage: null }
  })
  let shown = ''
  for await (const c of $.turn.step({ turnId: 't1', index: 0, model: 'sonnet', messageCount: 1 })) if (c.kind === 'text') shown += c.text
  return { shown, requests }
}

describe('turn.step', () => {
  test('shows the translation in place of the English', async ($, on) => {
    const { shown } = await show($, on, ENGLISH, () => ({ text: JAPANESE }))
    expect(shown).toBe(JAPANESE)
  })

  test('streams a Japanese reply as it is, without a call', async ($, on) => {
    const reply = `${JAPANESE}\n\n\`\`\`ts\nconst length = 0\n\`\`\`\n\n${JAPANESE}`
    const { shown, requests } = await show($, on, reply, () => ({ text: 'x' }))
    expect(shown).toBe(reply)
    expect(requests.length).toBe(0)
  })

  test('never sends a code block to the translator, and shows it as it was', async ($, on) => {
    const code = '```ts\nconst length = compute(header)\n\n// Read the body and check the length again\n```'
    const { shown, requests } = await show($, on, `${ENGLISH}\n\n${ENGLISH}\n${code}\n\n${ENGLISH}\n`, () => ({ text: JAPANESE }))
    expect(shown).toBe(`${JAPANESE}\n\n${JAPANESE}\n${code}\n\n${JAPANESE}\n`)
    for (const r of requests) expect(r.prompt).not.toContain('compute')
  })

  test('shows the English when the translation times out, and does not try again', async ($, on) => {
    const { shown, requests } = await show($, on, ENGLISH, () => 'timeout')
    expect(shown).toBe(ENGLISH)
    expect(requests.length).toBe(1)
    expect(requests[0]!.timeoutMs! <= 60_000).toBe(true)
  })

  test('shows the English when the translation was cut off at the limit', async ($, on) => {
    const long = Array(6).fill(ENGLISH).join(' ')
    expect((await show($, on, long, () => ({ text: JAPANESE.repeat(6), tokens: 8000 }))).shown).toBe(long)
  })

  test('shows the English when the translation is far too short', async ($, on) => {
    const long = Array(6).fill(ENGLISH).join(' ')
    expect((await show($, on, long, () => ({ text: '完了' }))).shown).toBe(long)
  })

  test('joins later paragraphs, so a long reply takes few calls', async ($, on) => {
    const { requests } = await show($, on, Array(100).fill(ENGLISH).join('\n\n'), () => ({ text: JAPANESE.repeat(30) }))
    expect(requests.length <= 7).toBe(true)
  })
})
