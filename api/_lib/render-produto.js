const fs = require('fs');
const path = require('path');
const produtosRegistry = require('../../data/produtos/index');
const { getOfficialProduct, getAllProductOverrides } = require('./store-state');
const { getPublicPixelsSync, getPixelsVersion } = require('./pixels-store');

const ASSET_VERSION = '20261205_tt_1212_v87';
const TEMPLATE_PATH = path.join(__dirname, '..', '..', 'templates', 'produto-modelo.html');

let cachedTemplate = null;
const renderedHtmlCache = new Map();

function lazyfyHtmlImages(htmlStr) {
  if (!htmlStr) return '';
  return String(htmlStr).replace(/<img\b([^>]*)>/gi, (match, attrs) => {
    let out = attrs;
    if (!/\bloading\s*=/i.test(out)) out += ' loading="lazy"';
    if (!/\bdecoding\s*=/i.test(out)) out += ' decoding="async"';
    return `<img${out}>`;
  });
}

function getTemplate() {
  if (process.env.NODE_ENV === 'production' && cachedTemplate) {
    return cachedTemplate;
  }
  const tpl = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  cachedTemplate = tpl;
  return tpl;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderStarsSvg(count) {
  const n = Math.max(1, Math.min(5, Number(count) || 5));
  const starFull = '<svg class="star-icon" fill="#ffb800" height="11" viewbox="0 0 24 24" width="11"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>';
  const starEmpty = '<svg class="star-icon" fill="#e0e0e0" height="11" viewbox="0 0 24 24" width="11"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>';
  return starFull.repeat(n) + starEmpty.repeat(5 - n);
}

function renderSliderImgs(imgs, fallbackAlt) {
  if (!Array.isArray(imgs) || imgs.length === 0) return '';
  return imgs.map((img, i) => {
    const src = escapeHtml(img.src || '');
    const alt = escapeHtml(img.alt || `${fallbackAlt} - ${i + 1}`);
    if (i === 0) {
      return `<img alt="${alt}" class="slider-img" decoding="sync" fetchpriority="high" loading="eager" onerror="this.style.display='none'" src="${src}"/>`;
    }
    return `<img alt="${alt}" class="slider-img" decoding="async" fetchpriority="low" loading="lazy" onerror="this.style.display='none'" src="${src}"/>`;
  }).join('\n        ');
}

function normalizeInstallmentText(text, priceInt, priceCents) {
  const numPrice = parseFloat(`${String(priceInt || '0').replace(/\D/g, '')}.${String(priceCents || '00').replace(/\D/g, '').padEnd(2, '0').slice(0, 2)}`);
  if (numPrice > 0) {
    const val3x = (Math.floor((numPrice / 3) * 100) / 100).toFixed(2).replace('.', ',');
    return `3x R$ ${val3x}`;
  }
  if (!text) return '';
  return String(text)
    .replace(/\s*sem\s+juros\s*$/i, '')
    .replace(/(\d+x)\s+de\s+R\$\s*/i, '$1 R$ ')
    .replace(/R\$\s*(\d)/, 'R$ $1')
    .trim();
}

function renderInstallment(text, highlight, priceInt, priceCents) {
  const cleanText = normalizeInstallmentText(text, priceInt, priceCents);
  if (!cleanText) return '';
  const cleanHighlight = String(highlight || 'sem juros').trim() || 'sem juros';
  return `<div class="installment-row" onclick="handleAddToCart()">
        <svg aria-hidden="true" class="inst-card-icon" fill="none" height="16" viewbox="0 0 22 20" width="17" xmlns="http://www.w3.org/2000/svg">
          <path d="M11 15.2H3.4C2.46 15.2 1.7 14.44 1.7 13.5V4.7C1.7 3.76 2.46 3 3.4 3H17.6C18.54 3 19.3 3.76 19.3 4.7V9.4" stroke="#161823" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75"></path>
          <line stroke="#161823" stroke-width="1.75" x1="1.7" x2="19.3" y1="6.8" y2="6.8"></line>
          <circle cx="16.4" cy="14.6" fill="#161823" r="4.1"></circle>
          <path d="M16.3 12.5V14.7L17.85 15.6" stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.45"></path>
        </svg>
        <span class="inst-val">${escapeHtml(cleanText)}</span>
        <span class="inst-highlight">${escapeHtml(cleanHighlight)}</span>
        <svg aria-hidden="true" class="inst-chevron" fill="none" height="12" stroke="#8a8b91" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewbox="0 0 24 24" width="12"><polyline points="9 18 15 12 9 6"></polyline></svg>
      </div>`;
}

function parsePlainSoldInt(raw) {
  const s = String(raw || '').trim();
  const kMatch = s.match(/(\d+(?:[.,]\d+)?)\s*k\b/i);
  if (kMatch) {
    return String(Math.round(parseFloat(kMatch[1].replace(',', '.')) * 1000));
  }
  const digits = s.replace(/[^\d]/g, '');
  return digits || '1240';
}

function renderSoldCountHtml(soldCount) {
  const numStr = parsePlainSoldInt(soldCount);
  return `<span class="sold-num">${escapeHtml(numStr)}</span> <span class="sold-label">vendidos on-line</span><svg aria-hidden="true" class="sold-info-icon" fill="none" height="13" stroke="#8a8b91" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" viewbox="0 0 24 24" width="13"><circle cx="12" cy="12" r="9.5"></circle><line x1="12" x2="12" y1="11" y2="16.2"></line><circle cx="12" cy="7.6" fill="#8a8b91" r="1" stroke="none"></circle></svg>`;
}

function renderCoupons() {
  const text = 'Desconto de 70%, máximo de R$ 0,60';
  return `<div class="discount-ticket" onclick="handleAddToCart()">
        <div class="discount-ticket-badges">
          <span class="product-badge-discount">
            <svg aria-hidden="true" fill="none" height="10.4" style="flex-shrink: 0; display: block;" viewbox="0 0 667 534" width="13" xmlns="http://www.w3.org/2000/svg">
              <path d="M666.666 166.667C640.145 166.667 614.71 177.203 595.956 195.956C577.202 214.71 566.666 240.145 566.666 266.667C566.666 293.189 577.202 318.624 595.956 337.378C614.71 356.131 640.145 366.667 666.666 366.667L666.666 466.667C666.666 484.348 659.642 501.305 647.14 513.808C634.637 526.31 617.681 533.334 600 533.334L466.666 533.334L466.666 470.601C466.666 461.76 463.154 453.281 456.903 447.03C450.652 440.779 442.174 437.267 433.333 437.267C424.492 437.267 416.014 440.779 409.763 447.03C403.512 453.281 400 461.76 400 470.601L400 533.334L66.666 533.334C48.9852 533.334 32.0287 526.31 19.5264 513.808C7.02395 501.305 1.13666e-05 484.348 1.01189e-05 466.667L1.44901e-05 366.666C55.4279 366.576 100.333 266.167 100.333 266.167C100.333 210.718 55.4279 165.758 2.3276e-05 165.668L2.76035e-05 66.667C3.0397e-05 48.9859 7.02397 32.0288 19.5264 19.5264C32.0287 7.02422 48.9852 8.86041e-05 66.666 4.76048e-07L400 1.50465e-05L400 62.7334C400 71.5739 403.512 80.0525 409.763 86.3037C416.014 92.5549 424.492 96.0674 433.333 96.0674C442.174 96.0674 450.652 92.5549 456.903 86.3037C463.154 80.0525 466.666 71.5739 466.666 62.7334L466.666 1.79606e-05L600 2.37888e-05C617.681 0.000113468 634.637 7.02425 647.14 19.5264C659.642 32.0288 666.666 48.9859 666.666 66.667L666.666 166.667ZM466.666 156.867C466.666 148.027 463.154 139.548 456.903 133.297C450.652 127.046 442.174 123.533 433.333 123.533C424.492 123.533 416.014 127.046 409.763 133.297C403.512 139.548 400 148.027 400 156.867L400 219.601C400 228.441 403.512 236.92 409.763 243.171C416.014 249.422 424.493 252.934 433.333 252.934C442.174 252.934 450.652 249.422 456.903 243.171C463.154 236.92 466.666 228.441 466.666 219.601L466.666 156.867ZM466.666 313.733C466.666 304.893 463.154 296.414 456.903 290.163C450.652 283.912 442.174 280.4 433.333 280.4C424.493 280.4 416.014 283.912 409.763 290.163C403.512 296.414 400 304.893 400 313.733L400 376.467C400 385.307 403.512 393.786 409.763 400.037C416.014 406.288 424.492 409.801 433.333 409.801C442.174 409.801 450.652 406.288 456.903 400.037C463.154 393.786 466.666 385.307 466.666 376.467L466.666 313.733Z" fill="#E50147"></path>
            </svg>
            <span>${escapeHtml(text)}</span>
          </span>
        </div>
        <svg aria-hidden="true" fill="none" height="13.5" stroke="#8d8e94" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" style="flex-shrink: 0; margin-left: auto;" viewbox="0 0 24 24" width="13.5"><polyline points="9 18 15 12 9 6"></polyline></svg>
      </div>`;
}

function renderReviews(reviews) {
  if (!Array.isArray(reviews) || reviews.length === 0) return '';
  return reviews.map((rev) => {
    const name = escapeHtml(rev.name || '');
    const avatar = escapeHtml(rev.avatar || '../img/reviews-avatars/default-avatar.svg');
    const stars = Number(rev.stars) || 5;
    const dateAttr = escapeHtml(rev.date || '');
    const varAttr = escapeHtml(rev.variation || '');
    const dateLine = escapeHtml(rev.date_line || [rev.date, rev.variation].filter(Boolean).join(' · '));
    const comment = escapeHtml(rev.comment || '');
    let photosHtml = '';
    if (Array.isArray(rev.photos) && rev.photos.length > 0) {
      const imgs = rev.photos.map((src) =>
        `<img alt="Foto da avaliação" decoding="async" loading="lazy" src="${escapeHtml(src)}" style="width: 72px; height: 72px; object-fit: cover; border-radius: 6px; cursor: pointer; border: 1px solid #f0f0f0;"/>`
      ).join('\n          ');
      photosHtml = `\n        <div class="review-photos" style="display: flex; gap: 8px; margin-top: 8px; margin-bottom: 4px; flex-wrap: wrap;">\n          ${imgs}\n        </div>`;
    }
    return `<div class="review-card" data-author-avatar="${avatar}" data-author-comment="${comment}" data-author-date="${dateAttr}" data-author-name="${name}" data-author-stars="${stars}" data-author-variation="${varAttr}">
        <div class="review-header">
          <div class="review-user">
            <div class="review-avatar">
              <img alt="${name}" decoding="async" loading="lazy" src="${avatar}"/>
            </div>
            <div class="review-user-info">
              <div class="review-user-name">${name}</div>
              <div class="review-user-stars">${renderStarsSvg(stars)}</div>
              <div class="review-date">${dateLine}</div>
            </div>
          </div>
        </div>
        <p class="review-comment">${comment}</p>${photosHtml}
      </div>`;
  }).join('\n      ');
}

function renderDetails(details) {
  if (!Array.isArray(details) || details.length === 0) return '';
  const hasHidden = details.some((d) => d.hidden);
  const rows = details.map((d) => {
    const cls = d.hidden ? 'detail-row toggleable-row is-hidden' : 'detail-row';
    const st = d.hidden ? ' style="display: none !important;"' : '';
    return `<div class="${cls}"${st}>
            <span class="detail-label">${escapeHtml(d.label)}</span>
            <span class="detail-value">${escapeHtml(d.value)}</span>
          </div>`;
  }).join('\n          ');
  const toggleBtn = hasHidden
    ? `<button class="btn-detalhes-link" id="btn-toggle-detalhes" onclick="toggleProductDetails(this)" type="button"><span>Ver mais</span></button>`
    : '';
  return `<div class="product-details-block">
          <h3 class="about-subtitle">Detalhes</h3>
          <div class="details-attributes-grid">
          ${rows}
          </div>
          ${toggleBtn}
        </div>`;
}

function renderVideo(video) {
  if (!video || !video.src) return '';
  const src = escapeHtml(video.src);
  const posterAttr = video.poster ? ` poster="${escapeHtml(video.poster)}"` : '';
  const dur = escapeHtml(video.duration || '0:15');
  return `<div class="product-video-block">
          <h3 class="about-subtitle">Vídeo</h3>
          <div class="tiktok-video-card" id="tt-product-video-wrapper" onclick="toggleTTVideo(event)">
            <video id="tt-product-video"${posterAttr} playsinline="" webkit-playsinline="" preload="none" data-src="${src}"></video>
            <div class="tt-video-center-play" id="tt-center-play">
              <svg fill="#ffffff" height="54" viewbox="0 0 24 24" width="54" aria-hidden="true">
                <path d="M7.5 4.8C7.5 3.9 8.48 3.35 9.25 3.82L19.95 10.32C20.68 10.76 20.68 11.84 19.95 12.28L9.25 18.78C8.48 19.25 7.5 18.7 7.5 17.8V4.8Z"></path>
              </svg>
            </div>
            <div class="tt-video-bar" onclick="event.stopPropagation()">
              <button aria-label="Play/Pause" class="tt-video-btn-play" id="tt-btn-play" onclick="event.stopPropagation(); toggleTTVideo();" type="button">
                <svg fill="#ffffff" height="18" id="tt-icon-play" viewbox="0 0 24 24" width="18"><path d="M7 4.6C7 3.8 7.87 3.32 8.55 3.74L19.2 10.34C19.84 10.74 19.84 11.66 19.2 12.06L8.55 18.66C7.87 19.08 7 18.6 7 17.8V4.6Z"></path></svg>
                <svg fill="#ffffff" height="18" id="tt-icon-pause" style="display:none;" viewbox="0 0 24 24" width="18"><rect height="15" rx="1.2" width="4" x="6" y="4.5"></rect><rect height="15" rx="1.2" width="4" x="14" y="4.5"></rect></svg>
              </button>
              <span class="tt-video-time" id="tt-cur-time">00:00</span>
              <div class="tt-video-progress-bg" id="tt-progress-bg" onclick="seekTTVideo(event)">
                <div class="tt-video-progress-track">
                  <div class="tt-video-progress-fill" id="tt-progress-fill"></div>
                  <div class="tt-video-progress-thumb" id="tt-progress-thumb"></div>
                </div>
              </div>
              <span class="tt-video-time" id="tt-dur-time">${dur}</span>
              <button aria-label="Tela cheia" class="tt-video-btn-fs" id="tt-btn-fs" onclick="event.stopPropagation(); toggleTTFullscreen(event);" type="button">
                <svg fill="none" height="18" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" viewbox="0 0 24 24" width="18">
                  <path d="M4 9V5a1 1 0 0 1 1-1h4"></path>
                  <path d="M20 9V5a1 1 0 0 0-1-1h-4"></path>
                  <path d="M4 15v4a1 1 0 0 0 1 1h4"></path>
                  <path d="M20 15v4a1 1 0 0 1-1 1h-4"></path>
                </svg>
              </button>
            </div>
          </div>
        </div>`;
}

function renderRelated(related, currentId) {
  const safeList = Array.isArray(related) ? [...related] : [];
  const seenHrefs = new Set(safeList.map(r => String(r.href || '').replace(/^\/?pages\//, '/').replace(/\.html$/, '')));
  const curNorm = String(currentId || '');
  if (safeList.length < 12) {
    const allIds = Object.keys(produtosRegistry)
      .filter(k => /^\d+$/.test(k) && k !== curNorm)
      .sort((a, b) => Number(b) - Number(a));
    for (const pid of allIds) {
      if (safeList.length >= 12) break;
      const href = `/produto-${pid}`;
      if (seenHrefs.has(href)) continue;
      try {
        const p = produtosRegistry[pid]();
        if (!p || !p.produto_atual) continue;
        seenHrefs.add(href);
        const precoNum = Number(p.produto_atual.preco || 29.9);
        const priceStr = 'R$ ' + precoNum.toFixed(2).replace('.', ',');
        const soldNum = parseInt(String(p.sold_count || '4200').replace(/\D/g, ''), 10) || 4200;
        const soldStr = soldNum >= 1000 ? `${(soldNum / 1000).toFixed(1).replace('.0', '')} mil vendidos` : `${soldNum} vendidos`;
        safeList.push({
          href,
          img: p.produto_atual.img || (p.slider_imgs && p.slider_imgs[0] && p.slider_imgs[0].src) || '',
          alt: p.product_title || p.title || '',
          name: p.product_title || p.title || '',
          price: priceStr,
          price_original: p.price_original || '',
          discount: p.discount_badge || '-75%',
          sold: soldStr,
        });
      } catch (_) {}
    }
  }
  const renderOne = (r, idx) => {
    const rawPrice = String(r.price || 'R$ 39,90').replace(/^R\$\s*/i, '').trim();
    const parts = rawPrice.split(',');
    const pInt = parts[0] || '39';
    const pCent = parts[1] || '90';
    const rawOrig = String(r.price_original || '').trim();
    const origFormatted = rawOrig ? (rawOrig.startsWith('R$') ? rawOrig : `R$ ${rawOrig}`) : '';
    const rawDisc = String(r.discount || '60% OFF').replace(/^-/, '').trim();
    const discLabel = /OFF/i.test(rawDisc) ? rawDisc : `${rawDisc} OFF`;
    const firstWord = String(r.name || '').trim().split(/\s+/)[0] || '';
    const showBf = (idx === 0 || idx === 1 || idx % 3 === 0) && firstWord.length <= 14;
    const ratio = idx === 3 ? '3 / 4' : '1 / 1';
    const bfBadge = showBf
      ? `<img alt="12.12" class="badge-1111" decoding="async" loading="lazy" src="/img/badge-12-12.png?v=20261212"/>`
      : '';
    return `<a class="related-card" href="${escapeHtml(r.href)}">
            <div class="related-img-wrapper" style="aspect-ratio:${ratio};">
              <img alt="${escapeHtml(r.alt || r.name)}" class="related-img" decoding="async" loading="lazy" onerror="this.style.display='none'" src="${escapeHtml(r.img)}"/>
            </div>
            <div class="related-card-info">
              <h4 class="related-card-title">${bfBadge}${escapeHtml(r.name)}</h4>
              <div class="related-card-price-row">
                <span class="related-card-price-active"><span class="rcp-currency">R$</span><span class="rcp-int">${escapeHtml(pInt)}</span><span class="rcp-cents">,${escapeHtml(pCent)}</span></span>
                ${origFormatted ? `<span class="related-card-price-orig">${escapeHtml(origFormatted)}</span>` : ''}
              </div>
              <div class="related-card-badges-row">
                <span class="related-pill-off"><svg width="10" height="8" viewBox="0 0 667 534" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M666.666 166.667C640.145 166.667 614.71 177.203 595.956 195.956C577.202 214.71 566.666 240.145 566.666 266.667C566.666 293.189 577.202 318.624 595.956 337.378C614.71 356.131 640.145 366.667 666.666 366.667L666.666 466.667C666.666 484.348 659.642 501.305 647.14 513.808C634.637 526.31 617.681 533.334 600 533.334L466.666 533.334L466.666 470.601C466.666 461.76 463.154 453.281 456.903 447.03C450.652 440.779 442.174 437.267 433.333 437.267C424.492 437.267 416.014 440.779 409.763 447.03C403.512 453.281 400 461.76 400 470.601L400 533.334L66.666 533.334C48.9852 533.334 32.0287 526.31 19.5264 513.808C7.02395 501.305 1.13666e-05 484.348 1.01189e-05 466.667L1.44901e-05 366.666C55.4279 366.576 100.333 266.167 100.333 266.167C100.333 210.718 55.4279 165.758 2.3276e-05 165.668L2.76035e-05 66.667C3.0397e-05 48.9859 7.02397 32.0288 19.5264 19.5264C32.0287 7.02422 48.9852 8.86041e-05 66.666 4.76048e-07L400 1.50465e-05L400 62.7334C400 71.5739 403.512 80.0525 409.763 86.3037C416.014 92.5549 424.492 96.0674 433.333 96.0674C442.174 96.0674 450.652 92.5549 456.903 86.3037C463.154 80.0525 466.666 71.5739 466.666 62.7334L466.666 1.79606e-05L600 2.37888e-05C617.681 0.000113468 634.637 7.02425 647.14 19.5264C659.642 32.0288 666.666 48.9859 666.666 66.667L666.666 166.667ZM466.666 156.867C466.666 148.027 463.154 139.548 456.903 133.297C450.652 127.046 442.174 123.533 433.333 123.533C424.492 123.533 416.014 127.046 409.763 133.297C403.512 139.548 400 148.027 400 156.867L400 219.601C400 228.441 403.512 236.92 409.763 243.171C416.014 249.422 424.493 252.934 433.333 252.934C442.174 252.934 450.652 249.422 456.903 243.171C463.154 236.92 466.666 228.441 466.666 219.601L466.666 156.867ZM466.666 313.733C466.666 304.893 463.154 296.414 456.903 290.163C450.652 283.912 442.174 280.4 433.333 280.4C424.493 280.4 416.014 283.912 409.763 290.163C403.512 296.414 400 304.893 400 313.733L400 376.467C400 385.307 403.512 393.786 409.763 400.037C416.014 406.288 424.492 409.801 433.333 409.801C442.174 409.801 450.652 406.288 456.903 400.037C463.154 393.786 466.666 385.307 466.666 376.467L466.666 313.733Z" fill="currentColor"></path></svg>${escapeHtml(discLabel)}</span>
                <span class="related-pill-frete">Frete grátis</span>
              </div>
              <div class="related-card-meta-row">
                <span class="related-meta-rating"><svg viewBox="0 0 24 24" width="11.5" height="11.5" fill="#ffc118" aria-hidden="true"><path d="M12 1.75c.41 0 .78.25.93.63l2.68 6.45 6.96.61c.41.04.76.32.89.71.13.39.01.82-.3 1.09l-5.27 4.65 1.56 6.84c.09.4-.07.82-.4 1.06-.34.24-.78.26-1.14.06L12 20.23l-5.91 3.62c-.36.2-.8.18-1.14-.06-.33-.24-.49-.66-.4-1.06l1.56-6.84-5.27-4.65c-.31-.27-.43-.7-.3-1.09.13-.39.48-.67.89-.71l6.96-.61 2.68-6.45c.15-.38.52-.63.93-.63z"></path></svg><span>4,8</span></span>
                <span class="related-meta-sep" aria-hidden="true"></span>
                <span class="related-meta-sold">${escapeHtml(r.sold || '')}</span>
              </div>
            </div>
          </a>`;
  };
  const leftCards = safeList.filter((_, i) => i % 2 === 0).map((r, k) => renderOne(r, k * 2)).join('\n          ');
  const rightCards = safeList.filter((_, i) => i % 2 === 1).map((r, k) => renderOne(r, k * 2 + 1)).join('\n          ');
  return `<div class="related-section">
        <h3 class="related-title">Você também pode gostar</h3>
        <div class="related-grid">
          <div class="masonry-column masonry-column-left">
          ${leftCards}
          </div>
          <div class="masonry-column masonry-column-right">
          ${rightCards}
          </div>
        </div>
      </div>`;
}

function renderExtraScripts(extraScripts) {
  if (!Array.isArray(extraScripts) || extraScripts.length === 0) return '';
  return extraScripts
    .map((src) => `<script defer="" src="${escapeHtml(src)}?v=${ASSET_VERSION}"></script>`)
    .join('\n');
}

function renderOpcoesInline(produtoAtual, sliderImgs) {
  const pa = produtoAtual || {};
  const imgsReais = [];
  const temVariacoes = pa.variacoes && Object.keys(pa.variacoes).length > 0;

  if (temVariacoes) {
    Object.values(pa.variacoes).forEach((v) => {
      if (v && Array.isArray(v.opcoes)) {
        v.opcoes.forEach((o) => {
          if (o && typeof o === 'object' && o.imagem && !imgsReais.includes(o.imagem)) {
            imgsReais.push(o.imagem);
          }
        });
      }
    });
  }

  if (imgsReais.length === 0) {
    const srcList = Array.isArray(pa.imagens) && pa.imagens.length > 0
      ? pa.imagens
      : (Array.isArray(sliderImgs) ? sliderImgs.map((s) => s && s.src).filter(Boolean) : []);
    srcList.forEach((im) => {
      if (im && !/\.(mp4|webm|ogg|mov)$/i.test(im) && !imgsReais.includes(im)) {
        imgsReais.push(im);
      }
    });
    if (imgsReais.length === 0 && pa.img && !/\.(mp4|webm|ogg|mov)$/i.test(pa.img)) {
      imgsReais.push(pa.img);
    }
  }

  const formatVarGroupCount = (key, grp) => {
    const len = Array.isArray(grp && grp.opcoes) ? grp.opcoes.length : 0;
    if (!len) return '';
    const ref = `${key || ''} ${(grp && grp.label) || ''}`.toLowerCase();
    if (/cor/.test(ref)) return len === 1 ? '1 cor' : `${len} cores`;
    if (/numera/.test(ref)) return len === 1 ? '1 numeração' : `${len} numerações`;
    if (/tamanh/.test(ref)) return len === 1 ? '1 tamanho' : `${len} tamanhos`;
    if (/voltag/.test(ref)) return len === 1 ? '1 voltagem' : `${len} voltagens`;
    if (/mem[oó]r|armazen/.test(ref)) return len === 1 ? '1 versão' : `${len} versões`;
    return len === 1 ? '1 opção' : `${len} opções`;
  };

  let opcoesCountText = 'Opções disponíveis';
  if (temVariacoes) {
    const entries = Object.entries(pa.variacoes).filter(([, g]) => g && Array.isArray(g.opcoes) && g.opcoes.length > 0);
    if (entries.length > 1) {
      const relevantes = entries.filter(([, g]) => g.opcoes.length > 1);
      const usar = relevantes.length > 0 ? relevantes : [entries[0]];
      if (usar.length === 1) {
        const [k, g] = usar[0];
        const txt = formatVarGroupCount(k, g);
        opcoesCountText = g.opcoes.length === 1 ? `${txt} disponível` : `${txt} disponíveis`;
      } else {
        opcoesCountText = usar.map(([k, g]) => formatVarGroupCount(k, g)).filter(Boolean).join(' · ');
      }
    } else if (entries.length === 1) {
      const len = entries[0][1].opcoes.length;
      opcoesCountText = len === 1 ? '1 opção disponível' : `${len} opções disponíveis`;
    }
  } else if (imgsReais.length > 0) {
    const cnt = imgsReais.length > 1 ? Math.min(imgsReais.length, 3) : 1;
    opcoesCountText = cnt === 1 ? '1 opção disponível' : `${cnt} opções disponíveis`;
  }

  const thumbs = imgsReais.slice(0, 4);
  const thumbsHtml = thumbs.length > 0
    ? `<div style="display:flex; gap:4px; align-items:center;">${thumbs.map((src) =>
        `<div style="width:34px; height:34px; border-radius:4px; border:1px solid #e8e8e8; background:#f0f0f0; overflow:hidden; flex-shrink:0;"><img alt="" decoding="sync" fetchpriority="high" loading="eager" src="${escapeHtml(src)}" style="width:100%; height:100%; object-fit:cover; display:block;"/></div>`
      ).join('')}</div>`
    : '';

  return {
    html: `${thumbsHtml}<span class="info-row-title">${escapeHtml(opcoesCountText)}</span>`,
    preloadImgs: thumbs,
  };
}

function renderCreatorsSsr(creators) {
  if (!Array.isArray(creators) || creators.length === 0) return { html: '', preloadPosters: [] };
  const total = creators.length;
  const countBadge = total >= 12 ? `${total}+` : String(total);
  const preloadPosters = [];

  const cardsHtml = creators.map((c, i) => {
    const vidSrc = escapeHtml(c.video || '');
    const posterSrc = escapeHtml(c.poster || c.avatar || '');
    const avatarSrc = escapeHtml(c.avatar || '../img/creators-avatars/creator-1.jpg');
    const nameTxt = escapeHtml(c.name || c.username || 'Criador');
    const isEager = i < 4;
    if (i < 3 && c.poster) preloadPosters.push(c.poster);
    const posterImgHtml = posterSrc
      ? `<img alt="" class="creator-poster-img" decoding="async" ${isEager ? 'fetchpriority="high" loading="eager"' : 'loading="lazy"'} src="${posterSrc}" style="width:100%; height:100%; object-fit:cover; position:absolute; top:0; left:0; pointer-events:none; z-index:0;"/>`
      : '';
    return `<div class="creator-card" data-video-id="${i}">
            ${posterImgHtml}
            <video class="creator-preview-vid" data-src="${vidSrc}" ${posterSrc ? `poster="${posterSrc}"` : ''} muted="" loop="" playsinline="" webkit-playsinline="" preload="none" style="width:100%; height:100%; object-fit:cover; position:absolute; top:0; left:0; pointer-events:none; z-index:1; opacity:0; transition:opacity 0.18s ease;"></video>
            <div style="position:absolute; top:0; left:0; width:100%; height:100%; background:linear-gradient(180deg, rgba(0,0,0,0.15) 0%, transparent 40%, rgba(0,0,0,0.75) 100%); pointer-events:none; z-index:2;"></div>
            <div style="position:absolute; top:8px; left:8px; width:22px; height:22px; background:rgba(0,0,0,0.45); backdrop-filter:blur(4px); border-radius:50%; display:flex; align-items:center; justify-content:center; z-index:3; pointer-events:none;">
              <svg viewbox="0 0 24 24" style="fill:#fff; width:10px; height:10px; margin-left:1px;"><path d="M8 5v14l11-7z"></path></svg>
            </div>
            <div style="position:absolute; bottom:0; left:0; width:100%; padding:6px; display:flex; align-items:center; gap:5px; z-index:3; box-sizing:border-box; pointer-events:none;">
              <img alt="" decoding="async" loading="${isEager ? 'eager' : 'lazy'}" src="${avatarSrc}" style="width:18px; height:18px; border-radius:50%; object-fit:cover; border:1px solid #fff; flex-shrink:0;" onerror="this.src='../img/creators-avatars/creator-1.jpg'"/>
              <span style="font-size:10px; font-weight:700; color:#fff; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; flex:1; text-shadow:0 1px 2px rgba(0,0,0,0.8);">${nameTxt}</span>
            </div>
          </div>`;
  }).join('\n          ');

  return {
    html: `<h3 class="creators-title">Vídeos de criadores (${escapeHtml(countBadge)})</h3>
        <div class="creators-carousel" id="creators-carousel-list">
          ${cardsHtml}
        </div>`,
    preloadPosters,
  };
}

function getProductData(id) {
  return getOfficialProduct(id);
}

function getStudioLiveBridgeScript() {
  return `<script id="studio-live-bridge">
(function () {
  window.__STUDIO_PREVIEW__ = true;
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  window.addEventListener('message', function (ev) {
    var msg = ev && ev.data;
    if (!msg || msg.type !== 'STUDIO_LIVE_PATCH' || !msg.payload) return;
    var p = msg.payload;
    if (p.product_title !== undefined) {
      var tEl = document.querySelector('.product-title');
      if (tEl) tEl.textContent = p.product_title;
      document.title = p.product_title + ' - Stone Shop';
    }
    if (p.price_int !== undefined || p.price_cents !== undefined) {
      var curEl = document.querySelector('.price-current');
      var pi = p.price_int !== undefined ? p.price_int : (curEl ? curEl.childNodes[0].nodeValue : '0');
      var pcEl = document.querySelector('.price-cents');
      var pc = p.price_cents !== undefined ? p.price_cents : (pcEl ? pcEl.textContent : ',00');
      if (curEl) curEl.innerHTML = esc(pi) + '<span class="price-cents">' + esc(pc) + '</span>';
      var buyLine = document.querySelector('#btn-buy .btn-line2');
      if (buyLine) buyLine.textContent = 'Preço de oferta R$ ' + pi + pc;
    }
    if (p.price_original !== undefined) {
      var poEl = document.querySelector('.price-original');
      if (poEl) poEl.textContent = p.price_original;
    }
    if (p.discount_badge !== undefined) {
      var dbEl = document.querySelector('.discount-badge-white');
      if (dbEl) dbEl.textContent = p.discount_badge;
    }
    if (p.installment_text !== undefined) {
      var ivEl = document.querySelector('.inst-val');
      if (ivEl) ivEl.textContent = p.installment_text;
    }
    if (p.sold_num !== undefined) {
      var snEl = document.querySelector('.sold-num');
      if (snEl) snEl.textContent = String(p.sold_num);
    }
    if (p.rating_score !== undefined) {
      var rsEl = document.querySelector('.rating-score-num');
      if (rsEl) rsEl.textContent = String(p.rating_score).replace(',', '.');
      var rhsEl = document.querySelector('.reviews-header-score');
      if (rhsEl) rhsEl.textContent = String(p.rating_score).replace('.', ',');
    }
    if (p.rating_count !== undefined) {
      var rcEl = document.querySelector('.rating-count-link');
      if (rcEl) rcEl.textContent = p.rating_count;
    }
    if (p.reviews_header !== undefined) {
      var rhEl = document.querySelector('.reviews-header');
      if (rhEl) rhEl.textContent = p.reviews_header;
      var rhtEl = document.querySelector('.reviews-header-title-text');
      if (rhtEl) rhtEl.textContent = p.reviews_header;
    }
    if (p.description_html !== undefined) {
      var dEl = document.getElementById('desc-content-text');
      if (dEl) dEl.innerHTML = p.description_html;
    }
    if (Array.isArray(p.slider_imgs) && p.slider_imgs.length > 0) {
      var tr = document.querySelector('.slider-track');
      if (tr) {
        tr.innerHTML = p.slider_imgs.map(function (im, idx) {
          return '<img alt="' + esc(im.alt || ('Foto ' + (idx + 1))) + '" class="slider-img" src="' + esc(im.src) + '"/>';
        }).join('');
      }
      var cnt = document.querySelector('.slider-counter');
      if (cnt) cnt.textContent = '1/' + p.slider_imgs.length;
      if (typeof window.initSlider === 'function') {
        try { window.initSlider(); } catch (_) {}
      }
    }
    if (typeof p.reviews_cards_html === 'string') {
      var revSec = document.querySelector('.reviews-section');
      if (revSec) {
        Array.from(revSec.querySelectorAll('.review-card')).forEach(function (n) { n.remove(); });
        var oldMore = revSec.querySelector('.btn-ver-mais-avaliacoes');
        if (oldMore) oldMore.remove();
        revSec.insertAdjacentHTML('beforeend', p.reviews_cards_html);
        if (typeof window.formatCompactReviews === 'function') {
          try { window.formatCompactReviews(); } catch (_) {}
        }
      }
    }
    if (p.video && p.video.src) {
      var vEl = document.getElementById('tt-product-video');
      if (vEl) {
        vEl.setAttribute('data-src', p.video.src);
        vEl.src = p.video.src;
        if (p.video.poster) vEl.setAttribute('poster', p.video.poster);
      }
    }
    if (Array.isArray(p.creators)) {
      window.PRODUTO_CRIADORES = p.creators;
      var cSec = document.getElementById('creators-section');
      if (cSec) {
        cSec.innerHTML = '';
        cSec.removeAttribute('data-initialized');
      }
      if (typeof window.initVideosCriadoresModular === 'function') {
        window.initVideosCriadoresModular();
      } else {
        document.dispatchEvent(new Event('DOMContentLoaded'));
      }
    }
    if (p.produto_atual && typeof p.produto_atual === 'object') {
      if (typeof PRODUTO_ATUAL === 'object' && PRODUTO_ATUAL) {
        Object.keys(PRODUTO_ATUAL).forEach(function (k) { delete PRODUTO_ATUAL[k]; });
        Object.assign(PRODUTO_ATUAL, p.produto_atual);
      }
      window.PRODUTO_ATUAL = p.produto_atual;
    }
    if (p.scrollToSection) {
      var target = document.querySelector(p.scrollToSection);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
})();
</script>`;
}

function renderProdutoFromData(data, options = {}) {
  if (!data) return { status: 404, html: '<h1>Produto não encontrado</h1>' };

  if (data.redirect) {
    return { status: 302, redirect: data.redirect };
  }

  // Produto na Lixeira ou Oculto no /admin redireciona para a vitrine (exceto adminPreview)
  if ((data.deleted === true || data.ativo === false) && !options.adminPreview && !options.studioPreview) {
    return { status: 302, redirect: '/' };
  }

  let html = getTemplate();
  const produtoAtualHydrated = Object.assign({}, data.produto_atual || {}, {
    rating: String(data.rating_score || (data.produto_atual && data.produto_atual.rating) || '4.9').replace(',', '.'),
    vendidos: parsePlainSoldInt(data.sold_count || (data.produto_atual && data.produto_atual.sales))
  });
  const safeJson = JSON.stringify(produtoAtualHydrated).replace(/</g, '\\u003c');
  const safeCreatorsJson = JSON.stringify(data.creators || []).replace(/</g, '\\u003c');
  const safeCreatorsCtx = escapeHtml(data.creator_context || 'general');
  const safePublicPixelsJson = JSON.stringify(getPublicPixelsSync()).replace(/</g, '\\u003c');

  const opcoesSsr = renderOpcoesInline(produtoAtualHydrated, data.slider_imgs);
  const creatorsSsr = renderCreatorsSsr(data.creators);

  const preloadLinks = [];
  if (Array.isArray(data.slider_imgs) && data.slider_imgs[0] && data.slider_imgs[0].src) {
    preloadLinks.push(`<link as="image" fetchpriority="high" href="${escapeHtml(data.slider_imgs[0].src)}" rel="preload"/>`);
  }
  const seenPreload = new Set(preloadLinks);
  [...opcoesSsr.preloadImgs, ...creatorsSsr.preloadPosters].forEach((src) => {
    if (!src) return;
    const tag = `<link as="image" href="${escapeHtml(src)}" rel="preload"/>`;
    if (!seenPreload.has(tag)) {
      seenPreload.add(tag);
      preloadLinks.push(tag);
    }
  });
  const firstImgSrc = preloadLinks.join('\n  ');

  const replacements = {
    '{{ASSET_VERSION}}': ASSET_VERSION,
    '{{PUBLIC_PIXELS_JSON}}': safePublicPixelsJson,
    '{{HERO_IMAGE_PRELOAD}}': firstImgSrc,
    '{{OPCOES_INLINE_HTML}}': opcoesSsr.html,
    '{{CREATORS_SSR_HTML}}': creatorsSsr.html,
    '{{TITLE}}': escapeHtml(data.title || `${data.product_title} - Stone Shop`),
    '{{META_DESCRIPTION}}': escapeHtml(data.meta_description || data.product_title || ''),
    '{{SLIDER_IMGS_HTML}}': renderSliderImgs(data.slider_imgs, data.product_title || ''),
    '{{SLIDER_COUNT}}': String((data.slider_imgs && data.slider_imgs.length) || 1),
    '{{DISCOUNT_BADGE}}': escapeHtml(data.discount_badge || '-50%'),
    '{{PRICE_INT}}': escapeHtml(data.price_int || '0'),
    '{{PRICE_CENTS}}': escapeHtml(data.price_cents || ',00'),
    '{{PRICE_ORIGINAL}}': escapeHtml(data.price_original || ''),
    '{{INSTALLMENT_HTML}}': renderInstallment(data.installment_text, data.installment_highlight, data.price_int, data.price_cents),
    '{{COUPONS_HTML}}': renderCoupons(data.coupon_main, data.coupon_bonus),
    '{{PRODUCT_TITLE}}': escapeHtml(data.product_title || ''),
    '{{RATING_SCORE}}': escapeHtml(String(data.rating_score || '4.8').replace(',', '.')),
    '{{RATING_COUNT}}': escapeHtml(data.rating_count || `(${(data.reviews || []).length})`),
    '{{SOLD_COUNT}}': escapeHtml(`${parsePlainSoldInt(data.sold_count)} vendidos on-line`),
    '{{SOLD_COUNT_HTML}}': renderSoldCountHtml(data.sold_count),
    '{{FRETE_ORIGINAL}}': escapeHtml(data.frete_original || 'R$ 19,20'),
    '{{REVIEWS_HEADER}}': escapeHtml(data.reviews_header || `Avaliações dos clientes (${(data.reviews || []).length})`),
    '{{REVIEWS_AVG}}': escapeHtml(data.reviews_avg || data.rating_score || '4,8'),
    '{{REVIEWS_AVG_COMMA}}': escapeHtml(String(data.reviews_avg || data.rating_score || '4,8').replace('.', ',')),
    '{{REVIEWS_CARDS_HTML}}': renderReviews(data.reviews),
    '{{DETAILS_HTML}}': renderDetails(data.details),
    '{{VIDEO_HTML}}': renderVideo(data.video),
    '{{SIZE_GUIDE_HTML}}': lazyfyHtmlImages(data.size_guide_html || ''),
    '{{DESCRIPTION_HTML}}': lazyfyHtmlImages(data.description_html || ''),
    '{{RELATED_HTML}}': renderRelated(data.related, data.id),
    '{{PRODUTO_ATUAL_JSON}}': safeJson,
    '{{PRODUTO_CRIADORES_JSON}}': safeCreatorsJson,
    '{{PRODUTO_CRIADORES_CTX}}': safeCreatorsCtx,
    '{{EXTRA_SCRIPTS_HTML}}': renderExtraScripts(data.extra_scripts),
  };

  for (const [token, val] of Object.entries(replacements)) {
    html = html.split(token).join(val);
  }

  if (options && options.studioPreview) {
    html = html.replace(/<head>/i, '<head>\n  <base href="/pages/" />');
    html = html.replace(/<script[^>]*anti-clone-guard\.js[^>]*><\/script>/gi, '');
    html = html.replace('</body>', `${getStudioLiveBridgeScript()}\n</body>`);
  }

  return { status: 200, html };
}

function renderProdutoHtml(id, options = {}) {
  const key = String(id || '').replace(/[^0-9]/g, '');
  const ov = getAllProductOverrides()[key];
  const admFlag = options && options.adminPreview ? 'adm' : 'pub';
  const cacheKey = `${key}:${(ov && ov.updatedAt) || '0'}:${getPixelsVersion()}:${admFlag}`;
  if (process.env.NODE_ENV === 'production' && renderedHtmlCache.has(cacheKey)) {
    return renderedHtmlCache.get(cacheKey);
  }
  const data = getProductData(id);
  const res = renderProdutoFromData(data, options);
  if (process.env.NODE_ENV === 'production' && res && res.status === 200) {
    if (renderedHtmlCache.size > 200) renderedHtmlCache.clear();
    renderedHtmlCache.set(cacheKey, res);
  }
  return res;
}

module.exports = {
  ASSET_VERSION,
  getProductData,
  renderReviews,
  renderProdutoFromData,
  renderProdutoHtml,
  listProductIds: () => Object.keys(produtosRegistry),
};
