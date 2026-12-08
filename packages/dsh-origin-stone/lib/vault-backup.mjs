import { dirname, join, resolve } from 'node:path';
import { existsSync, linkSync, mkdirSync, mkdtempSync, rmSync, rmdirSync, statfsSync, statSync } from 'node:fs';
import { DatabaseSync, backup } from 'node:sqlite';

const mb = bytes => Math.round((bytes / 1048576) * 10) / 10;

export function requireDiskSpace(directory, requiredBytes, operation) {
  const volume = statfsSync(directory);
  const availableBytes = volume.bavail * volume.bsize;
  if (availableBytes < requiredBytes) {
    throw new Error(`${operation} requires ${requiredBytes} free bytes; ${availableBytes} available.`);
  }
}

/** A complete copy through the SQLite online backup API, verified before it is trusted. */
export async function createVaultBackup({ target, dbPath, snapshotBytes }) {
  const targetPath = resolve(target);
  if (targetPath === resolve(dbPath)) throw new Error('--backup target is the vault itself; refusing to overwrite the live database.');
  if (existsSync(targetPath)) throw new Error(`--backup target already exists: ${targetPath}. Move it away or pick another name; the tool never overwrites a possible rollback point.`);
  mkdirSync(dirname(targetPath), { recursive: true });
  requireDiskSpace(dirname(targetPath), snapshotBytes, 'Backup');
  const started = Date.now();
  const stagingDirectory = mkdtempSync(join(dirname(targetPath), '.stone-backup-unverified-'));
  const stagingPath = join(stagingDirectory, 'staged.sqlite');
  let pages = null;
  try {
    const source = new DatabaseSync(dbPath, { readOnly: true });
    try {
      if (typeof backup === 'function') {
        pages = await backup(source, stagingPath, { rate: 256 });
      } else {
        // Node < 22.16 has no backup(); VACUUM INTO writes the same consistent snapshot.
        source.exec(`VACUUM INTO '${stagingPath.replaceAll("'", "''")}'`);
      }
    } finally { source.close(); }
    const copy = new DatabaseSync(stagingPath, { readOnly: true });
    let details;
    try {
      const check = copy.prepare('PRAGMA quick_check').all();
      const quick = check.length === 1 ? check[0].quick_check : null;
      const pageCount = copy.prepare('PRAGMA page_count').get().page_count;
      const records = copy.prepare('SELECT COUNT(*) AS count FROM records').get().count;
      if (quick !== 'ok' || pageCount <= 0) throw new Error('Backup failed SQLite integrity verification.');
      details = { pages, page_count: pageCount, quick_check: quick, records };
    } finally { copy.close(); }
    const bytes = statSync(stagingPath).size;
    // Publish in one operation that cannot overwrite another run's rollback point.
    // A crash before this operation leaves only the explicitly unverified file.
    linkSync(stagingPath, targetPath);
    return { path: targetPath, bytes, mb: mb(bytes), ...details, ms: Date.now() - started };
  } finally {
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      try { rmSync(stagingPath + suffix, { force: true }); }
      catch (error) { process.emitWarning(`Could not remove staged backup file: ${error.code ?? 'unknown error'}`); }
    }
    try { rmdirSync(stagingDirectory); }
    catch (error) { process.emitWarning(`Could not remove staged backup directory: ${error.code ?? 'unknown error'}`); }
  }
}
