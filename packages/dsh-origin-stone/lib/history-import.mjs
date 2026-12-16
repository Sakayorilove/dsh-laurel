import { randomUUID } from 'node:crypto';
import { accessFor, normalizeEvent } from './adapter.mjs';

const PAGE_SIZE = 16;
const PREVIEW_TTL = 10 * 60 * 1000;

export function historyImportRoute(ctx, engine, identity, config) {
  const previews = new Map();
  const { store } = engine;
  const members = id => new Set((ctx.get('workspaceRegistry')?.list() ?? [])
    .filter(workspace => workspace.sessionIds.includes(id)).flatMap(workspace => workspace.sessionIds));
  const scoped = (header, access, authorized) => {
    if (!header?.cwd || header.id === access.session || !authorized.has(header.id)
      || header.isSeeded || header.parentSession || header.origin === 'subagent' || (header.delegationDepth ?? 0) !== 0) return null;
    const source = accessFor({ id: header.id, header }, identity);
    return source.project === access.project && source.workspace === access.workspace ? source : null;
  };
  const ready = access => {
    const settings = engine.settings({}, access);
    return config.capture !== false && settings.captureEnabled && !settings.paused;
  };
  const progress = key => store.db.prepare('SELECT next_seq AS nextSeq FROM history_import_progress WHERE scope_key=?').get(key)?.nextSeq ?? 0;

  return async (args, agent, access, signal) => {
    if (access.admin !== true || agent.session.id !== access.session) throw new Error('需要当前会话的管理权限');
    if (!args || !['list', 'preview', 'apply'].includes(args.operation)) throw new TypeError('无效的历史补录操作');
    const persistence = ctx.get('sessionPersistence');
    if (!persistence?.open || !persistence?.list || !ctx.get('workspaceRegistry')) return { status: 'unavailable' };
    if (!ready(access)) return { status: 'capture-paused' };
    signal.throwIfAborted();
    if (args.operation === 'list') {
      const authorized = members(access.session);
      const entries = await persistence.list({ signal });
      const sessions = entries.filter(({ header, formatStatus }) => formatStatus !== 'migration-required' && scoped(header, access, authorized))
        .sort((a, b) => (b.header.createdAt ?? 0) - (a.header.createdAt ?? 0));
      const offset = args.offset ?? 0;
      if (!Number.isSafeInteger(offset) || offset < 0) throw new TypeError('无效的会话页码');
      return { status: 'ready', sessions: sessions.slice(offset, offset + 30).map(({ header, eventCount }) => ({
        id: header.id, title: header.title ?? null, createdAt: header.createdAt ?? null, events: eventCount ?? null,
      })), nextOffset: offset + 30 < sessions.length ? offset + 30 : null };
    }
    const scope = JSON.stringify([access.owner, access.domain, access.mode, access.project, access.session]);
    const now = Date.now();
    for (const [id, preview] of previews) if (preview.expires <= now) previews.delete(id);
    const preview = args.operation === 'apply' ? previews.get(args.token) : null;
    if (args.operation === 'apply' && (!preview || preview.scope !== scope)) return { status: 'preview-required' };
    const sessionId = preview?.sessionId ?? args.targetSessionId;
    if (typeof sessionId !== 'string' || !members(access.session).has(sessionId)) return { status: 'unavailable' };
    const snapshot = await persistence.stat(sessionId, { signal });
    const source = snapshot?.formatStatus !== 'migration-required' && scoped(snapshot?.header, access, members(access.session));
    if (!source || snapshot.revision == null) return { status: 'unavailable' };
    if (preview && snapshot.revision !== preview.revision) return { status: 'source-changed' };
    const key = JSON.stringify([source.owner, source.domain, source.mode, source.project, source.workspace, source.session]);
    store.db.exec('CREATE TABLE IF NOT EXISTS history_import_progress (scope_key TEXT PRIMARY KEY, next_seq INTEGER NOT NULL)');
    if (args.operation === 'preview') {
      const token = randomUUID(), end = Number.isSafeInteger(snapshot.eventCount) ? snapshot.eventCount : null;
      if (previews.size >= 64) previews.delete(previews.keys().next().value);
      previews.set(token, { scope, sessionId, end, revision: snapshot.revision, expires: now + PREVIEW_TTL });
      return { status: 'preview', token, nextSeq: progress(key), events: end };
    }
    const offset = progress(key);
    const length = preview.end === null ? PAGE_SIZE : Math.min(PAGE_SIZE, preview.end - offset);
    if (length <= 0) return { status: 'complete', nextSeq: offset, added: 0, skipped: 0 };
    const handle = await persistence.open(sessionId, 'read', { signal });
    try {
      if (!scoped(handle.header, access, members(access.session))) return { status: 'unavailable' };
      const { events } = await handle.read(offset, length, { signal });
      const after = await persistence.stat(sessionId, { signal });
      signal.throwIfAborted();
      if (after?.revision !== preview.revision) return { status: 'source-changed' };
      if (!scoped(handle.header, access, members(access.session))) return { status: 'unavailable' };
      if (!ready(access)) return { status: 'capture-paused' };
      if (events.length < length && preview.end !== null) return { status: 'source-changed' };
      const nextSeq = offset + events.length;
      if (events.some((event, index) => event.seq !== offset + index)) throw new Error('历史会话出现非连续事件');
      const originals = events.flatMap(event => {
        if (!['user/message', 'assistant/message'].includes(event.type)) return [];
        const normalized = normalizeEvent(handle, event, config.archiveMaxBytes ?? config.maxEventBytes);
        return normalized && !normalized.omitted ? [normalized] : [];
      });
      const counts = store._transaction(() => {
        if (progress(key) !== offset) return null;
        let added = 0;
        for (const event of originals) if (engine.archiveHistoricalEvent(event, source).captured) added++;
        store.db.prepare('INSERT INTO history_import_progress VALUES (?,?) ON CONFLICT(scope_key) DO UPDATE SET next_seq=excluded.next_seq').run(key, nextSeq);
        return { added, skipped: events.length - added };
      });
      if (!counts) return { status: 'retry-page', nextSeq: progress(key), added: 0, skipped: 0 };
      const complete = events.length < length || nextSeq === preview.end;
      return { status: complete ? 'complete' : 'partial', nextSeq, ...counts };
    } finally { await handle.close(); }
  };
}
