import type { IncomingHttpHeaders, ServerResponse } from 'node:http'
import {
  type AccessRevocationResult,
  type AiCapabilitiesResponse,
  type AiChatRequest,
  COLLAB_CAPABILITIES,
  type CollabAccess,
  DOC_BLOCKS_FRAGMENT,
  DOC_FORMAT,
  DOC_FRONTMATTER_FIELD,
  DOC_ID_HEADER,
  DOC_META_MAP,
  type EntriesDeltaResponse,
  type EntriesResponse,
  FILE_CAPABILITIES,
  HISTORY_CHECKPOINT_PARAM,
  HISTORY_MAX_CHECKPOINTS,
  type NoteHistoryResponse,
  PROTOCOL_HEADER,
  PROTOCOL_VERSION,
  ROUTES,
  type VaultResponse,
  type WriteResult,
} from '../../../packages/protocol/src/index.ts'
import { Access } from './access.ts'
import type { Revocations } from './accessRevocations.ts'
import { grantsFrom } from './accessTickets.ts'
import { DEFAULT_AI_CHAT_LIMITS, streamAiChat, validateAiChatRequest } from './ai.ts'
import type { ChangeEmitter } from './changeEmitter.ts'
import type { TicketBook } from './collab/tickets.ts'
import type { AiConfig } from './config.ts'
import type { DocIndex } from './docIndex.ts'
import { notFound, VaultError } from './errors.ts'
import { entityTag, errorReply, quoted, type Reply, singleHeader } from './httpIo.ts'
import { checkpointId, requireNote } from './noteHistory.ts'
import { isNote, type VaultPath, vaultPath } from './paths.ts'
import { type RemoteImageFetcher, remoteImageFetcher } from './remoteImage.ts'
import type { RenameOptions } from './renameTransaction.ts'
import type { SearchIndex } from './searchIndex.ts'
import type { TimedWriteResult, Timings, Vault, WritePrecondition } from './vault.ts'
import type { VaultIndex } from './vaultIndex.ts'

export interface Services {
  vault: Vault
  docs: DocIndex
  index: VaultIndex
  search: SearchIndex
  /** True once the collaboration channel is served, not only reserved. */
  collab: boolean
  /** Present when the collaboration channel is served. */
  tickets?: TicketBook
  /** SSE emitter for change feed. */
  changes: ChangeEmitter
  /** Revoked access tickets and the open connections admitted on access tickets. */
  revocations: Revocations
  /** Downloads images for `POST /v1/attachments/imports`; public hosts only unless a test swaps it. */
  remoteImages?: RemoteImageFetcher
  /** The operator's server-only AI model (TOL-423 adapted); absent when none is configured. */
  ai?: AiConfig
  /** Told a provider kind and status or failure kind on an AI chat turn; never the prompt or key. */
  aiLog?: (message: string) => void
  aiFetch?: typeof fetch
}

export interface ApiRequest {
  method: string
  url: URL
  headers: IncomingHttpHeaders
  body(maxBytes?: number): Promise<Buffer>
  /** Present for SSE requests. */
  response?: ServerResponse
  /** What the request's credential allows: the owner for the bearer token. */
  access: Access
}

type Handler = (request: ApiRequest, services: Services, path: VaultPath) => Promise<Reply>
type Methods = Map<string, Handler>

const DEFAULT_SEARCH_LIMIT = 50
const MAX_SEARCH_LIMIT = 200
const MAX_QUERY_CHARS = 200
const WRITE_STATUS = new Map<string, number>([
  ['created', 201],
  ['recreated', 201],
  ['conflict', 409],
])

function invalidRequest(message: string): VaultError {
  return new VaultError(400, 'invalid_request', message)
}

function withDocId<T extends { path: string }>(result: T, docs: DocIndex): T & { docId?: string } {
  const docId = docs.docId(result.path)
  return docId ? { ...result, docId } : result
}

async function describeVault({ access }: ApiRequest, { vault, collab }: Services): Promise<Reply> {
  const body: VaultResponse = {
    protocolVersion: PROTOCOL_VERSION,
    capabilities: collab ? [...FILE_CAPABILITIES, ...COLLAB_CAPABILITIES] : [...FILE_CAPABILITIES],
    vault: await vault.info(),
    collab: {
      available: collab,
      path: ROUTES.collabDocs,
      docFormat: DOC_FORMAT,
      blocksFragment: DOC_BLOCKS_FRAGMENT,
      frontmatterField: DOC_FRONTMATTER_FIELD,
      metaMap: DOC_META_MAP,
    },
    access: access.describe(),
  }
  return { status: 200, body }
}

