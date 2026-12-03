/**
 * REPOSITÓRIO CENTRAL DE ESTADO SERVER-SIDE (STONE SHOP)
 * Centraliza:
 *  1. Overrides de produtos salvos no /admin (preço, preço riscado, ativo, bump individual)
 *  2. Pedidos Pix gerados + Fila de Recuperação Automática + Controle Idempotente de CompletePayment
 *  3. Cálculo / Validação Server-Side de Preço Oficial a partir de data/produtos/index.js
 */
const produtosRegistry = require('../../data/produtos/index');
const { getCachedCloudStateSync, loadCloudState, saveCloudStatePatch } = require('./cloud-state');

const state = global.__STONE_SERVER_STATE__ || {
  productOverrides: {},
  orders: [],
  ordersByTx: new Map(),
  trafficEvents: [],
};
if (!Array.isArray(state.trafficEvents)) state.trafficEvents = [];
global.__STONE_SERVER_STATE__ = state;

function getEffectiveOverrides() {
  const cloud = getCachedCloudStateSync();
  const merged = {};
  if (cloud && cloud.productOverrides && typeof cloud.productOverrides === 'object') {
    Object.assign(merged, cloud.productOverrides);
  }
  for (const [k, v] of Object.entries(state.productOverrides || {})) {
    if (v === null) {
      delete merged[k];
    } else {
      merged[k] = Object.assign({}, merged[k] || {}, v);
    }
  }
  return merged;
}

function getOfficialProduct(id) {
  const key = String(id || '').replace(/[^0-9]/g, '');
  if (!key || !produtosRegistry[key]) return null;
  try {
    const base = produtosRegistry[key]();
    if (!base || base.redirect) return base;
    const ov = getEffectiveOverrides()[key];
    if (!ov) return base;

    const merged = JSON.parse(JSON.stringify(base));
    if (ov.nome && String(ov.nome).trim()) {
      const cleanName = String(ov.nome).trim();
      merged.product_title = cleanName;
      merged.title = `${cleanName} - Stone Shop`;
      if (merged.produto_atual) {
        merged.produto_atual.nome = cleanName;
        merged.produto_atual.name = cleanName;
      }
    }
    if (typeof ov.preco === 'number' && ov.preco > 0) {
      const pStr = ov.preco.toFixed(2).replace('.', ',');
      const [pInt, pCents] = pStr.split(',');
      merged.price_int = pInt;
      merged.price_cents = ',' + pCents;
      const val3x = (Math.floor((ov.preco / 3) * 100) / 100).toFixed(2).replace('.', ',');
      merged.installment_text = `3x R$ ${val3x}`;
      if (merged.produto_atual) {
        merged.produto_atual.preco = ov.preco;
        merged.produto_atual.price = ov.preco;
        merged.produto_atual.cupomPreco = ov.preco;
        merged.produto_atual.couponPrice = ov.preco;
        merged.produto_atual.installmentText = `3x R$ ${val3x} sem juros`;
        merged.produto_atual.parcelamento = `3x R$ ${val3x} sem juros`;
      }
    }
    if (ov.precoOrig) {
      const origClean = String(ov.precoOrig).startsWith('R$') ? String(ov.precoOrig) : `R$ ${ov.precoOrig}`;
      merged.price_original = origClean;
      const numOrig = parseFloat(String(ov.precoOrig).replace(/\./g, '').replace(/[^\d,]/g, '').replace(',', '.'));
      if (!isNaN(numOrig) && numOrig > 0 && merged.produto_atual) {
        merged.produto_atual.preco_antigo = numOrig;
        merged.produto_atual.precoOrig = numOrig;
        merged.produto_atual.originalPrice = numOrig;
        if (merged.produto_atual.preco && numOrig > merged.produto_atual.preco) {
          const pct = Math.round(((numOrig - merged.produto_atual.preco) / numOrig) * 100);
          if (pct > 0 && pct < 99) {
            merged.discount_badge = `-${pct}%`;
            merged.produto_atual.desc = pct;
            merged.produto_atual.desconto = pct;
          }
        }
      }
    }
    if (ov.vendidos !== undefined && ov.vendidos !== null && String(ov.vendidos).trim() !== '') {
      const vDigits = String(ov.vendidos).replace(/[^\d]/g, '');
      if (vDigits) {
        merged.sold_count = `${vDigits} vendidos on-line`;
        if (merged.produto_atual) merged.produto_atual.sales = `${vDigits} vendidos on-line`;
      }
    }
    if (ov.categoria && String(ov.categoria).trim() && merged.produto_atual) {
      merged.produto_atual.categoria = String(ov.categoria).trim();
    }
    if (ov.order_bump !== undefined) {
      merged.order_bump = ov.order_bump;
    }
    if (ov.ativo !== undefined) {
      merged.ativo = ov.ativo;
    }
    if (ov.deleted !== undefined) {
      merged.deleted = Boolean(ov.deleted);
      merged.deletedAt = ov.deletedAt || null;
    }
    if (ov.destaque !== undefined) {
      merged.destaque = Boolean(ov.destaque);
    }
    if (ov.cupom_badge !== undefined) {
      merged.cupom_badge = ov.cupom_badge;
    }
    return merged;
  } catch (e) {
    return null;
  }
}

