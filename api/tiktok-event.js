const https = require('https');
const crypto = require('crypto');
const { getAllPixels, getActivePixelsForProduct } = require('./_lib/pixels-store');

function sha256(str) {
  if (!str) return undefined;
  return crypto.createHash('sha256').update(String(str).trim().toLowerCase()).digest('hex');
}

function normalizePhone(phone) {
  if (!phone) return undefined;
  let digits = String(phone).replace(/\D/g, '');
  if (!digits) return undefined;
  if (digits.length <= 11 && !digits.startsWith('55')) {
    digits = '55' + digits;
  }
  return '+' + digits;
}

function buildUserData(user) {
  const u = user || {};
  const userData = {};
  if (u.email) userData.email = sha256(u.email);
  if (u.phone) {
    const p = normalizePhone(u.phone);
    if (p) userData.phone = sha256(p);
  }
  if (u.external_id) userData.external_id = sha256(u.external_id);
  if (u.ip) userData.ip = u.ip;
  if (u.user_agent) userData.user_agent = u.user_agent;
  if (u.ttclid) userData.ttclid = u.ttclid;
  if (u.ttp) userData.ttp = u.ttp;
  return userData;
}

function postSingleTikTokCapi({ pixel_id, access_token, test_event_code, event, event_id, event_time, userData, pageUrl, properties }) {
  return new Promise((resolve) => {
    try {
      if (!pixel_id || !access_token) {
        return resolve({
          pixel_id: pixel_id || '',
          ok: false,
          skipped: true,
          error: !access_token ? 'Sem Access Token CAPI cadastrado' : 'Sem Pixel ID',
        });
      }

      const bodyObj = {
        event_source: 'web',
        event_source_id: pixel_id,
        data: [
          {
            event: event,
            event_time: event_time || Math.floor(Date.now() / 1000),
            event_id: String(event_id || ('evt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7))),
            user: userData,
            page: {
              url: pageUrl || 'https://stoneshop-oficial.vercel.app/',
            },
            properties: properties || {},
          },
        ],
      };

      if (test_event_code) {
        bodyObj.test_event_code = String(test_event_code).trim();
      }

      const payload = JSON.stringify(bodyObj);

      const req = https.request('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Access-Token': access_token,
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: 6000,
      }, (res) => {
        let body = '';
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            const ok = res.statusCode >= 200 && res.statusCode < 300 && Number(parsed.code) === 0;
            resolve({
              pixel_id,
              statusCode: res.statusCode,
              ok,
              tiktok_code: parsed.code,
              tiktok_message: parsed.message || 'OK',
              data: parsed,
            });
          } catch (_) {
            resolve({
              pixel_id,
              statusCode: res.statusCode,
              ok: false,
              tiktok_message: body.slice(0, 180),
            });
          }
        });
      });

      req.on('error', (err) => {
        console.error('[TikTok CAPI] Erro de rede:', err.message);
        resolve({ pixel_id, ok: false, error: err.message });
      });

      req.on('timeout', () => {
        req.destroy();
        resolve({ pixel_id, ok: false, error: 'timeout' });
      });

      req.write(payload);
      req.end();
    } catch (err) {
      console.error('[TikTok CAPI] Falha de execucao:', err.message);
      resolve({ pixel_id: pixel_id || '', ok: false, error: err.message });
    }
  });
}

function inferProductId(properties, explicitProductId) {
  if (explicitProductId) return String(explicitProductId).replace(/[^0-9]/g, '');
  const contents = properties && Array.isArray(properties.contents) ? properties.contents : [];
  if (contents.length && contents[0] && contents[0].content_id) {
    return String(contents[0].content_id).replace(/[^0-9]/g, '');
  }
  return '';
}

async function sendTikTokServerEvent({ event, event_id, event_time, user = {}, properties = {}, page = {}, product_id = '', target_pixels = null, force_test_code = null, mode = null }) {
  let pixelsToFire = [];

  if (Array.isArray(target_pixels) && target_pixels.length > 0) {
    pixelsToFire = target_pixels;
  } else {
    const pid = inferProductId(properties, product_id);
    pixelsToFire = await getActivePixelsForProduct(pid);
  }

  const userData = buildUserData(user);
  const pageUrl = (page && page.url) || 'https://stoneshop-oficial.vercel.app/';

  const results = await Promise.all(
    pixelsToFire.map((px) => {
      let testCode = '';
      if (mode === 'live') {
        testCode = '';
      } else if (force_test_code) {
        testCode = String(force_test_code).trim();
      } else if (mode === 'test') {
        testCode = px.test_event_code || '';
      } else if (px.test_event_code) {
        testCode = px.test_event_code;
      }

      return postSingleTikTokCapi({
        pixel_id: px.pixel_id,
        access_token: px.access_token,
        test_event_code: testCode,
        event,
        event_id,
        event_time,
        userData,
        pageUrl,
        properties,
      }).then((r) => ({ name: px.name || px.pixel_id, ...r }));
    })
  );

  const okCount = results.filter((r) => r.ok).length;
  return {
    dispatched: results.length,
    ok_count: okCount,
    all_ok: results.length > 0 && okCount === results.length,
    results,
  };
}