async function listFiles({ url, access }: ApiRequest, { vault, docs }: Services): Promise<Reply> {
  const { head, files } = await vault.list(url.searchParams.get('prefix') ?? '')
  return { status: 200, body: { head, files: docs.withDocIds(access.visible(files, (file) => file.path)) } }
}

async function readFile({ headers, access }: ApiRequest, { vault, docs }: Services, path: VaultPath): Promise<Reply> {
  access.requireRead(path)
  const { bytes, etag } = await vault.read(path)
  const replyHeaders: Record<string, string> = {
    etag: quoted(etag),
    'content-type': isNote(path) ? 'text/markdown; charset=utf-8' : 'application/octet-stream',
  }
  const docId = docs.docId(path)
  if (docId) replyHeaders[DOC_ID_HEADER] = docId
  if (entityTag(singleHeader(headers, 'if-none-match')) === etag) return { status: 304, headers: replyHeaders }
  return { status: 200, headers: replyHeaders, body: bytes }
}

function writePrecondition(headers: IncomingHttpHeaders): WritePrecondition {
  const ifMatch = entityTag(singleHeader(headers, 'if-match'))
  if (ifMatch === '*') return { kind: 'any' }
  if (ifMatch) return { kind: 'match', etag: ifMatch }
  if (entityTag(singleHeader(headers, 'if-none-match')) === '*') return { kind: 'absent' }
  throw new VaultError(
    428,
    'precondition_required',
    'send If-Match with the etag you edited, If-None-Match: * to create, or If-Match: * to overwrite',
  )
}

function serverTiming({ pullMs, commitMs, pushMs }: Timings): string {
  const parts = [`pull;dur=${pullMs.toFixed(1)}`, `commit;dur=${commitMs.toFixed(1)}`, `push;dur=${pushMs.toFixed(1)}`]
  return parts.join(', ')
}

function writeReply({ timings, ...result }: TimedWriteResult, docs: DocIndex): Reply {
  const body: WriteResult = withDocId(result, docs)
  return {
    status: WRITE_STATUS.get(result.outcome) ?? 200,
    headers: { etag: quoted(result.etag), 'server-timing': serverTiming(timings) },
    body,
  }
}

async function writeFile(request: ApiRequest, { vault, docs }: Services, path: VaultPath): Promise<Reply> {
  request.access.requireWrite(path)
  const precondition = writePrecondition(request.headers)
  return writeReply(await vault.write(path, await request.body(), precondition, request.access.coAuthors()), docs)
}

async function deleteFile({ headers, access }: ApiRequest, { vault }: Services, path: VaultPath): Promise<Reply> {
  access.requireVaultWrite()
  const ifMatch = entityTag(singleHeader(headers, 'if-match'))
  if (!ifMatch || ifMatch === '*') {
    throw new VaultError(428, 'precondition_required', 'send If-Match with the etag of the file to delete')
  }
  return { status: 200, body: await vault.remove(path, ifMatch, access.coAuthors()) }
}

/** The checkpoints of a note, or with `?checkpoint=<id>` the note's content at one of them. */
async function noteHistory({ url, access }: ApiRequest, { vault }: Services, path: VaultPath): Promise<Reply> {
  access.requireRead(requireNote(path))
  const checkpoint = url.searchParams.get(HISTORY_CHECKPOINT_PARAM)
  if (checkpoint !== null) return checkpointContent(vault, path, checkpoint)
  const body: NoteHistoryResponse = { path, checkpoints: await vault.history(path, HISTORY_MAX_CHECKPOINTS) }
  return { status: 200, body }
}

async function checkpointContent(vault: Vault, path: VaultPath, checkpoint: string): Promise<Reply> {
  const bytes = await vault.readAt(path, checkpointId(checkpoint))
  if (!bytes) throw notFound(path)
  return { status: 200, headers: { 'content-type': 'text/markdown; charset=utf-8' }, body: bytes }
}

/** Puts a checkpoint's content back into its note as a new commit; editors only. */
async function restoreCheckpoint(request: ApiRequest, { vault, docs }: Services): Promise<Reply> {
  const body = jsonObject(await request.body())
  const path = requireNote(vaultPath(body.path))
  request.access.requireWrite(path)
  return writeReply(await vault.restore(path, checkpointId(body.checkpoint), request.access.coAuthors()), docs)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value instanceof Object && !Array.isArray(value)
}

