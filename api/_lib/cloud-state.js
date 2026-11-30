/**
 * PERSISTÊNCIA EM NUVEM CRIPTOGRAFADA (VERCEL BLOB — AES-256-GCM)
 * Salva e sincroniza automaticamente Pixels, Overrides de Produtos (preço/bump/ativo)
 * e Configurações Globais do /admin entre todas as instâncias Serverless e redeploys.
 */
const crypto = require('crypto');

const BLOB_PATH = 'stoneshop-cloud-state-enc-v1.json';
const REFRESH_TTL_MS = 3000; // revalida a cada 3s para propagar edições do /admin quase instantaneamente

const cache = global.__STONE_CLOUD_CACHE__ || {
  data: null,
  loadedAt: 0,
  inflight: null,
  blobUrl: null,
};
global.__STONE_CLOUD_CACHE__ = cache;

function hasBlobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function getKey() {
  return crypto.createHash('sha256').update(String(process.env.BLOB_READ_WRITE_TOKEN || '')).digest();
}

function encryptJson(obj) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const plain = Buffer.from(JSON.stringify(obj), 'utf8');
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    v: 1,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: enc.toString('base64'),
  });
}

function decryptJson(rawStr) {
  const env = JSON.parse(String(rawStr));
  if (!env || env.v !== 1 || !env.iv || !env.tag || !env.data) return null;
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(env.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(env.tag, 'base64'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(env.data, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(plain.toString('utf8'));
}

async function getBlobSdk() {
  return await import('@vercel/blob');
}

async function fetchCloudStateRaw() {
  if (!hasBlobConfigured()) return null;
  try {
    const { list } = await getBlobSdk();
    let url = cache.blobUrl;
    if (!url) {
      const res = await list({ prefix: BLOB_PATH, limit: 5 });
      const exact = (res && Array.isArray(res.blobs) ? res.blobs : []).find((b) => b.pathname === BLOB_PATH);
      if (!exact || !exact.url) return null;
      url = exact.url;
      cache.blobUrl = url;
    }
    const resp = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
    if (resp.status === 404) {
      cache.blobUrl = null;
      return null;
    }
    if (!resp.ok) return null;
    const text = await resp.text();
    return decryptJson(text);
  } catch (err) {
    console.error('[CloudState] Falha ao ler Vercel Blob:', err.message);
    return null;
  }
}

async function loadCloudState(force = false) {
  if (!hasBlobConfigured()) return cache.data;
  const now = Date.now();
  if (!force && cache.data && (now - cache.loadedAt) < REFRESH_TTL_MS) {
    return cache.data;
  }
  if (cache.inflight) return cache.inflight;
  cache.inflight = (async () => {
    try {
      const fresh = await fetchCloudStateRaw();
      if (fresh && typeof fresh === 'object') {
        cache.data = fresh;
      } else if (!cache.data) {
        cache.data = {};
      }
      cache.loadedAt = Date.now();
      return cache.data;
    } finally {
      cache.inflight = null;
    }
  })();
  return cache.inflight;
}

async function saveCloudStatePatch(patch) {
  const current = (await loadCloudState(false)) || {};
  const next = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  cache.data = next;
  cache.loadedAt = Date.now();

  if (!hasBlobConfigured()) {
    return { persisted: false, state: next };
  }

  try {
    const { put } = await getBlobSdk();
    const encrypted = encryptJson(next);
    const blob = await put(BLOB_PATH, encrypted, {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
      cacheControlMaxAge: 0,
    });
    if (blob && blob.url) cache.blobUrl = blob.url;
    return { persisted: true, state: next, updatedAt: next.updatedAt };
  } catch (err) {
    console.error('[CloudState] Falha ao gravar Vercel Blob:', err.message);
    return { persisted: false, error: err.message, state: next };
  }
}

function getCachedCloudStateSync() {
  return cache.data || null;
}

function getCloudVersionSync() {
  return (cache.data && cache.data.updatedAt) || '0';
}

module.exports = {
  hasBlobConfigured,
  loadCloudState,
  saveCloudStatePatch,
  getCachedCloudStateSync,
  getCloudVersionSync,
};
