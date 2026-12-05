import { createSign } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';

const api = 'https://www.templedb.org/api/temples';
const pageSize = 100;
const apply = process.argv.includes('--apply');

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`TempleDB request failed (${response.status}): ${url}`);
  return response.json();
}

async function loadList() {
  const firstUrl = new URL(api);
  firstUrl.searchParams.set('fields', 'id,name,status');
  firstUrl.searchParams.set('limit', String(pageSize));
  firstUrl.searchParams.set('offset', '0');
  const firstPage = await getJson(firstUrl);
  const total = firstPage.pagination?.total;
  if (!Number.isInteger(total) || total <= 0 || !Array.isArray(firstPage.temples)) {
    throw new Error('TempleDB response did not include a valid temple list and pagination total.');
  }

  const temples = [...firstPage.temples];
  for (let offset = pageSize; offset < total; offset += pageSize) {
    const url = new URL(api);
    url.searchParams.set('fields', 'id,name,status');
    url.searchParams.set('limit', String(pageSize));
    url.searchParams.set('offset', String(offset));
    const page = await getJson(url);
    if (!Array.isArray(page.temples)) throw new Error(`TempleDB page at offset ${offset} is invalid.`);
    temples.push(...page.temples);
  }
  if (temples.length !== total) {
    throw new Error(`TempleDB reported ${total} records but returned ${temples.length}. Refusing a partial sync.`);
  }
  return temples;
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await mapper(items[index]);
    }
  }));
  return results;
}

const listed = await loadList();
const ids = new Set();
for (const temple of listed) {
  if (!temple?.id || !temple.name || ids.has(temple.id)) {
    throw new Error('TempleDB list contains an incomplete temple or duplicate ID. Refusing to sync.');
  }
  ids.add(temple.id);
}

const detailed = await mapWithConcurrency(listed, 8, async (temple) => {
  const url = new URL(`${api}/${encodeURIComponent(temple.id)}`);
  url.searchParams.set('fields', 'id,name,status,location.latitude,location.longitude');
  const result = await getJson(url);
  const value = result.temple;
  if (!value || value.id !== temple.id) throw new Error(`TempleDB detail response did not match ${temple.id}.`);
  return {
    id: temple.id,
    name: value.name ?? temple.name,
    status: value.status ?? temple.status ?? '',
    latitude: value.location?.latitude,
    longitude: value.location?.longitude,
    sourceUrl: `${api}/${encodeURIComponent(temple.id)}`,
  };
});

const withCoordinates = detailed.filter((temple) => Number.isFinite(temple.latitude)
  && Number.isFinite(temple.longitude)
  && temple.latitude >= -90 && temple.latitude <= 90
  && temple.longitude >= -180 && temple.longitude <= 180);
const withoutCoordinates = detailed.length - withCoordinates.length;
if (!withCoordinates.length) throw new Error('TempleDB returned no temples with valid coordinates.');

console.log(`TempleDB returned ${listed.length} temples; ${withCoordinates.length} have coordinates${withoutCoordinates ? `, ${withoutCoordinates} do not` : ''}.`);
if (!apply) {
  console.log('Dry run: no Firestore writes made. Pass --apply to sync records.');
  process.exit(0);
}

const credentialPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
const projectId = process.env.FIRESTORE_PROJECT_ID;
if (!credentialPath || !projectId) {
  throw new Error('Set GOOGLE_APPLICATION_CREDENTIALS and FIRESTORE_PROJECT_ID in the current shell.');
}
const credentials = JSON.parse(await readFile(credentialPath, 'utf8'));
if (credentials.project_id !== projectId || !credentials.client_email || !credentials.private_key) {
  throw new Error('Admin credentials do not match FIRESTORE_PROJECT_ID or are incomplete.');
}

function base64Url(value) {
  return Buffer.from(value).toString('base64url');
}

function createAssertion() {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64Url(JSON.stringify({
    iss: credentials.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = `${header}.${payload}`;
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  return `${unsigned}.${signer.sign(credentials.private_key).toString('base64url')}`;
}

async function getAccessToken() {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: createAssertion(),
    }),
  });
  if (!response.ok) throw new Error(`Google token request failed (${response.status}).`);
  const result = await response.json();
  if (typeof result.access_token !== 'string') throw new Error('Google token response did not include an access token.');
  return result.access_token;
}

const firestoreValue = {
  string: (value) => ({ stringValue: value }),
  number: (value) => ({ doubleValue: value }),
};
const token = await getAccessToken();
const database = `projects/${projectId}/databases/(default)`;
const endpoint = `https://firestore.googleapis.com/v1/${database}/documents:commit`;
const syncedAt = new Date().toISOString();
const fieldPaths = ['name', 'status', 'latitude', 'longitude', 'sourceUrl', 'sourceName', 'syncedAt'];

for (let offset = 0; offset < detailed.length; offset += 400) {
  const batch = detailed.slice(offset, offset + 400);
  const writes = batch.map((temple) => ({
    update: {
      name: `${database}/documents/temples/${temple.id}`,
      fields: {
        name: firestoreValue.string(temple.name),
        status: firestoreValue.string(temple.status),
        sourceUrl: firestoreValue.string(temple.sourceUrl),
        sourceName: firestoreValue.string('TempleDB'),
        syncedAt: firestoreValue.string(syncedAt),
        ...(Number.isFinite(temple.latitude) && Number.isFinite(temple.longitude)
          ? {
            latitude: firestoreValue.number(temple.latitude),
            longitude: firestoreValue.number(temple.longitude),
          }
          : {}),
      },
    },
    updateMask: { fieldPaths },
  }));
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ writes }),
  });
  if (!response.ok) throw new Error(`Firestore write failed for batch at offset ${offset} (${response.status}).`);
}

console.log(`Synced ${detailed.length} temple records into Firestore collection temples.`);