function jsonObject(bytes: Buffer): Record<string, unknown> {
  let parsed: unknown
  try {
    parsed = JSON.parse(bytes.toString('utf8'))
  } catch {
    throw invalidRequest('the body is not valid JSON')
  }
  if (isRecord(parsed)) return parsed
  throw invalidRequest('the body must be a JSON object')
}

function optionalString(value: unknown, name: string): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw invalidRequest(`${name} must be a string`)
  return value
}

function optionalFlag(value: unknown, name: string): boolean | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'boolean') throw invalidRequest(`${name} must be a boolean`)
  return value
}

function renameOptions(body: Record<string, unknown>): RenameOptions {
  return {
    ifMatch: optionalString(body.ifMatch, 'ifMatch'),
    rewriteLinks: optionalFlag(body.rewriteLinks, 'rewriteLinks'),
    title: optionalString(body.title, 'title'),
    oldTitle: optionalString(body.oldTitle, 'oldTitle'),
  }
}

async function renameFile(request: ApiRequest, { vault, docs }: Services): Promise<Reply> {
  request.access.requireVaultWrite()
  const body = jsonObject(await request.body())
  const result = await vault.rename(vaultPath(body.from), vaultPath(body.to), renameOptions(body), request.access.coAuthors())
  return { status: 200, body: withDocId(result, docs) }
}

async function renameFolder(request: ApiRequest, { vault }: Services): Promise<Reply> {
  request.access.requireVaultWrite()
  const body = jsonObject(await request.body())
  const rewriteLinks = optionalFlag(body.rewriteLinks, 'rewriteLinks')
  const result = await vault.renameFolder(vaultPath(body.from), vaultPath(body.to), { rewriteLinks }, request.access.coAuthors())
  return { status: 200, body: result }
}

async function folderPath(request: ApiRequest): Promise<VaultPath> {
  request.access.requireVaultWrite()
  return vaultPath(jsonObject(await request.body()).path)
}

async function createFolder(request: ApiRequest, { vault }: Services): Promise<Reply> {
  return { status: 201, body: await vault.createFolder(await folderPath(request), request.access.coAuthors()) }
}

async function deleteFolder(request: ApiRequest, { vault }: Services): Promise<Reply> {
  return { status: 200, body: await vault.deleteFolder(await folderPath(request), request.access.coAuthors()) }
}

function searchLimit(raw: string | null): number {
  if (raw === null) return DEFAULT_SEARCH_LIMIT
  const limit = Number(raw)
  if (!Number.isInteger(limit) || limit < 1) throw invalidRequest('limit must be a positive integer')
  return Math.min(limit, MAX_SEARCH_LIMIT)
}

function searchQuery(query: string): string {
  const oneLine = !query.includes('\n') && query.length <= MAX_QUERY_CHARS
  if (oneLine && query.trim() !== '') return query
  throw invalidRequest(`q must be one line of 1 to ${MAX_QUERY_CHARS} characters`)
}

async function search({ url, access }: ApiRequest, { search }: Services): Promise<Reply> {
  const query = searchQuery(url.searchParams.get('q') ?? '')
  const canRead = (path: string) => access.isOwner || access.canRead(path)
  return { status: 200, body: await search.search(query, searchLimit(url.searchParams.get('limit')), canRead) }
}

async function sync({ access }: ApiRequest, { vault }: Services): Promise<Reply> {
  access.requireSomeWrite()
  return { status: 200, body: await vault.syncNow() }
}

/** Entries of the vault this access may read; the entity tag tells apart what different accesses see. */
async function listEntries({ url, headers, access }: ApiRequest, { index }: Services): Promise<Reply> {
  const since = url.searchParams.get('since')
  const canRead = (path: string) => access.isOwner || access.canRead(path)

  if (since) {
    const body: EntriesDeltaResponse = await index.getDelta(since, canRead)
    return { status: 200, headers: { etag: quoted(body.head + access.viewTag()) }, body }
  }

  const { head, entries } = index.getAll(canRead)
  const body: EntriesResponse = { head, entries }
  const tag = head + access.viewTag()
  const replyHeaders: Record<string, string> = { etag: quoted(tag) }

  if (entityTag(singleHeader(headers, 'if-none-match')) === tag) {
    return { status: 304, headers: replyHeaders }
  }

  return { status: 200, headers: replyHeaders, body }
}

function collabAccess(value: unknown): CollabAccess {
  if (value === undefined || value === 'write') return 'write'
  if (value === 'read') return 'read'
  throw invalidRequest('access must be "read" or "write"')
}

function collabNotServed(): VaultError {
  return new VaultError(501, 'not_implemented', 'this server does not serve the collaboration channel')
}

