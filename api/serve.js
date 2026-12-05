const fs = require('fs');
const path = require('path');
const { recordTrafficHit, getAllProductOverrides } = require('./_lib/store-state');
const { loadCloudState } = require('./_lib/cloud-state');

function escapeHtmlBasic(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function applyStorefrontOverrides(html, overrides) {
  if (!html || !overrides || typeof overrides !== 'object') return html;
  const ovKeys = Object.keys(overrides);
  if (ovKeys.length === 0) return html;

  let out = html;

  // 1. Processa todos os cards <a class="product-card-rec" ... data-id="ID" ...>...</a>
  const pinnedCards = [];
  out = out.replace(/<!--\s*PRODUTO\s+\d+\s*-->\s*<a\b[^>]*class="[^"]*product-card-rec[^"]*"[^>]*>[\s\S]*?<\/a>/gi, (cardHtml) => {
    const idMatch = cardHtml.match(/data-id="(\d+)"/i);
    if (!idMatch) return cardHtml;
    const pid = idMatch[1];
    const ov = overrides[pid];
    if (!ov) return cardHtml;

    // Se está na Lixeira ou Oculto -> remove permanentemente da vitrine!
    if (ov.deleted === true || ov.ativo === false) {
      return '';
    }

    let updated = cardHtml;

    if (ov.nome && String(ov.nome).trim()) {
      const cleanName = String(ov.nome).trim();
      const safeName = escapeHtmlBasic(cleanName);
      const searchName = cleanName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
      updated = updated.replace(/data-nome="[^"]*"/i, `data-nome="${escapeHtmlBasic(searchName)}"`);
      updated = updated.replace(/(<h3\b[^>]*class="[^"]*product-name[^"]*"[^>]*>(?:\s*<img\b[^>]*class="[^"]*tt-bf-pill-img[^"]*"[^>]*\/?>)?)([\s\S]*?)(<\/h3>)/i, `$1${safeName}$3`);
    }

    if (typeof ov.preco === 'number' && ov.preco > 0) {
      const [pInt, pDec] = ov.preco.toFixed(2).split('.');
      updated = updated.replace(/(<span\b[^>]*class="[^"]*price-int[^"]*"[^>]*>)[^<]*(<\/span>)/i, `$1${pInt}$2`);
      updated = updated.replace(/(<span\b[^>]*class="[^"]*price-dec[^"]*"[^>]*>)[^<]*(<\/span>)/i, `$1,${pDec}$2`);
    }

    if (ov.precoOrig && String(ov.precoOrig).trim()) {
      const origStr = String(ov.precoOrig).trim().replace(/^R\$\s*/i, '');
      updated = updated.replace(/(<span\b[^>]*class="[^"]*price-orig[^"]*"[^>]*>)[^<]*(<\/span>)/i, `$1R$ ${escapeHtmlBasic(origStr)}$2`);
    }

    if (ov.vendidos !== undefined && ov.vendidos !== null && String(ov.vendidos).trim() !== '') {
      const vDigits = String(ov.vendidos).replace(/[^\d]/g, '');
      if (vDigits) {
        updated = updated.replace(/data-vendas="[^"]*"/i, `data-vendas="${vDigits}"`);
        updated = updated.replace(/(\d[\d.,]*[Kk]?\s*vendid[oa]s?)/i, `${vDigits} vendidos`);
      }
    }

    if (ov.categoria && String(ov.categoria).trim()) {
      updated = updated.replace(/data-cat="[^"]*"/i, `data-cat="${escapeHtmlBasic(String(ov.categoria).trim())}"`);
    }

    if (ov.cupom_badge && String(ov.cupom_badge).trim()) {
      const badgeTxt = escapeHtmlBasic(String(ov.cupom_badge).trim());
      updated = updated.replace(/(<span\b[^>]*class="[^"]*tt-list-coupon-pill[^"]*"[^>]*>(?:[\s\S]*?<\/svg>)?)([^<]*)(<\/span>)/i, `$1${badgeTxt}$3`);
    }

    if (ov.destaque === true) {
      pinnedCards.push(updated);
      return '';
    }

    return updated;
  });

  // 2. Move os cards marcados como Destaque (⭐ Fixar no Topo) para o início de #recommended-grid
  if (pinnedCards.length > 0) {
    out = out.replace(/(id="recommended-grid"[^>]*>)/i, `$1\n${pinnedCards.join('\n')}\n`);
  }

  // 3. Injeta overrides para o JS do catálogo client-side (busca, carrinho rápido, comprar agora)
  const safeOvJson = JSON.stringify(overrides).replace(/</g, '\\u003c');
  const syncScript = `<script>(function(){var ov=${safeOvJson};window.__STONE_CLOUD_OVERRIDES__=ov;if(typeof CATALOGO_PRODUTOS!=='undefined'&&Array.isArray(CATALOGO_PRODUTOS)){for(var i=CATALOGO_PRODUTOS.length-1;i>=0;i--){var p=CATALOGO_PRODUTOS[i];if(!p)continue;var o=ov[String(p.id)];if(!o)continue;if(o.deleted===true||o.ativo===false){CATALOGO_PRODUTOS.splice(i,1);continue;}if(o.nome)p.nome=o.nome;if(typeof o.preco==='number'&&o.preco>0)p.preco=o.preco;if(o.precoOrig)p.precoOrig=String(o.precoOrig).replace(/^R\\$\\s*/i,'');if(o.vendidos)p.vendidos=Number(String(o.vendidos).replace(/[^\\d]/g,''))||p.vendidos;}}})();</script>`;
  if (out.includes('</body>')) {
    out = out.replace('</body>', `${syncScript}\n</body>`);
  }

  return out;
}

let _cachedIndexHtml = null;
let _cachedSubirAdsHtml = null;
let _versionsBundle = null;

function getStoneFallback() {
  try { return require('./_lib/stone_content'); } catch (e) { return '<h1>Stone Shop</h1>'; }
}

function getFakeFallback() {
  try { return require('./_lib/fake_content'); } catch (e) { return ''; }
}

function getVersionsBundle() {
  if (!_versionsBundle) {
    try { _versionsBundle = require('./_lib/versions_content'); } catch (e) { _versionsBundle = {}; }
  }
  return _versionsBundle;
}

// 1. Bots / Spiders / Crawlers (incluindo Bytespider, TikTokBot, Googlebot, Meta, etc.)
// NENHUM bot/spider passa para a loja real — TODOS recebem a loja white (Norte Achados)!
// Obs.: WebView real de celular humano (Android/iPhone com TikTok/BytedanceWebview) continua passando
// e enfrenta o Puzzle Captcha humano no frontend.
const CRAWLER_BOTS = [
  'bytespider',
  'tiktokbot',
  'facebookexternalhit',
  'facebot',
  'googlebot',
  'adsbot-google',
  'google-adwords',
  'mediapartners-google',
  'twitterbot',
  'pinterest',
  'bingbot',
  'yandexbot',
  'duckduckbot',
  'baiduspider',
  'semrushbot',
  'ahrefsbot',
  'mj12bot',
  'petalbot',
  'applebot',
  'whatsapp',
  'telegrambot',
  'slackbot',
  'discordbot',
  'crawler',
  'spider'
];

// 2. Blacklist: Ladrões, clonadores e rippers tipo SaveWeb2Zip
const SCRAPER_BOTS = [
  'saveweb2zip',
  'saveweb',
  'httrack',
  'wget',
  'curl',
  'python',
  'scrapy',
  'headlesschrome',
  'headless',
  'phantomjs',
  'puppeteer',
  'playwright',
  'selenium',
  'axios',
  'node-fetch',
  'go-http-client',
  'postman',
  'cyotek',
  'webcopy',
  'teleport',
  'offline explorer',
  'website extractor',
  'page2zip',
  'adheart',
  'bigspy',
  'dropispy'
];

function isAdReviewer(req) {
  return false;
}

function isScraper(req) {
  const ua = (req.headers['user-agent'] || '').toLowerCase();
  if (!ua || ua.length < 12) return true;
  for (const bot of CRAWLER_BOTS) {
    if (ua.includes(bot)) return true;
  }
  for (const bot of SCRAPER_BOTS) {
    if (ua.includes(bot)) return true;
  }
  if (req.headers['x-saveweb2zip'] || req.headers['x-scraper']) return true;
  return false;
}

function detectScraperReason(req) {
  const ua = (req.headers['user-agent'] || '').toLowerCase();
  if (!ua || ua.length < 12) return 'UA Vazio / Suspeito';
  if (ua.includes('bytespider') || ua.includes('tiktokbot')) return 'TikTok Bot / Bytespider (Bloqueado -> White)';
  for (const bot of CRAWLER_BOTS) {
    if (ua.includes(bot)) return `Bot/Spider (${bot} -> White)`;
  }
  if (req.headers['x-saveweb2zip'] || ua.includes('saveweb')) return 'SaveWeb2Zip / Ripper';
  if (ua.includes('httrack') || ua.includes('webcopy') || ua.includes('teleport') || ua.includes('offline explorer')) return 'Clonador (HTTrack/Copy)';
  if (ua.includes('headless') || ua.includes('puppeteer') || ua.includes('playwright') || ua.includes('selenium') || ua.includes('phantom')) return 'Browser Headless / Automação';
  if (ua.includes('adheart') || ua.includes('bigspy') || ua.includes('dropispy')) return 'Espião de Anúncios (Spy Tool)';
  for (const bot of SCRAPER_BOTS) {
    if (ua.includes(bot)) return `Bot / CLI (${bot})`;
  }
  if (req.headers['x-scraper']) return 'Header Scraper Detectado';
  return null;
}

module.exports = async function handler(req, res) {
  try {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0, s-maxage=0');
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const uaStr = req.headers['user-agent'] || '';
    const slugRaw = (req.query && req.query.slug) ? String(req.query.slug) : '';
    const slugClean = slugRaw.replace(/[^a-zA-Z0-9_-]/g, '').replace(/\.html$/i, '');
    const pidMatch = slugRaw.match(/produto-(\d+)/i);
    const hitPid = pidMatch ? Number(pidMatch[1]) : null;
    const scraperReason = detectScraperReason(req);

    // Rotas administrativas/internas sempre acessíveis no PC
    const isInternalRoute = slugClean === 'admin' || slugClean === 'subir-ads' || slugClean === 'loja';

    // Modo dono SOMENTE via query explícita na URL (?preview=1, ?owner=1, ?c=1, ?admin_preview=1)
    // PROIBIDO cookie persistente: PC sem query na URL SEMPRE cai na loja white!
    const hasOwnerQuery = Boolean(
      req.query && (
        req.query.preview === '1' || req.query.preview === 'true' ||
        req.query.owner === '1' || req.query.owner === 'true' ||
        req.query.c === '1' || req.query.admin_preview === '1'
      )
    );
    const isOwnerPreview = hasOwnerQuery;
    if (!hasOwnerQuery) {
      res.setHeader('Set-Cookie', 'owner_preview=; Path=/; Max-Age=0; SameSite=Lax');
    }

    const isMobileUa = /android|iphone|ipad|ipod|mobile|blackberry|iemobile|opera mini|webos|windows phone/i.test(uaStr);

    // Helper para entregar a loja White (Le Concept) instantaneamente sem piscar
    function sendFakeStore() {
      let fakeHtml = '';
      try {
        const fakePath = path.join(__dirname, '..', 'fake.html');
        if (fs.existsSync(fakePath)) fakeHtml = fs.readFileSync(fakePath, 'utf8');
      } catch (e) {}
      if (!fakeHtml) fakeHtml = getFakeFallback();
      return res.status(200).send(fakeHtml);
    }

    // 0. Chave Global do Painel Admin (Cloud State): Modo SÓ WHITE (Le Concept para 100% dos visitantes, inclusive celular)
    if (!isInternalRoute && !isOwnerPreview) {
      let cloakerMode = 'white_black';
      try {
        const cloud = await loadCloudState(false);
        if (cloud && cloud.config && cloud.config.cloaker_mode) {
          cloakerMode = String(cloud.config.cloaker_mode);
        }
      } catch (_) {}
      if (cloakerMode === 'white_only') {
        recordTrafficHit({ allowed: false, blockedReason: 'Modo SÓ WHITE Ativo (Le Concept)', isAdBot: false, ua: uaStr, productId: hitPid, pathUrl: req.url || '/' });
        return sendFakeStore();
      }
    }

    // 1. Bots / Spiders / Scrapers / Clonadores -> SEMPRE recebem a loja White (Le Concept)
    if (scraperReason && !isInternalRoute && !isOwnerPreview) {
      recordTrafficHit({ allowed: false, blockedReason: scraperReason, isAdBot: false, ua: uaStr, productId: hitPid, pathUrl: req.url || '/' });
      return sendFakeStore();
    }

    // 2. Desktop real (PC) sem modo dono explícito na URL -> recebe a loja White (Le Concept) direto (HTTP 200)
    // Somente celular real (Mobile) entra no modo WHITE + BLACK e enfrenta o Puzzle Captcha humano!
    if (!isInternalRoute && !isMobileUa && !isOwnerPreview) {
      recordTrafficHit({ allowed: false, blockedReason: 'Desktop (PC -> Le Concept White)', isAdBot: false, ua: uaStr, productId: hitPid, pathUrl: req.url || '/' });
      return sendFakeStore();
    }

    recordTrafficHit({ allowed: true, isAdBot: isAdReviewer(req), ua: uaStr, productId: hitPid, pathUrl: req.url || '/' });

    // Se for requisição de página de produto (/pages/:slug) ou atalho admin (/videos-ads, /ads, /painel)
    if (req.query && req.query.slug) {
      let slug = String(req.query.slug).replace(/[^a-zA-Z0-9_-]/g, '');
      if (slug.endsWith('.html')) slug = slug.replace('.html', '');

      if (slug === 'loja') {
        let lojaHtml = '';
        try {
          const fakePath = path.join(__dirname, '..', 'fake.html');
          if (fs.existsSync(fakePath)) lojaHtml = fs.readFileSync(fakePath, 'utf8');
        } catch (e) {}
        if (!lojaHtml) lojaHtml = getFakeFallback();
        return res.status(200).send(lojaHtml);
      }

      if (slug === 'admin') {
        const adminPath = path.join(__dirname, '..', 'admin.html');
        if (fs.existsSync(adminPath)) {
          return res.status(200).send(fs.readFileSync(adminPath, 'utf8'));
        }
      }

      if (slug === 'subir-ads') {
        if (process.env.NODE_ENV === 'production' && _cachedSubirAdsHtml) {
          return res.status(200).send(_cachedSubirAdsHtml);
        }
        const subirAdsPath = path.join(__dirname, '..', 'subir-ads.html');
        if (fs.existsSync(subirAdsPath)) {
          const adsHtml = fs.readFileSync(subirAdsPath, 'utf8');
          if (process.env.NODE_ENV === 'production') _cachedSubirAdsHtml = adsHtml;
          return res.status(200).send(adsHtml);
        }
      }

      // Modelo Único Permanente para produto-<id> (sincronizado com estado em nuvem do /admin)
      const prodMatch = slug.match(/^produto-(\d+)$/i);
      if (prodMatch) {
        try { await loadCloudState(false); } catch (_) {}
        const { renderProdutoHtml } = require('./_lib/render-produto');
        const adminPreview = Boolean(req.query && (req.query.admin_preview === '1' || req.query.admin_preview === 'true'));
        const rendered = renderProdutoHtml(prodMatch[1], { adminPreview });
        if (rendered.status === 302 && rendered.redirect) {
          const target = rendered.redirect.startsWith('/') ? rendered.redirect : `/pages/${rendered.redirect}`;
          res.setHeader('Location', target);
          return res.status(302).end();
        }
        return res.status(rendered.status || 200).send(rendered.html);
      }

      const pathsToTry = [
        path.join(__dirname, '..', 'pages', `${slug}.html`),
        path.join(__dirname, '..', '_pages', `${slug}.html`)
      ];

      for (const p of pathsToTry) {
        if (fs.existsSync(p)) {
          const pageHtml = fs.readFileSync(p, 'utf8');
          return res.status(200).send(pageHtml);
        }
      }
    }

    // 3. Suporte a Time Machine / Preview de Versões Históricas (?v=v1, ?preview=v2, etc.)
    const previewVer = (req.query && (req.query.preview_version || req.query.v || req.query.preview)) || null;
    if (previewVer) {
      const cleanVer = String(previewVer).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
      
      // Tenta puxar do bundle em memória apenas sob demanda (evita parsear 2MB no cold start)
      const vb = getVersionsBundle();
      if (vb && vb[cleanVer]) {
        return res.status(200).send(vb[cleanVer]);
      }

      // Tenta puxar do filesystem
      const verPath = path.join(__dirname, '..', 'versions', `${cleanVer}.html`);
      try {
        if (fs.existsSync(verPath)) {
          return res.status(200).send(fs.readFileSync(verPath, 'utf8'));
        }
      } catch (e) {}
    }

    // Página principal da Loja Real (index.html com overrides permanentes da nuvem aplicados em tempo real)
    try { await loadCloudState(false); } catch (_) {}
    let html = '';
    if (process.env.NODE_ENV === 'production' && _cachedIndexHtml) {
      html = _cachedIndexHtml;
    } else {
      try {
        const realPath = fs.existsSync(path.join(__dirname, '..', 'templates', 'index.html'))
          ? path.join(__dirname, '..', 'templates', 'index.html')
          : path.join(__dirname, '..', 'index.html');
        if (fs.existsSync(realPath)) {
          html = fs.readFileSync(realPath, 'utf8');
          if (process.env.NODE_ENV === 'production') _cachedIndexHtml = html;
        }
      } catch (e) {}
      if (!html) html = getStoneFallback();
    }

    const overrides = getAllProductOverrides();
    if (overrides && Object.keys(overrides).length > 0) {
      html = applyStorefrontOverrides(html, overrides);
    }

    return res.status(200).send(html);
  } catch (err) {
    return res.status(200).send(getStoneFallback());
  }
};
