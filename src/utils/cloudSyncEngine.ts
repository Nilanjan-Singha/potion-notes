import type { CloudSyncConfig } from '../types';

export interface PotionSyncSnapshot {
  version: 1;
  updatedAt: number;
  spaces: unknown[];
  tasks: unknown[];
  calendarEvents: unknown[];
  reminders: unknown[];
  trackerItems: unknown[];
  curation?: unknown;
}

export const SUPABASE_SETUP_SQL = `create table if not exists potion_sync (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz default now()
);`;

function tursoHttpBase(url?: string): string {
  return cleanBase(url).replace(/^libsql:\/\//i, 'https://');
}

async function tursoExec(
  cfg: CloudSyncConfig,
  sql: string,
  args: { type: 'text' | 'integer'; value: string }[] = []
): Promise<{ ok: boolean; status: number; rows?: { value?: string | null }[][] }> {
  const base = tursoHttpBase(cfg.endpointUrl);
  const token = (cfg.apiKey || '').trim();
  const res = await fetch(`${base}/v2/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [
        { type: 'execute', stmt: { sql, args } },
        { type: 'close' },
      ],
    }),
  });
  if (!res.ok) return { ok: false, status: res.status };
  const json = (await res.json()) as {
    results?: { response?: { result?: { rows?: { value?: string | null }[][] } } }[];
  };
  return {
    ok: true,
    status: res.status,
    rows: json.results?.[0]?.response?.result?.rows || [],
  };
}

function cleanBase(url?: string): string {
  return (url || '').trim().replace(/\/+$/, '');
}

export async function testCloudConnection(
  cfg: CloudSyncConfig
): Promise<{ ok: boolean; message: string }> {
  const provider = cfg.provider;
  if (provider === 'local') {
    return { ok: true, message: 'Local-first storage active.' };
  }

  try {
    if (provider === 'gdrive') {
      const token = (cfg.apiKey || '').trim();
      if (!token) {
        return { ok: false, message: 'Enter your Google Drive OAuth access token.' };
      }
      const res = await fetch(
        'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)',
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) {
        return { ok: false, message: `Google Drive HTTP ${res.status} — check OAuth access token.` };
      }
      const data = (await res.json()) as { user?: { displayName?: string; emailAddress?: string } };
      const who = data.user?.emailAddress || data.user?.displayName || 'Google Drive';
      return { ok: true, message: `Connected to Google Drive (${who}).` };
    }

    if (provider === 'onedrive') {
      const token = (cfg.apiKey || '').trim();
      if (!token) {
        return { ok: false, message: 'Enter your OneDrive Microsoft Graph access token.' };
      }
      const res = await fetch('https://graph.microsoft.com/v1.0/me/drive', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        return { ok: false, message: `OneDrive HTTP ${res.status} — check Microsoft Graph token.` };
      }
      return { ok: true, message: 'Connected to OneDrive.' };
    }

    if (provider === 'turso') {
      const base = tursoHttpBase(cfg.endpointUrl);
      const token = (cfg.apiKey || '').trim();
      if (!base || !token) {
        return { ok: false, message: 'Enter your Turso Database URL (libsql:// or https://) and Auth Token.' };
      }
      const r = await tursoExec(
        cfg,
        'CREATE TABLE IF NOT EXISTS potion_sync (id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at INTEGER)'
      );
      if (!r.ok) {
        return { ok: false, message: `Turso HTTP ${r.status} — verify Database URL and Auth Token.` };
      }
      return { ok: true, message: 'Connected to Turso (SQLite edge DB — table ready, never pauses).' };
    }

    if (provider === 'supabase') {
      const base = cleanBase(cfg.endpointUrl);
      const key = (cfg.apiKey || '').trim();
      const table = (cfg.collectionName || 'potion_sync').trim();
      if (!base || !key) {
        return { ok: false, message: 'Enter your Supabase Project URL and Anon/Service Key.' };
      }
      const res = await fetch(`${base}/rest/v1/${encodeURIComponent(table)}?select=id&limit=1`, {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
        },
      });
      if (!res.ok) {
        return {
          ok: false,
          message: `Supabase HTTP ${res.status} — verify table "${table}" exists (run SQL below) and RLS allows access.`,
        };
      }
      return { ok: true, message: `Connected to Supabase table "${table}".` };
    }

    if (provider === 'appwrite') {
      const base = cleanBase(cfg.endpointUrl || 'https://cloud.appwrite.io/v1');
      const projectId = (cfg.projectId || '').trim();
      const apiKey = (cfg.apiKey || '').trim();
      const dbId = (cfg.databaseId || '').trim();
      const colId = (cfg.collectionName || '').trim();
      if (!projectId || !apiKey || !dbId || !colId) {
        return {
          ok: false,
          message: 'Enter Appwrite Project ID, API Key, Database ID, and Collection ID.',
        };
      }
      const res = await fetch(
        `${base}/databases/${encodeURIComponent(dbId)}/collections/${encodeURIComponent(colId)}/documents?queries[]=limit(1)`,
        {
          headers: {
            'X-Appwrite-Project': projectId,
            'X-Appwrite-Key': apiKey,
          },
        }
      );
      if (!res.ok) {
        return { ok: false, message: `Appwrite HTTP ${res.status} — check IDs and API Key scopes.` };
      }
      return { ok: true, message: `Connected to Appwrite collection "${colId}".` };
    }

    if (provider === 'firebase') {
      const projectId = (cfg.projectId || '').trim();
      const apiKey = (cfg.apiKey || '').trim();
      const col = (cfg.collectionName || 'potion_sync').trim();
      if (!projectId || !apiKey) {
        return { ok: false, message: 'Enter your Firebase Project ID and Web API Key.' };
      }
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/(default)/documents/${encodeURIComponent(col)}?pageSize=1&key=${encodeURIComponent(
        apiKey
      )}`;
      const res = await fetch(url);
      if (!res.ok) {
        return { ok: false, message: `Firestore HTTP ${res.status} — check Project ID & Firestore rules.` };
      }
      return { ok: true, message: `Connected to Firestore collection "${col}".` };
    }

    if (provider === 'mongodb') {
      const base = cleanBase(cfg.endpointUrl);
      const apiKey = (cfg.apiKey || '').trim();
      if (!base) {
        return { ok: false, message: 'Enter your MongoDB REST / Sync Endpoint URL.' };
      }
      const res = await fetch(base, {
        method: 'GET',
        headers: apiKey ? { Authorization: `Bearer ${apiKey}`, 'api-key': apiKey } : {},
      });
      if (!res.ok) {
        return { ok: false, message: `Endpoint returned HTTP ${res.status}.` };
      }
      return { ok: true, message: 'Connected to MongoDB / REST sync endpoint.' };
    }

    return { ok: false, message: 'Unknown provider.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Network error connecting to provider.',
    };
  }
}