function setProductOverride(id, patch) {
  const key = String(id || '').replace(/[^0-9]/g, '');
  if (!key) return null;
  const existing = getEffectiveOverrides()[key] || {};
  state.productOverrides[key] = {
    ...existing,
    ...(patch || {}),
    updatedAt: new Date().toISOString(),
  };
  return state.productOverrides[key];
}

function setBulkProductOverrides(updates) {
  const results = {};
  if (!Array.isArray(updates)) return results;
  for (const item of updates) {
    if (!item || !item.productId) continue;
    const saved = setProductOverride(item.productId, item.patch || {});
    if (saved) results[String(item.productId).replace(/[^0-9]/g, '')] = saved;
  }
  return results;
}

function resetProductOverride(id) {
  const key = String(id || '').replace(/[^0-9]/g, '');
  if (!key) return;
  state.productOverrides[key] = null;
}

function resetAllProductOverrides(onlyTrash = false) {
  const eff = getEffectiveOverrides();
  if (onlyTrash) {
    for (const [k, v] of Object.entries(eff)) {
      if (v && v.deleted) {
        setProductOverride(k, { deleted: false, deletedAt: null, ativo: true });
      }
    }
    return;
  }
  for (const k of Object.keys(eff)) {
    state.productOverrides[k] = null;
  }
}

function replaceAllProductOverrides(newMap) {
  const eff = getEffectiveOverrides();
  for (const k of Object.keys(eff)) {
    state.productOverrides[k] = null;
  }
  if (newMap && typeof newMap === 'object') {
    for (const [k, v] of Object.entries(newMap)) {
      const cleanK = String(k).replace(/[^0-9]/g, '');
      if (cleanK && v && typeof v === 'object') {
        state.productOverrides[cleanK] = { ...v, updatedAt: v.updatedAt || new Date().toISOString() };
      }
    }
  }
}

function getAllProductOverrides() {
  return getEffectiveOverrides();
}

/**
 * Valida o valor cobrado no Pix contra a tabela oficial de produtos no servidor.
 * Impede adulteração via DevTools (ex: enviar R$ 1,00 num produto de R$ 149,00),
 * preservando compatibilidade com cupons legítimos e bumps do checkout.
 */
function validateServerSideAmount(requestedAmount, items) {
  let reqVal = Number(requestedAmount) || 0;
  if (reqVal > 500 && (!Array.isArray(items) || items.length === 0)) {
    reqVal = Number((reqVal / 100).toFixed(2));
  }

  if (Array.isArray(items) && items.length > 0) {
    let officialSubtotal = 0;
    let matchedOfficialItems = 0;

    for (const item of items) {
      const pid = item && (item.id || item.product_id || item.prodId);
      const qty = Math.max(1, Math.min(50, parseInt(item && (item.qty || item.quantidade || item.quantity), 10) || 1));
      const official = pid ? getOfficialProduct(pid) : null;

      if (official && official.produto_atual && Number(official.produto_atual.preco) > 0) {
        officialSubtotal += Number(official.produto_atual.preco) * qty;
        matchedOfficialItems++;
      } else if (item && Number(item.preco) > 0) {
        officialSubtotal += Number(item.preco) * qty;
      }
    }

    if (matchedOfficialItems > 0 && officialSubtotal > 0) {
      // Permite até 35% de desconto legítimo de cupom/primeira compra, mas bloqueia valores fraudados abaixo disso
      const minAllowed = Number((officialSubtotal * 0.65).toFixed(2));
      if (reqVal < minAllowed) {
        return Number(officialSubtotal.toFixed(2));
      }
      // Se enviou em centavos por engano (ex: 1990 em vez de 19.90)
      if (reqVal > officialSubtotal * 20 && Math.abs(reqVal / 100 - officialSubtotal) < officialSubtotal * 0.5) {
        return Number((reqVal / 100).toFixed(2));
      }
      return Number(reqVal.toFixed(2));
    }
  }

  if (reqVal > 500) reqVal = Number((reqVal / 100).toFixed(2));
  if (reqVal < 5) reqVal = 29.90;
  return Number(reqVal.toFixed(2));
}