/** The channel is a websocket: a plain request for it gets told so. */
async function collabDocument(_request: ApiRequest, { collab }: Services): Promise<Reply> {
  if (!collab) throw collabNotServed()
  const refused = new VaultError(426, 'upgrade_required', 'open this route as a websocket')
  return { ...errorReply(refused), headers: { upgrade: 'websocket', connection: 'Upgrade' } }
}

async function issueTicket(request: ApiRequest, { docs, tickets }: Services): Promise<Reply> {
  if (!tickets) throw collabNotServed()
  const body = jsonObject(await request.body())
  const docId = optionalString(body.docId, 'docId') ?? ''
  const path = docs.pathOf(docId)
  if (!path || !request.access.canRead(path)) throw new VaultError(404, 'not_found', 'no such document')
  const access = collabAccess(body.access)
  if (access === 'write') request.access.requireWrite(path)
  const holder = request.access.subject === null ? undefined : request.access
  return { status: 201, body: tickets.issue({ docId, access, holder }) }
}

function revocationTime(value: unknown): number {
  if (value === undefined || value === null) return Date.now()
  if (Number.isSafeInteger(value)) return value as number
  throw invalidRequest('before must be a time in milliseconds')
}

/** Withdraws what a subject's tickets gave: older tickets stop working, uncovered connections close. */
async function revokeAccess(request: ApiRequest, { revocations }: Services): Promise<Reply> {
  request.access.requireOwner()
  const body = jsonObject(await request.body())
  const subject = optionalString(body.subject, 'subject')
  if (!subject) throw invalidRequest('subject is required')
  const grants = grantsFrom(body.grants)
  if (!grants) throw invalidRequest('grants must be a list of { scope, role } grants')
  const remaining = new Access(subject, grants, 0)
  const result: AccessRevocationResult = { closed: revocations.revoke(subject, { remaining, before: revocationTime(body.before) }) }
  return { status: 200, body: result }
}

const publicRemoteImages = remoteImageFetcher()

/** Stores a public image under `attachments/`, never over an existing file. */
async function importAttachment(request: ApiRequest, { vault, docs, remoteImages }: Services): Promise<Reply> {
  request.access.requireVaultWrite()
  const url = optionalString(jsonObject(await request.body()).url, 'url')
  if (!url) throw invalidRequest('url is required')
  const image = await (remoteImages ?? publicRemoteImages)(url)
  return writeReply(await vault.write(vaultPath(image.path), image.bytes, { kind: 'absent' }, request.access.coAuthors()), docs)
}

async function changeFeed(request: ApiRequest, { changes, revocations }: Services): Promise<Reply> {
  if (!request.response) throw new VaultError(500, 'internal', 'SSE response not available')
  const { access } = request
  const close = changes.connect(request.response, access)
  if (access.subject !== null) {
    const forget = revocations.track(access.subject, { allowedBy: (remaining) => access.coveredBy(remaining), close })
    request.response.once('close', forget)
  }
  // Return a special marker that tells the server not to send anything
  return { status: 200, sse: true }
}

async function aiCapabilities({ access }: ApiRequest, { ai }: Services): Promise<Reply> {
  const body: AiCapabilitiesResponse = access === Access.OWNER && ai
    ? { available: true, provider: ai.provider, model: ai.model }
    : { available: false }
  return { status: 200, body }
}

// The server token is shared by the operator's sessions. Keep one billed turn in flight per vault.
const activeAiTurns = new WeakSet<AiConfig>()
const MAX_AI_CHAT_BODY_BYTES = 1_210_000

async function readAiTurn(request: ApiRequest, ai: AiConfig): Promise<AiChatRequest> {
  const body = jsonObject(await request.body(MAX_AI_CHAT_BODY_BYTES))
  if (body.provider !== ai.provider || body.model !== ai.model) {
    throw new VaultError(412, 'precondition_failed', 'AI model configuration changed')
  }
  const turn: AiChatRequest = {
    provider: ai.provider,
    model: ai.model,
    message: optionalString(body.message, 'message') ?? '',
    systemPrompt: optionalString(body.systemPrompt, 'systemPrompt'),
  }
  validateAiChatRequest(turn, DEFAULT_AI_CHAT_LIMITS)
  return turn
}

async function aiChat(request: ApiRequest, services: Services): Promise<Reply> {
  const { ai, aiFetch, aiLog } = services
  if (request.access !== Access.OWNER || !ai) throw new VaultError(404, 'not_found', 'AI chat is unavailable')
  if (!request.response) throw new VaultError(500, 'internal', 'SSE response not available')
  const turn = await readAiTurn(request, ai)
  if (activeAiTurns.has(ai)) throw new VaultError(429, 'rate_limited', 'another AI turn is in progress')
  activeAiTurns.add(ai)
  try {
    await writeAiStream(request.response, { config: ai, turn, fetchImpl: aiFetch, log: aiLog })
  } finally {
    activeAiTurns.delete(ai)
  }
  return { status: 200, sse: true }
}