export async function pushWorkspaceSnapshot(
  cfg: CloudSyncConfig,
  snapshot: PotionSyncSnapshot
): Promise<{ ok: boolean; message: string }> {
  if (cfg.provider === 'local') {
    return { ok: false, message: 'Select a cloud provider first.' };
  }

  try {
    if (cfg.provider === 'gdrive') {
      const token = (cfg.apiKey || '').trim();
      if (!token) return { ok: false, message: 'Enter your Google Drive OAuth access token.' };
      const fileName = (cfg.collectionName || 'potion-sync.json').trim();
      const q = encodeURIComponent(`name='${fileName.replace(/'/g, "\\'")}' and trashed=false`);
      const listRes = await fetch(
        `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&pageSize=1`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!listRes.ok) return { ok: false, message: `Google Drive search failed (HTTP ${listRes.status}).` };
      const listed = (await listRes.json()) as { files?: { id: string }[] };
      const existingId = listed.files?.[0]?.id;
      const bodyJson = JSON.stringify(snapshot);

      if (existingId) {
        const upRes = await fetch(
          `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingId)}?uploadType=media`,
          {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: bodyJson,
          }
        );
        if (!upRes.ok) return { ok: false, message: `Google Drive update failed (HTTP ${upRes.status}).` };
        return { ok: true, message: `Synced "${fileName}" to Google Drive.` };
      }

      const boundary = 'potion_sync_boundary';
      const multipart =
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
        JSON.stringify({ name: fileName, mimeType: 'application/json' }) +
        `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n` +
        bodyJson +
        `\r\n--${boundary}--`;
      const createRes = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body: multipart,
        }
      );
      if (!createRes.ok) return { ok: false, message: `Google Drive upload failed (HTTP ${createRes.status}).` };
      return { ok: true, message: `Created "${fileName}" in Google Drive.` };
    }

    if (cfg.provider === 'onedrive') {
      const token = (cfg.apiKey || '').trim();
      if (!token) return { ok: false, message: 'Enter your OneDrive Microsoft Graph access token.' };
      const fileName = (cfg.collectionName || 'potion-sync.json').trim();
      const res = await fetch(
        `https://graph.microsoft.com/v1.0/me/drive/root:/Potion/${encodeURIComponent(fileName)}:/content`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(snapshot),
        }
      );
      if (!res.ok) return { ok: false, message: `OneDrive push failed (HTTP ${res.status}).` };
      return { ok: true, message: `Synced "Potion/${fileName}" to OneDrive.` };
    }

    if (cfg.provider === 'turso') {
      await tursoExec(
        cfg,
        'CREATE TABLE IF NOT EXISTS potion_sync (id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at INTEGER)'
      );
      const r = await tursoExec(
        cfg,
        'INSERT INTO potion_sync (id, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at',
        [
          { type: 'text', value: 'default_workspace' },
          { type: 'text', value: JSON.stringify(snapshot) },
          { type: 'integer', value: String(snapshot.updatedAt) },
        ]
      );
      if (!r.ok) return { ok: false, message: `Turso push failed (HTTP ${r.status}).` };
      return { ok: true, message: 'Workspace snapshot pushed to Turso.' };
    }

    if (cfg.provider === 'supabase') {
      const base = cleanBase(cfg.endpointUrl);
      const key = (cfg.apiKey || '').trim();
      const table = (cfg.collectionName || 'potion_sync').trim();
      const res = await fetch(`${base}/rest/v1/${encodeURIComponent(table)}`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify({
          id: 'default_workspace',
          payload: snapshot,
          updated_at: new Date().toISOString(),
        }),
      });
      if (!res.ok) {
        return { ok: false, message: `Supabase push failed (HTTP ${res.status}).` };
      }
      return { ok: true, message: 'Workspace snapshot pushed to Supabase.' };
    }

    if (cfg.provider === 'appwrite') {
      const base = cleanBase(cfg.endpointUrl || 'https://cloud.appwrite.io/v1');
      const projectId = (cfg.projectId || '').trim();
      const apiKey = (cfg.apiKey || '').trim();
      const dbId = (cfg.databaseId || '').trim();
      const colId = (cfg.collectionName || '').trim();
      const headers = {
        'X-Appwrite-Project': projectId,
        'X-Appwrite-Key': apiKey,
        'Content-Type': 'application/json',
      };
      const docUrl = `${base}/databases/${encodeURIComponent(dbId)}/collections/${encodeURIComponent(
        colId
      )}/documents/default_workspace`;

      // Try PATCH update first; if 404, POST create
      let res = await fetch(docUrl, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ data: { payload: JSON.stringify(snapshot) } }),
      });
      if (res.status === 404) {
        res = await fetch(
          `${base}/databases/${encodeURIComponent(dbId)}/collections/${encodeURIComponent(
            colId
          )}/documents`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              documentId: 'default_workspace',
              data: { payload: JSON.stringify(snapshot) },
            }),
          }
        );
      }
      if (!res.ok) return { ok: false, message: `Appwrite push failed (HTTP ${res.status}).` };
      return { ok: true, message: 'Workspace snapshot pushed to Appwrite.' };
    }

    if (cfg.provider === 'firebase') {
      const projectId = (cfg.projectId || '').trim();
      const apiKey = (cfg.apiKey || '').trim();
      const col = (cfg.collectionName || 'potion_sync').trim();
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/(default)/documents/${encodeURIComponent(
        col
      )}/default_workspace?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            payload: { stringValue: JSON.stringify(snapshot) },
            updatedAt: { integerValue: String(snapshot.updatedAt) },
          },
        }),
      });
      if (!res.ok) return { ok: false, message: `Firestore push failed (HTTP ${res.status}).` };
      return { ok: true, message: 'Workspace snapshot pushed to Firestore.' };
    }

    if (cfg.provider === 'mongodb') {
      const base = cleanBase(cfg.endpointUrl);
      const apiKey = (cfg.apiKey || '').trim();
      const res = await fetch(base, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}`, 'api-key': apiKey } : {}),
        },
        body: JSON.stringify({ id: 'default_workspace', payload: snapshot }),
      });
      if (!res.ok) return { ok: false, message: `MongoDB/REST push failed (HTTP ${res.status}).` };
      return { ok: true, message: 'Workspace snapshot pushed to endpoint.' };
    }

    return { ok: false, message: 'Unsupported provider.' };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Push failed.' };
  }
}

export async function pullWorkspaceSnapshot(
  cfg: CloudSyncConfig
): Promise<{ ok: boolean; message: string; snapshot?: PotionSyncSnapshot }> {
  if (cfg.provider === 'local') {
    return { ok: false, message: 'Select a cloud provider first.' };
  }

  try {
    if (cfg.provider === 'gdrive') {
      const token = (cfg.apiKey || '').trim();
      if (!token) return { ok: false, message: 'Enter your Google Drive OAuth access token.' };
      const fileName = (cfg.collectionName || 'potion-sync.json').trim();
      const q = encodeURIComponent(`name='${fileName.replace(/'/g, "\\'")}' and trashed=false`);
      const listRes = await fetch(
        `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&pageSize=1`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!listRes.ok) return { ok: false, message: `Google Drive pull failed (HTTP ${listRes.status}).` };
      const listed = (await listRes.json()) as { files?: { id: string }[] };
      const fileId = listed.files?.[0]?.id;
      if (!fileId) return { ok: false, message: `No "${fileName}" found in Google Drive yet.` };
      const dlRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!dlRes.ok) return { ok: false, message: `Google Drive download failed (HTTP ${dlRes.status}).` };
      const snapshot = (await dlRes.json()) as PotionSyncSnapshot;
      return { ok: true, message: 'Pulled workspace from Google Drive.', snapshot };
    }

    if (cfg.provider === 'onedrive') {
      const token = (cfg.apiKey || '').trim();
      if (!token) return { ok: false, message: 'Enter your OneDrive Microsoft Graph access token.' };
      const fileName = (cfg.collectionName || 'potion-sync.json').trim();
      const res = await fetch(
        `https://graph.microsoft.com/v1.0/me/drive/root:/Potion/${encodeURIComponent(fileName)}:/content`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.status === 404) return { ok: false, message: `No "Potion/${fileName}" found in OneDrive yet.` };
      if (!res.ok) return { ok: false, message: `OneDrive pull failed (HTTP ${res.status}).` };
      const snapshot = (await res.json()) as PotionSyncSnapshot;
      return { ok: true, message: 'Pulled workspace from OneDrive.', snapshot };
    }

    if (cfg.provider === 'turso') {
      const r = await tursoExec(
        cfg,
        'SELECT payload FROM potion_sync WHERE id = ? LIMIT 1',
        [{ type: 'text', value: 'default_workspace' }]
      );
      if (!r.ok) return { ok: false, message: `Turso pull failed (HTTP ${r.status}).` };
      const raw = r.rows?.[0]?.[0]?.value;
      if (!raw) return { ok: false, message: 'No cloud snapshot found yet in Turso.' };
      return {
        ok: true,
        message: 'Pulled workspace from Turso.',
        snapshot: JSON.parse(raw) as PotionSyncSnapshot,
      };
    }

    if (cfg.provider === 'supabase') {
      const base = cleanBase(cfg.endpointUrl);
      const key = (cfg.apiKey || '').trim();
      const table = (cfg.collectionName || 'potion_sync').trim();
      const res = await fetch(
        `${base}/rest/v1/${encodeURIComponent(table)}?id=eq.default_workspace&select=payload`,
        {
          headers: { apikey: key, Authorization: `Bearer ${key}` },
        }
      );
      if (!res.ok) return { ok: false, message: `Supabase pull failed (HTTP ${res.status}).` };
      const rows = (await res.json()) as { payload?: PotionSyncSnapshot }[];
      if (!rows[0]?.payload) return { ok: false, message: 'No cloud snapshot found yet.' };
      return { ok: true, message: 'Pulled workspace from Supabase.', snapshot: rows[0].payload };
    }

    if (cfg.provider === 'appwrite') {
      const base = cleanBase(cfg.endpointUrl || 'https://cloud.appwrite.io/v1');
      const projectId = (cfg.projectId || '').trim();
      const apiKey = (cfg.apiKey || '').trim();
      const dbId = (cfg.databaseId || '').trim();
      const colId = (cfg.collectionName || '').trim();
      const res = await fetch(
        `${base}/databases/${encodeURIComponent(dbId)}/collections/${encodeURIComponent(
          colId
        )}/documents/default_workspace`,
        {
          headers: { 'X-Appwrite-Project': projectId, 'X-Appwrite-Key': apiKey },
        }
      );
      if (!res.ok) return { ok: false, message: `Appwrite pull failed (HTTP ${res.status}).` };
      const doc = (await res.json()) as { payload?: string };
      if (!doc.payload) return { ok: false, message: 'No cloud snapshot found yet.' };
      return {
        ok: true,
        message: 'Pulled workspace from Appwrite.',
        snapshot: JSON.parse(doc.payload) as PotionSyncSnapshot,
      };
    }

    if (cfg.provider === 'firebase') {
      const projectId = (cfg.projectId || '').trim();
      const apiKey = (cfg.apiKey || '').trim();
      const col = (cfg.collectionName || 'potion_sync').trim();
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/(default)/documents/${encodeURIComponent(
        col
      )}/default_workspace?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url);
      if (!res.ok) return { ok: false, message: `Firestore pull failed (HTTP ${res.status}).` };
      const doc = (await res.json()) as { fields?: { payload?: { stringValue?: string } } };
      const raw = doc.fields?.payload?.stringValue;
      if (!raw) return { ok: false, message: 'No cloud snapshot found yet.' };
      return {
        ok: true,
        message: 'Pulled workspace from Firestore.',
        snapshot: JSON.parse(raw) as PotionSyncSnapshot,
      };
    }

    if (cfg.provider === 'mongodb') {
      const base = cleanBase(cfg.endpointUrl);
      const apiKey = (cfg.apiKey || '').trim();
      const res = await fetch(base, {
        headers: apiKey ? { Authorization: `Bearer ${apiKey}`, 'api-key': apiKey } : {},
      });
      if (!res.ok) return { ok: false, message: `Endpoint pull failed (HTTP ${res.status}).` };
      const data = (await res.json()) as { payload?: PotionSyncSnapshot };
      if (!data.payload) return { ok: false, message: 'No cloud snapshot found yet.' };
      return { ok: true, message: 'Pulled workspace from endpoint.', snapshot: data.payload };
    }

    return { ok: false, message: 'Unsupported provider.' };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Pull failed.' };
  }
}