function getMergedOrders() {
  const cloud = getCachedCloudStateSync();
  const cloudOrders = (cloud && Array.isArray(cloud.orders)) ? cloud.orders : [];
  const byTx = new Map();
  for (const o of [...state.orders, ...cloudOrders]) {
    if (!o || !o.txid) continue;
    const key = String(o.txid);
    const prev = byTx.get(key);
    if (!prev) {
      byTx.set(key, { ...o });
    } else {
      const isPaid = prev.status === 'paid' || o.status === 'paid';
      byTx.set(key, {
        ...o,
        ...prev,
        status: isPaid ? 'paid' : (prev.status || o.status || 'pending'),
        paidAt: prev.paidAt || o.paidAt || null,
        capiCompleteSent: Boolean(prev.capiCompleteSent || o.capiCompleteSent),
      });
    }
  }
  const merged = Array.from(byTx.values()).sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );
  return merged.slice(0, 200);
}

async function persistOrdersToCloud() {
  try {
    await loadCloudState(true);
    const merged = getMergedOrders();
    state.orders = merged;
    state.ordersByTx = new Map(merged.map((o) => [String(o.txid), o]));
    await saveCloudStatePatch({ orders: merged });
  } catch (e) {
    console.error('[StoreState] persistOrdersToCloud err:', e.message);
  }
}

async function clearAllOrders() {
  state.orders = [];
  state.ordersByTx = new Map();
  try {
    await saveCloudStatePatch({ orders: [] });
  } catch (_) {}
}

function registerPixOrder(order) {
  const txid = String(order.txid || order.identifier || `ord_${Date.now()}`);
  const record = {
    txid,
    orderNum: order.orderNum || Math.floor(10000 + Math.random() * 90000),
    status: order.status || 'pending',
    amount: Number(order.amount) || 0,
    pixCode: order.pixCode || '',
    customer: order.customer || {},
    items: Array.isArray(order.items) ? order.items : [],
    tracking: order.tracking || {},
    pageUrl: order.pageUrl || 'https://ofertas-natal-br.vercel.app/pages/pix',
    capiCompleteSent: false,
    createdAt: new Date().toISOString(),
    paidAt: null,
  };
  state.ordersByTx.set(txid, record);
  state.orders = [record, ...state.orders.filter((x) => String(x.txid) !== txid)].slice(0, 200);
  return record;
}

function markOrderPaid(txid) {
  const key = String(txid || '');
  const merged = getMergedOrders();
  let rec = state.ordersByTx.get(key) || merged.find((x) => String(x.txid) === key) || null;
  if (!rec) return { record: null, firstTimePaid: false };
  const firstTimePaid = rec.status !== 'paid';
  rec.status = 'paid';
  if (!rec.paidAt) rec.paidAt = new Date().toISOString();
  state.ordersByTx.set(key, rec);
  state.orders = [rec, ...merged.filter((x) => String(x.txid) !== key)].slice(0, 200);
  return { record: rec, firstTimePaid };
}

function listOrdersWithRecovery() {
  const now = Date.now();
  const allOrders = getMergedOrders();
  return allOrders.map((o) => {
    const ageMs = now - new Date(o.createdAt).getTime();
    const recoveryReady = o.status === 'pending' && ageMs >= 5 * 60 * 1000;
    const phoneDigits = String((o.customer && o.customer.phone) || '').replace(/\D/g, '');
    const waPhone = phoneDigits.startsWith('55') ? phoneDigits : (phoneDigits ? `55${phoneDigits}` : '');
    const firstItem = (o.items && o.items[0] && (o.items[0].nome || o.items[0].title)) || 'seu pedido';
    const waMsg = `Olá ${(o.customer && o.customer.name) || ''}! Notamos que o seu PIX de R$ ${Number(o.amount || 0).toFixed(2).replace('.', ',')} referente a *${firstItem}* ainda está aguardando confirmação. Posso te enviar o código Copia e Cola por aqui para garantir o envio hoje com Frete Grátis?`;
    return {
      ...o,
      ageMinutes: Math.floor(ageMs / 60000),
      recoveryReady,
      whatsappRecoveryUrl: waPhone ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waMsg)}` : '',
    };
  });
}

function classifyDevice(ua) {
  const s = String(ua || '').toLowerCase();
  if (/tiktok|musical_ly|bytedancewebview/i.test(s)) return 'TikTok App';
  if (/iphone|ipad|ipod|ios/i.test(s)) return 'iPhone / iOS';
  if (/android/i.test(s)) return 'Android';
  if (/windows|macintosh|linux|x11/i.test(s)) return 'Desktop';
  return 'Outros / Bot';
}

let lastTrafficFlushTs = 0;

function getMergedTrafficEvents() {
  const cloud = getCachedCloudStateSync();
  const cloudEvs = (cloud && Array.isArray(cloud.trafficEvents)) ? cloud.trafficEvents : [];
  const seen = new Set();
  const out = [];
  for (const e of [...cloudEvs, ...state.trafficEvents]) {
    if (!e || !e.ts) continue;
    const k = e.eid || `${e.ts}_${e.path || ''}_${e.device || ''}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(e);
  }
  out.sort((a, b) => a.ts - b.ts);
  return out.slice(-800);
}

