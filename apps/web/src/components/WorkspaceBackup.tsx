'use client';

import { useState } from 'react';
import { useN1Store } from '@/lib/store';

const storageKey = 'n1-backup-v1';

export function WorkspaceBackup() {
  const { exportAllSessionData, restoreSnapshot, isRunning } = useN1Store();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function run(action: 'Save' | 'Restore' | 'Delete') {
    const prompt = {
      Save: 'Replace the server backup with this session?',
      Restore: 'Replace local decisions, audit history and settings with the backup?',
      Delete: 'Permanently delete the server backup?',
    };
    if (!window.confirm(prompt[action])) return;
    setBusy(true);
    setMessage('');
    try {
      let secret = localStorage.getItem(storageKey);
      if (!secret && action === 'Save') {
        secret = Array.from(crypto.getRandomValues(new Uint8Array(64)),
          byte => byte.toString(16).padStart(2, '0')).join('');
        localStorage.setItem(storageKey, secret);
      }
      if (!secret) throw new Error('No backup key in this browser.');
      const key = await crypto.subtle.importKey('raw',
        Uint8Array.from(secret.slice(64).match(/../g)!, hex => parseInt(hex, 16)),
        'AES-GCM', false, ['encrypt', 'decrypt']);
      let body: Blob | undefined;
      if (action === 'Save') {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        body = new Blob([iv, await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key,
          new TextEncoder().encode(exportAllSessionData()))]);
      }
      const response = await fetch('/api/workspace', {
        method: { Save: 'PUT', Restore: 'GET', Delete: 'DELETE' }[action],
        headers: { Authorization: 'Bearer ' + secret.slice(0, 64) }, body, cache: 'no-store',
      });
      if (response.status === 404) throw new Error('No saved backup found.');
      if (response.status === 413) throw new Error('Backup exceeds 4 MiB.');
      if (!response.ok) throw new Error('Backup service unavailable.');
      if (action === 'Restore') {
        const data = await response.arrayBuffer();
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) },
          key, data.slice(12));
        restoreSnapshot(JSON.parse(new TextDecoder().decode(plain)));
      }
      if (action === 'Delete') localStorage.removeItem(storageKey);
      setMessage({ Save: 'Backup saved.', Restore: 'Session restored.', Delete: 'Backup deleted.' }[action]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Backup operation failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-lg border border-white/15 bg-[#161514] p-5 text-[#f2ede6]">
      <h2 className="type-section-heading">Encrypted server backup</h2>
      <p className="my-3 text-sm text-white/70">Save decisions, audit history and settings manually.
        Provider credentials stay out of backups. Only this browser profile holds the key.
        Clearing site data loses access. Clearing the session keeps the backup.</p>
      <div className="flex flex-wrap gap-3">
        {(['Save', 'Restore', 'Delete'] as const).map(action =>
          <button key={action} disabled={busy || isRunning} onClick={() => run(action)}
            className="rounded border border-white/25 px-3 py-2 text-sm hover:bg-white/10 disabled:opacity-50">
            {action} backup
          </button>)}
      </div>
      <div role="status" className="mt-2 text-sm">{busy ? 'Working…' : message}</div>
    </section>
  );
}
