import { test, expect, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GET, PUT, DELETE } from '../apps/web/src/app/api/workspace/route';

test('workspace persists across connections and isolates bearer tokens', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'n1-'));
  vi.stubEnv('N1_DATA_DIR', dir);
  const request = (method: string, body?: string, key = 'a') =>
    new Request('http://localhost/api/workspace', {
      method, body, headers: { authorization: 'Bearer ' + key.repeat(64) },
    });
  try {
    expect((await GET(request('GET', undefined, ''))).status).toBe(401);
    expect((await PUT(request('PUT', 'bad'))).status).toBe(400);
    expect((await PUT(request('PUT', 'x'.repeat(4194305)))).status).toBe(413);
    for (const content of ['a'.repeat(50), 'b'.repeat(80)]) {
      expect((await PUT(request('PUT', content))).status).toBe(204);
      expect(await (await GET(request('GET'))).text()).toBe(content);
      expect((await GET(request('GET', undefined, 'b'))).status).toBe(404);
    }
    expect((await DELETE(request('DELETE'))).status).toBe(204);
    expect((await GET(request('GET'))).status).toBe(404);
  } finally {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true });
  }
});