function recordTrafficHit({ allowed = true, blockedReason = '', isAdBot = false, ua = '', productId = null, pathUrl = '/' }) {
  try {
    const now = Date.now();
    state.trafficEvents.push({
      eid: `${now}_${Math.random().toString(36).slice(2, 7)}`,
      ts: now,
      allowed: !!allowed,
      blockedReason: blockedReason || '',
      isAdBot: !!isAdBot,
      device: classifyDevice(ua),
      productId: productId ? Number(productId) : null,
      path: String(pathUrl || '/').slice(0, 80),
    });
    if (state.trafficEvents.length > 800) {
      state.trafficEvents.splice(0, state.trafficEvents.length - 600);
    }
    if (now - lastTrafficFlushTs > 5000) {
      lastTrafficFlushTs = now;
      loadCloudState(false).then(() => {
        const merged = getMergedTrafficEvents();
        state.trafficEvents = merged;
        return saveCloudStatePatch({ trafficEvents: merged });
      }).catch(() => {});
    }
  } catch (_) {}
}

function getDashboardTelemetry(period = 'hoje') {
  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  let startTs = 0;
  let endTs = now + 60000;

  if (period === 'hoje') {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    startTs = d.getTime();
  } else if (period === 'ontem') {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    endTs = d.getTime();
    startTs = endTs - DAY;
  } else if (period === '7d') {
    startTs = now - 7 * DAY;
  } else if (period === '30d') {
    startTs = now - 30 * DAY;
  }

  const allEvs = getMergedTrafficEvents();
  const events = allEvs.filter((e) => e.ts >= startTs && e.ts <= endTs);
  let allowed = 0;
  let blocked = 0;
  let adReviewBots = 0;
  const devices = { 'TikTok App': 0, 'Android': 0, 'iPhone / iOS': 0, 'Desktop': 0, 'Outros / Bot': 0 };
  const botTypes = {};
  const prodHits = {};

  const bucketCount = 12;
  const span = Math.max(60 * 60 * 1000, (period === 'hoje' || period === 'ontem' ? DAY : (now - Math.max(startTs, now - 7 * DAY))));
  const bucketStart = period === 'ontem' ? startTs : (now - span);
  const bucketMs = span / bucketCount;
  const series = Array.from({ length: bucketCount }, (_, i) => {
    const t = new Date(bucketStart + i * bucketMs);
    const label = (period === '7d' || period === '30d' || period === 'total')
      ? t.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
      : t.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
    return { label, allowed: 0, blocked: 0 };
  });

  for (const e of events) {
    if (e.allowed) allowed++;
    else blocked++;
    if (e.isAdBot) adReviewBots++;
    devices[e.device] = (devices[e.device] || 0) + 1;

    if (!e.allowed) {
      const r = e.blockedReason || 'Scraper / Bot';
      botTypes[r] = (botTypes[r] || 0) + 1;
    } else if (e.isAdBot) {
      botTypes['Ads Review Bot (Whitelist ✅)'] = (botTypes['Ads Review Bot (Whitelist ✅)'] || 0) + 1;
    }

    if (e.productId) {
      prodHits[e.productId] = (prodHits[e.productId] || 0) + 1;
    }

    const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor((e.ts - bucketStart) / bucketMs)));
    if (e.allowed) series[idx].allowed++;
    else series[idx].blocked++;
  }

  const total = allowed + blocked;
  const approvalRate = total > 0 ? Math.round((allowed / total) * 100) : 100;

  return {
    period,
    total,
    allowed,
    blocked,
    adReviewBots,
    approvalRate,
    series,
    devices,
    botTypes,
    prodHits,
    updatedAt: new Date().toISOString(),
  };
}

module.exports = {
  getOfficialProduct,
  setProductOverride,
  setBulkProductOverrides,
  resetProductOverride,
  resetAllProductOverrides,
  replaceAllProductOverrides,
  getAllProductOverrides,
  validateServerSideAmount,
  registerPixOrder,
  persistOrdersToCloud,
  clearAllOrders,
  markOrderPaid,
  listOrdersWithRecovery,
  recordTrafficHit,
  getDashboardTelemetry,
};