async function handleWarmupFunnel(body, clientIp, clientUa) {
  const allPixels = await getAllPixels();
  const requestedIds = Array.isArray(body.pixel_ids) ? body.pixel_ids.map((x) => String(x).trim()).filter(Boolean) : [];
  let targets = [];
  if (requestedIds.length > 0) {
    targets = allPixels.filter((p) => requestedIds.includes(p.pixel_id) || requestedIds.includes(p.id));
  } else {
    targets = allPixels.filter((p) => p.active !== false);
  }

  if (targets.length === 0) {
    return { ok: false, error: 'Nenhum pixel ativo encontrado para disparar.' };
  }

  const mode = body.mode === 'test' ? 'test' : 'live';
  const overrideTestCode = body.test_event_code ? String(body.test_event_code).trim() : '';
  const productId = String(body.product_id || '126').replace(/[^0-9]/g, '') || '126';
  const productName = String(body.product_name || 'Patinete Elétrico Infantil Dobrável c/ LED').trim();
  const value = Math.max(1, Number(body.value) || 47.89);
  const runId = String(body.run_id || Date.now());
  const eventIds = body.event_ids && typeof body.event_ids === 'object' ? body.event_ids : {};

  // Identidade sintética realista para EMQ alto (hasheada em SHA-256 pela CAPI — não cria pedido real no financeiro)
  const syntheticUser = {
    email: (body.user && body.user.email) || `cliente.verificacao.${runId.slice(-4)}@stoneshop.com.br`,
    phone: (body.user && body.user.phone) || '11988776655',
    external_id: `warmup_${runId}`,
    ip: (body.user && body.user.ip) || clientIp || '177.71.128.10',
    user_agent: (body.user && body.user.user_agent) || clientUa || 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
    ttclid: (body.user && body.user.ttclid) || '',
    ttp: (body.user && body.user.ttp) || '',
  };

  const baseProps = {
    value,
    currency: 'BRL',
    content_type: 'product',
    contents: [
      {
        content_id: productId,
        content_type: 'product',
        content_name: productName,
        quantity: 1,
        price: value,
      },
    ],
  };

  const baseTime = Math.floor(Date.now() / 1000);
  const funnelSteps = [
    { event: 'PageView', url: `https://stoneshop-oficial.vercel.app/produto-${productId}`, props: {}, offset: -5 },
    { event: 'ViewContent', url: `https://stoneshop-oficial.vercel.app/produto-${productId}`, props: baseProps, offset: -4 },
    { event: 'AddToCart', url: `https://stoneshop-oficial.vercel.app/produto-${productId}`, props: baseProps, offset: -3 },
    { event: 'InitiateCheckout', url: 'https://stoneshop-oficial.vercel.app/pages/resumo', props: baseProps, offset: -2 },
    { event: 'PlaceAnOrder', url: 'https://stoneshop-oficial.vercel.app/pages/pix', props: baseProps, offset: -1 },
    { event: 'CompletePayment', url: 'https://stoneshop-oficial.vercel.app/pages/pix', props: baseProps, offset: 0 },
  ];

  const stepsOut = [];
  for (const step of funnelSteps) {
    const evId = String(eventIds[step.event] || `warmup_${step.event.toLowerCase()}_${runId}`);
    const r = await sendTikTokServerEvent({
      event: step.event,
      event_id: evId,
      event_time: baseTime + step.offset,
      user: syntheticUser,
      page: { url: step.url },
      properties: step.props,
      target_pixels: targets,
      mode,
      force_test_code: mode === 'test' ? overrideTestCode : null,
    });
    stepsOut.push({
      event: step.event,
      event_id: evId,
      ok_count: r.ok_count,
      dispatched: r.dispatched,
      all_ok: r.all_ok,
      results: r.results,
    });
  }

  return {
    ok: true,
    mode,
    run_id: runId,
    product: { id: productId, name: productName, value },
    pixels_count: targets.length,
    steps: stepsOut,
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Access-Token');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    let body = req.body || {};
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch (_) { body = {}; }
    }

    const clientIp = req.headers['x-forwarded-for']
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : (req.headers['x-real-ip'] || (req.socket && req.socket.remoteAddress) || '');
    const clientUa = req.headers['user-agent'] || '';

    // Ativador / Aquecedor de Funil Completo em 1 Clique (sem criar venda falsa no financeiro)
    if (body.action === 'warmup_funnel') {
      const report = await handleWarmupFunnel(body, clientIp, clientUa);
      return res.status(report.ok ? 200 : 400).json(report);
    }

    const user = Object.assign({}, body.user || {}, {
      ip: (body.user && body.user.ip) || clientIp,
      user_agent: (body.user && body.user.user_agent) || clientUa,
    });

    // Opcionalmente filtrar por pixel_id específico (ex: botão de teste individual)
    let targetPixels = null;
    if (body.pixel_id) {
      const all = await getAllPixels();
      const found = all.find((p) => p.pixel_id === String(body.pixel_id).trim());
      if (found) targetPixels = [found];
    }

    const result = await sendTikTokServerEvent({
      event: body.event || 'PageView',
      event_id: body.event_id,
      event_time: body.event_time,
      user,
      page: body.page || { url: req.headers.referer || 'https://stoneshop-oficial.vercel.app/' },
      properties: body.properties || {},
      product_id: body.product_id || '',
      target_pixels: targetPixels,
      mode: body.mode || null,
      force_test_code: body.test_event_code || null,
    });

    return res.status(200).json({ ok: true, result });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

module.exports.sendTikTokServerEvent = sendTikTokServerEvent;
