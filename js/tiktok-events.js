// =======================================================================
// TIKTOK PIXEL — Navegador (Multi-Pixel + CAPI Deduplicado)
// -----------------------------------------------------------------------
// Funil (nomes PADRAO do TikTok — evento fora desta lista entra como
// "custom" e nao alimenta otimizacao de conversao):
//   ViewContent -> AddToCart -> InitiateCheckout -> PlaceAnOrder -> CompletePayment
//
// Suporta N TikTok Pixels ativos simultaneamente (configurados no /admin)
// e envia 1 unico beacon para /api/tiktok-event que replica a CAPI em
// paralelo para todos os pixels ativos com o MESMO event_id.
// =======================================================================
(function () {
  const DEFAULT_PIXEL_ID = (typeof localStorage !== 'undefined' && localStorage.getItem('stone_custom_pixel_id')) || 'DBD7ASBC77UF91061F1G';

  function getInitialPixels() {
    if (Array.isArray(window.__STONE_PIXELS__) && window.__STONE_PIXELS__.length > 0) {
      return window.__STONE_PIXELS__.filter(function (p) { return p && p.active !== false && p.pixel_id; });
    }
    return [{ id: 'px_default', name: 'Principal', pixel_id: DEFAULT_PIXEL_ID, active: true, products: [] }];
  }

  let activePixels = getInitialPixels();

  function ensureTtqBootstrap() {
    if (window.ttq && typeof window.ttq.load === 'function') return;
    !function (w, d, t) {
      w.TiktokAnalyticsObject = t;
      var ttq = w[t] = w[t] || [];
      ttq.methods = ['page','track','identify','instances','debug','on','off','once','ready','alias','group','enableCookie','disableCookie','holdConsent','revokeConsent','grantConsent'];
      ttq.setAndDefer = function (t, e) { t[e] = function () { t.push([e].concat(Array.prototype.slice.call(arguments, 0))); }; };
      for (var i = 0; i < ttq.methods.length; i++) ttq.setAndDefer(ttq, ttq.methods[i]);
      ttq.instance = function (t) {
        for (var e = ttq._i[t] || [], n = 0; n < ttq.methods.length; n++) ttq.setAndDefer(e, ttq.methods[n]);
        return e;
      };
      ttq.load = function (e, n) {
        var r = 'https://analytics.tiktok.com/i18n/pixel/events.js';
        ttq._i = ttq._i || {};
        ttq._i[e] = [];
        ttq._i[e]._u = r;
        ttq._t = ttq._t || {};
        ttq._t[e] = +new Date();
        ttq._o = ttq._o || {};
        ttq._o[e] = n || {};
        var s = d.createElement('script');
        s.type = 'text/javascript';
        s.async = true;
        s.src = r + '?sdkid=' + e + '&lib=' + t;
        var a = d.getElementsByTagName('script')[0];
        a.parentNode.insertBefore(s, a);
      };
    }(window, document, 'ttq');
  }

  function loadPixelOnce(pixelId, firePageView) {
    if (!pixelId) return false;
    ensureTtqBootstrap();
    if (window.ttq && window.ttq._i && window.ttq._i[pixelId]) {
      return false;
    }
    try {
      window.ttq.load(pixelId);
      if (firePageView && typeof window.ttq.instance === 'function') {
        window.ttq.instance(pixelId).page();
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadAllActivePixels(firePageView) {
    let loadedAny = false;
    activePixels.forEach(function (p) {
      if (p && p.active !== false && p.pixel_id) {
        if (loadPixelOnce(p.pixel_id, firePageView)) loadedAny = true;
      }
    });
    return loadedAny;
  }

  // Inicializa pixels disponiveis imediatamente (sem duplicar quem ja carregou no <head>)
  try {
    loadAllActivePixels(true);
  } catch (err) {
    console.error('[TikTok Pixel] Erro na inicializacao:', err);
  }

  // Em paginas estaticas (index, carrinho, resumo) que nao tem window.__STONE_PIXELS__,
  // sincroniza silenciosamente a lista publica de pixels ativos do servidor (sem bloquear render!)
  if (!Array.isArray(window.__STONE_PIXELS__) && typeof fetch === 'function') {
    fetch('/api/admin-config?public_pixels=1')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (j && Array.isArray(j.pixels) && j.pixels.length > 0) {
          activePixels = j.pixels.filter(function (p) { return p && p.active !== false && p.pixel_id; });
          window.__STONE_PIXELS__ = activePixels;
          loadAllActivePixels(true);
        }
      })
      .catch(function () {});
  }

  window.ttqGetActivePixels = function () { return activePixels.slice(); };
  window.ttqLoadPixel = function (pixelId) { return loadPixelOnce(pixelId, false); };

  // ---------------------------------------------------------------
  // Identificadores de atribuicao
  // ---------------------------------------------------------------
  try {
    const urlP = new URLSearchParams(window.location.search);
    const ttclid = urlP.get('ttclid') || urlP.get('tt_click_id');
    if (ttclid) {
      sessionStorage.setItem('ttclid', ttclid);
      localStorage.setItem('ttclid', ttclid);
    }
    const paramsToSave = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'src', 'fbp', 'fbc'];
    paramsToSave.forEach(function (p) {
      const v = urlP.get(p);
      if (v) sessionStorage.setItem(p, v);
    });
  } catch (e) {}

  function getTtp() {
    try {
      const m = document.cookie.match(/(?:^|;\s*)_ttp=([^;]+)/);
      return m ? decodeURIComponent(m[1]) : '';
    } catch (e) { return ''; }
  }

  window.ttqGetTtclid = function () {
    try {
      return sessionStorage.getItem('ttclid') || localStorage.getItem('ttclid') || '';
    } catch (e) { return ''; }
  };
  window.ttqGetTtp = getTtp;

  window.ttqTrackingPayload = function () {
    return { ttclid: window.ttqGetTtclid(), ttp: getTtp() };
  };

  // ---------------------------------------------------------------
  // Disparo Multi-Pixel (Browser + CAPI espelhado)
  // ---------------------------------------------------------------
  function getMatchingPixels(productId) {
    const pid = String(productId || '').replace(/[^0-9]/g, '');
    return activePixels.filter(function (p) {
      if (!p || p.active === false || !p.pixel_id) return false;
      if (!pid || !Array.isArray(p.products) || p.products.length === 0) return true;
      return p.products.indexOf(pid) !== -1;
    });
  }

  function identifyUser(targetPixels) {
    try {
      if (!window.ttq) return;
      const email = localStorage.getItem('user_email') || '';
      const phone = localStorage.getItem('user_tel') || '';
      if (!email && !phone) return;
      const params = {};
      if (email) params.email = email.trim().toLowerCase();
      if (phone) {
        let p = phone.replace(/\D/g, '');
        if (p && p.length <= 11) p = '+55' + p;
        else if (p) p = '+' + p;
        params.phone_number = p;
      }
      if (Array.isArray(targetPixels) && targetPixels.length > 0 && typeof window.ttq.instance === 'function') {
        targetPixels.forEach(function (px) {
          try { window.ttq.instance(px.pixel_id).identify(params); } catch (_) {}
        });
      } else if (typeof window.ttq.identify === 'function') {
        window.ttq.identify(params);
      }
    } catch (e) {}
  }

  function inferProdIdFromProps(props) {
    if (props && Array.isArray(props.contents) && props.contents[0] && props.contents[0].content_id) {
      return String(props.contents[0].content_id).replace(/[^0-9]/g, '');
    }
    if (typeof window.PRODUTO_ATUAL !== 'undefined' && window.PRODUTO_ATUAL && window.PRODUTO_ATUAL.id) {
      return String(window.PRODUTO_ATUAL.id).replace(/[^0-9]/g, '');
    }
    return '';
  }

  function sendServerEvent(evento, props, eventId, productId) {
    try {
      const email = (typeof localStorage !== 'undefined' && localStorage.getItem('user_email')) || '';
      const phone = (typeof localStorage !== 'undefined' && localStorage.getItem('user_tel')) || '';
      const ttclid = window.ttqGetTtclid ? window.ttqGetTtclid() : '';
      const ttp = getTtp();

      const payload = JSON.stringify({
        event: evento,
        event_id: String(eventId),
        event_time: Math.floor(Date.now() / 1000),
        product_id: productId || '',
        user: { email: email, phone: phone, ttclid: ttclid, ttp: ttp },
        page: { url: window.location.href },
        properties: props || {}
      });

      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/tiktok-event', new Blob([payload], { type: 'application/json' }));
      } else {
        fetch('/api/tiktok-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true
        }).catch(function () {});
      }
    } catch (e) {}
  }

  function track(evento, props, eventId) {
    try {
      const prodId = inferProdIdFromProps(props);
      const targets = getMatchingPixels(prodId);
      const finalEventId = eventId || ('evt_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7));

      if (window.ttq) {
        identifyUser(targets);
        if (targets.length > 0 && typeof window.ttq.instance === 'function') {
          targets.forEach(function (px) {
            loadPixelOnce(px.pixel_id, false);
            try {
              window.ttq.instance(px.pixel_id).track(evento, props, { event_id: String(finalEventId) });
            } catch (_) {}
          });
        } else if (typeof window.ttq.track === 'function') {
          window.ttq.track(evento, props, { event_id: String(finalEventId) });
        }
      }

      sendServerEvent(evento, props, finalEventId, prodId);
    } catch (e) {
      console.error('[TikTok Pixel] Erro ao disparar ' + evento + ':', e);
    }
  }

  function contents(lista) {
    return (lista || []).map(function (i) {
      return {
        content_id: String(i.id != null ? i.id : (i.content_id || '')),
        content_type: 'product',
        content_name: i.nome || i.content_name || '',
        price: parseFloat(i.preco != null ? i.preco : i.price) || 0,
        quantity: parseInt(i.qty || i.quantity, 10) || 1
      };
    });
  }

  window.ttqViewContent = function (produto) {
    if (!produto) return;
    track('ViewContent', {
      value: parseFloat(produto.preco) || 0,
      currency: 'BRL',
      content_type: 'product',
      contents: contents([produto])
    });
  };

  window.ttqAddToCart = function (produto, qty) {
    if (!produto) return;
    const q = parseInt(qty, 10) || 1;
    track('AddToCart', {
      value: (parseFloat(produto.preco) || 0) * q,
      currency: 'BRL',
      content_type: 'product',
      contents: contents([Object.assign({}, produto, { qty: q })])
    });
  };

  window.ttqInitiateCheckout = function (valor, itens) {
    track('InitiateCheckout', {
      value: parseFloat(valor) || 0,
      currency: 'BRL',
      content_type: 'product',
      contents: contents(itens || [])
    });
  };

  window.ttqPlaceAnOrder = function (valor, transaction_id, itens) {
    track('PlaceAnOrder', {
      value: parseFloat(valor) || 0,
      currency: 'BRL',
      content_type: 'product',
      contents: contents(itens || [])
    }, 'order_' + (transaction_id || Date.now()));

    track('CompletePayment', {
      value: parseFloat(valor) || 0,
      currency: 'BRL',
      content_type: 'product',
      contents: contents(itens || [])
    }, 'purchase_' + (transaction_id || Date.now()));
  };

  window.ttqCompletePayment = function (valor, transaction_id, itens) {
    track('CompletePayment', {
      value: parseFloat(valor) || 0,
      currency: 'BRL',
      content_type: 'product',
      contents: contents(itens || [])
    }, 'purchase_' + (transaction_id || Date.now()));
  };

  function hookAddToCart() {
    try {
      if (typeof window.addToCart === 'function' && !window.addToCart.__ttqHooked) {
        const originalAdd = window.addToCart;
        const wrapped = function (produto, qty) {
          const r = originalAdd.apply(this, arguments);
          try { window.ttqAddToCart(produto, qty); } catch (e) {}
          return r;
        };
        wrapped.__ttqHooked = true;
        window.addToCart = wrapped;
      }
    } catch (e) {}
  }

  document.addEventListener('DOMContentLoaded', function () {
    hookAddToCart();
    try {
      if (typeof PRODUTO_ATUAL !== 'undefined' && PRODUTO_ATUAL && PRODUTO_ATUAL.id) {
        window.ttqViewContent(PRODUTO_ATUAL);
      }
    } catch (e) {}
  });
})();
