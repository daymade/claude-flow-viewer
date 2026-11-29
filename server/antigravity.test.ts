import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AntigravitySessions } from './antigravity'

const id = '11111111-1111-4111-8111-111111111111'
const directories: string[] = []

afterEach(async () => {
  vi.unstubAllEnvs()
  await Promise.all(directories.splice(0).map(directory => rm(directory, { recursive: true, force: true })))
})

describe('Antigravity evidence', () => {
  it('anchors the projected chronology to a single revision and rejects stale original lookups', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'flow-agy-'))
    directories.push(directory)
    const logs = path.join(directory, 'brain', id, '.system_generated', 'logs')
    await mkdir(logs, { recursive: true })
    const log = path.join(logs, 'transcript.jsonl')
    const reader = path.join(directory, 'reader.py')
    await writeFile(log, '{}\n')
    const record = { step_index: 0, type: 'USER_INPUT', source: 'USER_EXPLICIT', content: '<USER_REQUEST>Build it</USER_REQUEST>' }
    const packet = {
      status: 'ok', conversation_id: id,
      summary_metadata: {},
      coverage: { parse_errors: 0, unanchored_steps: 0, duplicate_steps: [], missing_step_count: 2, full_transcript_present: false },
      steps: [{ ...record, text: 'Build it', truncated_fields: [], tools: [], preview_clipped: false }],
    }
    const original = { status: 'ok', conversation_id: id, steps: [{ step_index: 0, original_record: record }] }
    await writeFile(reader, `import sys\nprint(${JSON.stringify(JSON.stringify(packet))} if '--timeline' in sys.argv else ${JSON.stringify(JSON.stringify(original))})\n`)
    vi.stubEnv('CLAUDE_FLOW_ANTIGRAVITY_READER', reader)
    vi.stubEnv('ANTIGRAVITY_APP_DATA_DIR', directory)
    const store = new AntigravitySessions(directory)

    const session = await store.session(id)
    expect(session.prompts.map(prompt => prompt.fullText)).toEqual(['Build it'])
    expect(session.coverageNotices).toContain('2 step numbers are absent from the retained log.')
    const reference = session.messages[0].antigravityRecord!
    expect(await store.original(id, '0', reference.revision)).toEqual(record)
    await writeFile(log, '{}\n{}\n')
    await expect(store.original(id, '0', reference.revision)).rejects.toMatchObject({ statusCode: 409 })
    await expect(store.original('../escape', '0', reference.revision)).rejects.toMatchObject({ statusCode: 404 })
  })
})
