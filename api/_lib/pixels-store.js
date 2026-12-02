/**
 * REPOSITÓRIO MULTI-PIXEL TIKTOK (STONE SHOP)
 * Suporta múltiplos TikTok Pixels + CAPI Access Tokens simultâneos.
 * Camadas de persistência:
 *   1. Memória quente do servidor (atualizada instantaneamente pelo /admin)
 *   2. Vercel KV / Upstash Redis (se KV_REST_API_URL + KV_REST_API_TOKEN estiverem configurados)
 *   3. Env var TIKTOK_PIXELS_JSON (persistência permanente sem banco)
 *   4. data/pixels.json (fallback versionado no repositório)
 */
const fs = require('fs');
const path = require('path');
const { hasBlobConfigured, loadCloudState, saveCloudStatePatch, getCachedCloudStateSync, getCloudVersionSync } = require('./cloud-state');

const PIXELS_FILE = path.join(__dirname, '..', '..', 'data', 'pixels.json');
const KV_KEY = 'stoneshop:tiktok_pixels_v1';

const memState = global.__STONE_PIXELS_STATE__ || {
  pixels: null,
  kvLoaded: false,
  updatedAt: null,
};
global.__STONE_PIXELS_STATE__ = memState;

function normalizeProducts(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return Array.from(new Set(raw.map((x) => String(x || '').replace(/[^0-9]/g, '')).filter(Boolean)));
  }
  return Array.from(new Set(String(raw).split(/[\s,;|]+/).map((x) => x.replace(/[^0-9]/g, '')).filter(Boolean)));
}

function normalizePixel(item, idx = 0) {
  if (!item || typeof item !== 'object') return null;
  const pixel_id = String(item.pixel_id || item.pixelId || '').trim();
  if (!pixel_id) return null;
  const access_token = String(item.access_token || item.accessToken || '').trim();
  const test_event_code = String(item.test_event_code || item.testEventCode || '').trim();
  const name = String(item.name || item.label || `Pixel #${idx + 1}`).trim().slice(0, 60);
  const id = String(item.id || `px_${pixel_id.slice(-8).toLowerCase()}_${idx}`).trim();
  const active = item.active !== false;
  const products = normalizeProducts(item.products);
  return { id, name, pixel_id, access_token, test_event_code, active, products };
}

function normalizeList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  list.forEach((raw, idx) => {
    const p = normalizePixel(raw, idx);
    if (!p) return;
    if (seen.has(p.pixel_id)) return;
    seen.add(p.pixel_id);
    out.push(p);
  });
  return out;
}

function loadFallbackPixels() {
  // 1. Env var TIKTOK_PIXELS_JSON
  if (process.env.TIKTOK_PIXELS_JSON) {
    try {
      const parsed = JSON.parse(process.env.TIKTOK_PIXELS_JSON);
      const norm = normalizeList(parsed);
      if (norm.length > 0) return norm;
    } catch (_) {}
  }

  // 2. data/pixels.json
  try {
    if (fs.existsSync(PIXELS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PIXELS_FILE, 'utf8'));
      const norm = normalizeList(parsed);
      if (norm.length > 0) return norm;
    }
  } catch (_) {}

  // 3. Env var legada única
  const legacyId = process.env.TIKTOK_PIXEL_ID || 'DC87Q9RC77UE3V3AGSD0';
  const legacyToken = process.env.TIKTOK_ACCESS_TOKEN || 'ff796e3587fb0da511fb29d4c7845350288534b1';
  return [
    {
      id: 'px_principal',
      name: 'TikTok Principal (Stone Shop)',
      pixel_id: legacyId,
      access_token: legacyToken,
      test_event_code: '',
      active: true,
      products: [],
    },
  ];
}

function hasKvConfigured() {
  return Boolean(hasBlobConfigured() || (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN));
}

async function kvGetPixels() {
  if (!hasKvConfigured()) return null;
  try {
    const url = `${process.env.KV_REST_API_URL.replace(/\/$/, '')}/get/${encodeURIComponent(KV_KEY)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.result) return null;
    const parsed = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
    const norm = normalizeList(parsed);
    return norm.length ? norm : null;
  } catch (_) {
    return null;
  }
}

async function kvSetPixels(pixels) {
  if (!hasKvConfigured()) return false;
  try {
    const url = `${process.env.KV_REST_API_URL.replace(/\/$/, '')}/set/${encodeURIComponent(KV_KEY)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(pixels),
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}

function getPixelsSync() {
  const cloud = getCachedCloudStateSync();
  if (cloud && Array.isArray(cloud.pixels) && cloud.pixels.length > 0) {
    const norm = normalizeList(cloud.pixels);
    if (norm.length > 0) {
      memState.pixels = norm;
      return memState.pixels;
    }
  }
  if (!Array.isArray(memState.pixels)) {
    memState.pixels = loadFallbackPixels();
  }
  return memState.pixels;
}

async function getAllPixels() {
  if (hasBlobConfigured()) {
    const cloud = await loadCloudState(false);
    if (cloud && Array.isArray(cloud.pixels) && cloud.pixels.length > 0) {
      const norm = normalizeList(cloud.pixels);
      if (norm.length > 0) {
        memState.pixels = norm;
        memState.updatedAt = cloud.updatedAt || memState.updatedAt;
        return memState.pixels;
      }
    }
  }
  if (!memState.kvLoaded && process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    memState.kvLoaded = true;
    const kvList = await kvGetPixels();
    if (kvList && kvList.length > 0) {
      memState.pixels = kvList;
    }
  }
  return getPixelsSync();
}

function toPublicPixels(list) {
  return (list || []).map((p) => ({
    id: p.id,
    name: p.name,
    pixel_id: p.pixel_id,
    active: p.active !== false,
    products: Array.isArray(p.products) ? p.products : [],
  }));
}

function getPublicPixelsSync() {
  return toPublicPixels(getPixelsSync());
}

async function getPublicPixels() {
  return toPublicPixels(await getAllPixels());
}

async function getActivePixelsForProduct(productId) {
  const all = await getAllPixels();
  const pid = String(productId || '').replace(/[^0-9]/g, '');
  return all.filter((p) => {
    if (p.active === false) return false;
    if (!pid || !Array.isArray(p.products) || p.products.length === 0) return true;
    return p.products.includes(pid);
  });
}

async function savePixels(list) {
  const norm = normalizeList(list);
  memState.pixels = norm;
  memState.updatedAt = new Date().toISOString();
  let persistedCloud = false;
  if (hasBlobConfigured()) {
    const res = await saveCloudStatePatch({ pixels: norm });
    persistedCloud = Boolean(res && res.persisted);
  } else if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    persistedCloud = await kvSetPixels(norm);
  }
  return {
    pixels: norm,
    persisted_kv: persistedCloud,
    persistence_mode: persistedCloud
      ? (hasBlobConfigured() ? 'vercel_blob' : 'vercel_kv')
      : (process.env.TIKTOK_PIXELS_JSON ? 'env_and_memory' : 'memory_and_repo'),
    updatedAt: memState.updatedAt,
  };
}

function getPixelsVersion() {
  const cv = getCloudVersionSync();
  return `${memState.updatedAt || '0'}:${cv}`;
}

module.exports = {
  getPixelsSync,
  getAllPixels,
  getPublicPixelsSync,
  getPublicPixels,
  getActivePixelsForProduct,
  savePixels,
  normalizeList,
  hasKvConfigured,
  getPixelsVersion,
};
