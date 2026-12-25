import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

export const runtime = 'nodejs';
const limit = 4 * 1024 * 1024;
const headers = { 'Cache-Control': 'private, no-store', 'Content-Type': 'application/octet-stream' };

async function workspace(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/);
  if (!token?.[1]) return new Response(null, { status: 401 });
  const owner = createHash('sha256').update(token[1]).digest('hex');
  let body: Buffer | undefined;
  if (request.method === 'PUT') {
    const reader = request.body?.getReader();
    if (!reader) return new Response(null, { status: 400 });
    const chunks: Buffer[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      chunks.push(Buffer.from(value));
    }
    if (size <= 28) return new Response(null, { status: 400 });
    body = Buffer.concat(chunks);
  }
  try {
    const dir = process.env.N1_DATA_DIR || path.resolve('.n1-data');
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
    const db = new DatabaseSync(path.join(dir, 'workspace.sqlite'));
    try {
      db.exec('CREATE TABLE IF NOT EXISTS snapshots (owner TEXT PRIMARY KEY, data BLOB NOT NULL)');
      if (body) {
        db.prepare('INSERT OR REPLACE INTO snapshots VALUES (?, ?)').run(owner, body);
      } else if (request.method === 'DELETE') {
        db.prepare('DELETE FROM snapshots WHERE owner = ?').run(owner);
      } else {
        const row = db.prepare('SELECT data FROM snapshots WHERE owner = ?').get(owner);
        return row ? new Response(new Uint8Array(row.data as Uint8Array), { headers })
          : new Response(null, { status: 404, headers });
      }
      return new Response(null, { status: 204, headers });
    } finally {
      db.close();
    }
  } catch {
    return new Response(null, { status: 503, headers });
  }
}

export { workspace as GET, workspace as PUT, workspace as DELETE };