async function writeAiStream(response: ServerResponse, options: Omit<Parameters<typeof streamAiChat>[0], 'onEvent' | 'signal'>): Promise<void> {
  if (response.destroyed) return
  const controller = new AbortController()
  const abort = () => controller.abort()
  response.once('close', abort)
  try {
    response.writeHead(200, {
      [PROTOCOL_HEADER]: PROTOCOL_VERSION,
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store, no-transform',
      'x-content-type-options': 'nosniff',
      'x-accel-buffering': 'no',
    })
    response.flushHeaders()
    await streamAiChat({
      ...options,
      signal: controller.signal,
      onEvent: (event) => {
        if (!response.destroyed) response.write(`data: ${JSON.stringify(event)}\n\n`)
      },
    })
  } finally {
    response.off('close', abort)
    if (!response.destroyed) response.end()
  }
}

const FILE_METHODS: Methods = new Map([
  ['GET', readFile],
  ['PUT', writeFile],
  ['DELETE', deleteFile],
])
const COLLAB_METHODS: Methods = new Map([['GET', collabDocument]])
const HISTORY_METHODS: Methods = new Map([['GET', noteHistory]])
const EXACT_ROUTES = new Map<string, Methods>([
  [ROUTES.vault, new Map([['GET', describeVault]])],
  [ROUTES.files, new Map([['GET', listFiles]])],
  [ROUTES.rename, new Map([['POST', renameFile]])],
  [ROUTES.folderRename, new Map([['POST', renameFolder]])],
  [ROUTES.folders, new Map([['POST', createFolder]])],
  [ROUTES.folderDelete, new Map([['POST', deleteFolder]])],
  [ROUTES.search, new Map([['GET', search]])],
  [ROUTES.sync, new Map([['POST', sync]])],
  [ROUTES.entries, new Map([['GET', listEntries]])],
  [ROUTES.changes, new Map([['GET', changeFeed]])],
  [ROUTES.collabTickets, new Map([['POST', issueTicket]])],
  [ROUTES.attachmentImports, new Map([['POST', importAttachment]])],
  [ROUTES.accessRevocations, new Map([['POST', revokeAccess]])],
  [ROUTES.restore, new Map([['POST', restoreCheckpoint]])],
  [ROUTES.aiCapabilities, new Map([['GET', aiCapabilities]])],
  [ROUTES.aiChat, new Map([['POST', aiChat]])],
])
/** Routes followed by a vault path. */
const PATH_ROUTES: [string, Methods][] = [
  [ROUTES.files, FILE_METHODS],
  [ROUTES.history, HISTORY_METHODS],
]

function decodedPath(encoded: string): VaultPath {
  try {
    return vaultPath(decodeURIComponent(encoded))
  } catch (error) {
    if (error instanceof URIError) throw new VaultError(400, 'invalid_path', 'path is not valid percent-encoding')
    throw error
  }
}

interface Resolved {
  methods: Methods
  /** Set for routes followed by a vault path only. */
  path: VaultPath
}

const NO_PATH = '' as VaultPath

function resolveRoute(pathname: string): Resolved | null {
  const exact = EXACT_ROUTES.get(pathname)
  if (exact) return { methods: exact, path: NO_PATH }
  for (const [prefix, methods] of PATH_ROUTES) {
    if (pathname.startsWith(`${prefix}/`)) return { methods, path: decodedPath(pathname.slice(prefix.length + 1)) }
  }
  if (pathname.startsWith(`${ROUTES.collabDocs}/`)) return { methods: COLLAB_METHODS, path: NO_PATH }
  return null
}

/** Finds the handler for a request and runs it. Throws `VaultError` for anything it refuses. */
export async function route(request: ApiRequest, services: Services): Promise<Reply> {
  const resolved = resolveRoute(request.url.pathname)
  if (!resolved) throw new VaultError(404, 'not_found', `no route for ${request.url.pathname}`)
  const handler = resolved.methods.get(request.method)
  if (handler) return handler(request, services, resolved.path)
  const refused = new VaultError(405, 'method_not_allowed', `${request.method} is not supported here`)
  return { ...errorReply(refused), headers: { allow: [...resolved.methods.keys()].join(', ') } }
}
