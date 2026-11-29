import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { access, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { computeHeatmap } from '../src/lib/heatmap'
import { createMinimalSessionMeta } from '../src/types/session'
import type { ResolvedSessionRef, SessionData, SessionMessage } from '../src/types/session'

const execute = promisify(execFile)
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const OUTPUT_LIMIT = 8 * 1024 * 1024
const LIST_LIMIT = 5000

type ReaderStatus = { status: string; conversation_id?: string }
type CatalogEntry = {
  conversation_id: string
  title?: string
  preview?: string
  workspaces?: string[]
  last_modified_time?: string
  transcript_mtime?: string
  has_transcript?: boolean
  step_count?: number
  step_count_indexed?: number
}
type Step = {
  step_index: number
  type: string
  source: string
  status?: string
  created_at?: string
  text: string
  preview_clipped: boolean
  truncated_fields: string[]
  tools: string[]
}
type Timeline = ReaderStatus & {
  summary_metadata: Omit<CatalogEntry, 'conversation_id'>
  steps: Step[]
  coverage: {
    parse_errors: number
    unanchored_steps: number
    duplicate_steps: number[]
    missing_step_count: number
    full_transcript_present: boolean
  }
}

export class AntigravityReadError extends Error {
  readonly statusCode: number

  constructor(message: string, statusCode = 503) {
    super(message)
    this.statusCode = statusCode
  }
}

export class AntigravitySessions {
  private readonly dataDir: string
  private readonly homeDir: string
  private catalogCache?: { expires: number; result: Promise<ResolvedSessionRef[]> }

  constructor(homeDir: string) {
    this.homeDir = homeDir
    this.dataDir = process.env.ANTIGRAVITY_APP_DATA_DIR || path.join(homeDir, '.gemini', 'antigravity-cli')
  }

  private async readerPath(): Promise<string> {
    const configured = process.env.CLAUDE_FLOW_ANTIGRAVITY_READER
    const relative = 'read-claude-code-history/scripts/read_antigravity_session.py'
    const candidates = configured ? [configured] : ['.agents', '.claude', '.codex'].map(
      host => path.join(this.homeDir, host, 'skills', relative),
    )
    for (const file of candidates) {
      if (await access(file, constants.R_OK).then(() => true, () => false)) {
        return path.resolve(file)
      }
    }
    throw new AntigravityReadError('Install or configure the Antigravity session reader.')
  }

  async availability(): Promise<{ message: string }> {
    const script = await this.readerPath()
    const { stdout } = await execute('python3', ['-I', script, '--help'], { timeout: 3000, maxBuffer: 32768 })
    if (!stdout.includes('--timeline') || !stdout.includes('--original-record')) {
      throw new AntigravityReadError('Update the Antigravity session reader to open the timeline and original steps.')
    }
    const sessions = await this.catalog()
    return { message: sessions.length ? '' : 'No indexed Antigravity sessions found. You can still search by conversation UUID.' }
  }

  private async read<T extends ReaderStatus>(args: string[]): Promise<T> {
    const script = await this.readerPath()
    let stdout: string
    try {
      const result = await execute('python3', [
        '-I', script, '--app-data-dir', this.dataDir,
        '--format', 'json', '--max-output-bytes', String(OUTPUT_LIMIT), ...args,
      ], { timeout: 15000, maxBuffer: OUTPUT_LIMIT, encoding: 'utf8' })
      stdout = result.stdout
    } catch (error) {
      const result = error as { stdout?: string; stderr?: string }
      if (result.stderr?.includes('unrecognized arguments') && args.some(arg => arg === '--timeline' || arg === '--original-record')) {
        throw new AntigravityReadError('Update the Antigravity session reader to open the timeline and original steps.')
      }
      stdout = result.stdout ?? ''
    }
    let payload: T
    try {
      payload = JSON.parse(stdout) as T
    } catch {
      throw new AntigravityReadError('The Antigravity reader could not read this request. Check that it is up to date.')
    }
    if (payload.status === 'not_found') throw new AntigravityReadError('Antigravity conversation not found.', 404)
    if (payload.status === 'missing_or_ambiguous') throw new AntigravityReadError('The original step is missing or ambiguous.', 404)
    if (payload.status === 'truncated') throw new AntigravityReadError('Antigravity evidence exceeds the Viewer response limit.', 413)
    if (payload.status !== 'ok') throw new AntigravityReadError('Antigravity history is unavailable.')
    return payload
  }

  async catalog(): Promise<ResolvedSessionRef[]> {
    if (this.catalogCache && this.catalogCache.expires > Date.now()) return this.catalogCache.result
    const result = this.read<ReaderStatus & { sessions: CatalogEntry[] }>([
      '--list', '--sort', 'activity', '--limit', String(LIST_LIMIT),
    ]).then(payload => payload.sessions.filter(entry => entry.has_transcript && UUID.test(entry.conversation_id)).map(toSession))
    this.catalogCache = { expires: Date.now() + 10000, result }
    return result
  }

  async resolve(id: string): Promise<ResolvedSessionRef | null> {
    if (!UUID.test(id) || !await this.sourceRevision(id)) return null
    const payload = await this.read<ReaderStatus & {
      summary_metadata: Omit<CatalogEntry, 'conversation_id'>
      time_range: { first?: string }
      step_count: number
      user_inputs: Array<{text: string}>
    }>(['--session', id])
    if (payload.conversation_id !== id) throw new AntigravityReadError('Antigravity conversation identity mismatch.', 409)
    return toSession({
      ...payload.summary_metadata, conversation_id: id, step_count: payload.step_count,
      last_modified_time: payload.summary_metadata.last_modified_time ?? payload.time_range.first,
      preview: payload.user_inputs[0]?.text,
    })
  }

  async session(id: string): Promise<SessionData> {
    const revision = await this.requireRevision(id)
    const timeline = await this.read<Timeline>(['--session', id, '--timeline'])
    await this.verifyRevision(id, revision, timeline)
    return projectTimeline(id, revision, timeline)
  }

  async original(id: string, step: string, revision: string): Promise<Record<string, unknown>> {
    if (!/^(0|[1-9]\d{0,8})$/.test(step) || !/^[0-9a-f]{64}$/.test(revision)) {
      throw new AntigravityReadError('Invalid Antigravity source reference.', 400)
    }
    if (await this.requireRevision(id) !== revision) {
      throw new AntigravityReadError('This transcript changed. Reopen the session before reading the original step.', 409)
    }
    const payload = await this.read<ReaderStatus & {
      steps: Array<{ step_index: number; original_record: Record<string, unknown> }>
    }>(['--session', id, '--step', step, '--original-record'])
    await this.verifyRevision(id, revision, payload)
    if (payload.steps.length !== 1 || payload.steps[0].step_index !== Number(step) || !payload.steps[0].original_record) {
      throw new AntigravityReadError('The original step is missing or ambiguous.', 404)
    }
    return payload.steps[0].original_record
  }

  private async verifyRevision(id: string, revision: string, payload: ReaderStatus): Promise<void> {
    if (payload.conversation_id !== id || await this.sourceRevision(id) !== revision) {
      throw new AntigravityReadError('This transcript changed while it was being read. Reopen the session.', 409)
    }
  }

  private async requireRevision(id: string): Promise<string> {
    const version = await this.sourceRevision(id)
    if (!version) throw new AntigravityReadError('Antigravity conversation not found.', 404)
    return version
  }

  private async sourceRevision(id: string): Promise<string | null> {
    if (!UUID.test(id)) return null
    try {
      const brain = await realpath(path.join(this.dataDir, 'brain'))
      const conversation = path.join(brain, id)
      if (await realpath(conversation) !== conversation) return null
      const witnesses = []
      for (const file of ['transcript.jsonl', 'transcript_full.jsonl']) {
        const source = path.join(conversation, '.system_generated', 'logs', file)
        const target = await realpath(source).catch(() => null)
        if (!target && file === 'transcript_full.jsonl') continue
        if (!target || !target.startsWith(conversation + path.sep)) return null
        const identity = await stat(target, { bigint: true })
        if (!identity.isFile()) return null
        witnesses.push([file, target, identity.dev, identity.ino, identity.size, identity.mtimeNs, identity.ctimeNs].join(':'))
      }
      return createHash('sha256').update(witnesses.join('\n')).digest('hex')
    } catch {
      return null
    }
  }
}

function toSession(entry: CatalogEntry): ResolvedSessionRef {
  const sessionId = entry.conversation_id
  const time = Date.parse(entry.last_modified_time ?? entry.transcript_mtime ?? '')
  const meta = createMinimalSessionMeta('antigravity', sessionId, 0, Number.isFinite(time) ? time : 0)
  meta.firstPromptPreview = entry.title || entry.preview || ''
  meta.recordCount = entry.step_count ?? entry.step_count_indexed ?? 0
  return {
    source: 'antigravity', sessionId, meta,
    projectEncoded: `antigravity:${entry.workspaces?.[0] || 'Antigravity'}`,
  }
}

function projectTimeline(id: string, revision: string, timeline: Timeline): SessionData {
  const messages: SessionMessage[] = []
  const prompts: SessionData['prompts'] = []
  const markers = { compacts: 0, plans: 0, clears: 0, forks: 0 }
  const coverageNotices: string[] = []
  const { coverage } = timeline
  if (coverage.parse_errors) coverageNotices.push(`${coverage.parse_errors} unreadable transcript records.`)
  if (coverage.missing_step_count) coverageNotices.push(`${coverage.missing_step_count} step numbers are absent from the retained log.`)
  if (coverage.unanchored_steps) coverageNotices.push(`${coverage.unanchored_steps} records have no step number.`)
  if (coverage.duplicate_steps.length) coverageNotices.push(`${coverage.duplicate_steps.length} ambiguous step numbers have no original-record link.`)
  if (!coverage.full_transcript_present) coverageNotices.push('The extended transcript is unavailable.')
  const duplicates = new Set(coverage.duplicate_steps)
  for (const step of timeline.steps) {
    const timestamp = step.created_at ?? undefined
    const base = {
      timestamp,
      ...(!duplicates.has(step.step_index) ? {
        sourceRecordId: `antigravity-step-${step.step_index}`,
        antigravityRecord: {
          sessionId: id, step: step.step_index, revision,
          clipped: step.preview_clipped || step.truncated_fields.length > 0,
        },
      } : {}),
    }
    if (step.type === 'USER_INPUT' && step.source === 'USER_EXPLICIT') {
      const promptNum = prompts.length + 1
      const time = timestamp?.slice(11, 19) ?? ''
      prompts.push({ num: promptNum, fullText: step.text, preview: step.text.slice(0, 150), time, timestamp, decision: 'none' })
      messages.push({ ...base, kind: 'user-prompt', promptNum, text: step.text, time, images: [], decision: 'none' })
    } else if (step.type === 'PLANNER_RESPONSE') {
      if (step.text) messages.push({ ...base, kind: 'ai-text', text: step.text })
      for (const name of step.tools) messages.push({ ...base, kind: 'ai-tool-use', name, summary: name, input: {} })
    } else if (step.type === 'CHECKPOINT') {
      markers.compacts++
      messages.push({ ...base, kind: 'compact-boundary', timestamp: timestamp ?? '', trigger: 'auto', preTokens: 0, summaryText: step.text })
    } else {
      messages.push({ ...base, kind: 'tool-result', content: step.text || step.type, isError: step.status === 'ERROR' || step.status === 'FAILED' })
    }
  }
  return { source: 'antigravity', messages, prompts, markers, heatmap: computeHeatmap(messages), coverageNotices }
}
