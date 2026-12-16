/** Persistent session selection. A binding is an index, never independent task authority. */
export class TaskBindings {
  constructor(store) {
    this.store = store;
    store.db.exec('CREATE TABLE IF NOT EXISTS task_bindings(scope_key TEXT PRIMARY KEY, record_id TEXT NOT NULL, task_id TEXT NOT NULL, selected_at TEXT NOT NULL)');
  }
  base(access) {
    this.store._assert(access);
    const clean = { ...access }; delete clean.task;
    return clean;
  }
  key(access) {
    if (!access.session || !access.project || !access.workspace) throw new Error('Task binding requires a trusted host session and workspace');
    return JSON.stringify([access.owner, access.domain, access.mode ?? 'real', access.project, access.workspace, access.session]);
  }
  canonical(id, access) {
    const base = this.base(access);
    // Bootstrap only this record's canonical identity from the internal current view.
    // The public read below still enforces every owner/domain/mode/scope axis and sources.
    const candidate = this.store._raw(id);
    const taskId = candidate?.kind === 'STATE' && candidate.metadata?.view === 'task' ? candidate.metadata.taskId : undefined;
    const item = typeof taskId === 'string' && taskId.trim() ? this.store.read(id, { ...base, task: taskId }) : null;
    const record = item?.record;
    if (!record || record.kind !== 'STATE' || record.metadata?.view !== 'task' ||
      record.status !== 'active' || item.status !== 'verified' ||
      !['open', 'blocked'].includes(record.metadata.state) ||
      typeof record.metadata.taskId !== 'string' || !record.metadata.taskId.trim()) {
      throw new Error('Selected task is unavailable, inactive or requires review in this scope');
    }
    return item;
  }
  select(id, access) {
    const base = this.base(access), key = this.key(base);
    const item = this.canonical(id, base), taskId = item.record.metadata.taskId;
    const selectedAt = new Date().toISOString();
    this.store.db.prepare('INSERT INTO task_bindings(scope_key,record_id,task_id,selected_at) VALUES (?,?,?,?) ON CONFLICT(scope_key) DO UPDATE SET record_id=excluded.record_id,task_id=excluded.task_id,selected_at=excluded.selected_at')
      .run(key, item.record.id, taskId, selectedAt);
    return { bound: true, recordId: item.record.id, taskId, taskVersion: item.record.version, selectedAt };
  }
  current(access) {
    const base = this.base(access);
    const row = this.store.db.prepare('SELECT record_id,task_id,selected_at FROM task_bindings WHERE scope_key=?').get(this.key(base));
    if (!row) return { bound: false, reason: 'no-task-selected' };
    try {
      const item = this.canonical(row.record_id, base);
      if (item.record.metadata.taskId !== row.task_id) return { bound: false, reason: 'task-identity-changed' };
      return { bound: true, recordId: item.record.id, taskId: row.task_id, taskVersion: item.record.version, selectedAt: row.selected_at };
    } catch { return { bound: false, reason: 'selected-task-unavailable-or-inactive' }; }
  }
  resolve(access) {
    const base = this.base(access);
    if (!base.session || !base.project || !base.workspace) return base;
    const binding = this.current(base);
    return binding.bound ? { ...base, task: binding.taskId } : base;
  }
  clear(access) {
    const base = this.base(access);
    this.store.db.prepare('DELETE FROM task_bindings WHERE scope_key=?').run(this.key(base));
    return { bound: false, reason: 'selection-cleared' };
  }
}
