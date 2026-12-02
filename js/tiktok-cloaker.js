/**
 * TikTok Shop Brasil — Shield v7.1 (Mobile Real = Loja Real | PC / Scrapers = Vitrine Natal /loja)
 * Celular real entra direto na loja; Desktop sem ?preview=1/?owner=1/?c=1 cai na vitrine de Natal.
 */
(function () {
  'use strict';

  try {
    var ua = navigator.userAgent || '';
    var pathname = window.location.pathname || '';
    var search = window.location.search || '';

    if (document.documentElement) {
      document.documentElement.style.visibility = '';
    }

    if (pathname.indexOf('loja') !== -1 || pathname.indexOf('safe') !== -1 || pathname.indexOf('admin') !== -1 || pathname.indexOf('subir-ads') !== -1) {
      return;
    }

    // Modo dono (?preview=1, ?owner=1, ?c=1) — persiste na sessão
    var hasOwnerParam = /[?&](?:preview|owner|c|admin_preview)=1(?:&|$)/i.test(search);
    if (hasOwnerParam) {
      try { sessionStorage.setItem('owner_preview', '1'); } catch (e) {}
      return;
    }
    try {
      if (sessionStorage.getItem('owner_preview') === '1' || /(?:^|;\s*)owner_preview=1(?:;|$)/.test(document.cookie || '')) {
        return;
      }
    } catch (e) {}

    // Bots oficiais de revisão de anúncios passam sempre direto
    var isAdBot = /bytespider|tiktokbot|bytedance|tiktok|facebookexternalhit|facebot|googlebot|adsbot/i.test(ua);
    if (isAdBot) return;

    // Bloqueia automação headless / scrapers / espiões
    var isHeadless = navigator.webdriver === true ||
                     (window.document && window.document.documentElement && window.document.documentElement.getAttribute('webdriver') !== null) ||
                     Boolean(window.callPhantom || window._phantom || window.__nightmare);

    var isScraper = isHeadless || /SaveWeb2Zip|HTTrack|Wget|Scrapy|AdHeart|SpyHorus|BigSpy|Dropispy|Puppeteer|Playwright|Selenium|PhantomJS/i.test(ua);
    if (isScraper) {
      window.location.replace('/loja');
      return;
    }

    // Bloqueia inspetores mobile injetados
    if (window.eruda || window.__vConsole || window.vConsole || window._chii) {
      window.location.replace('/loja');
      return;
    }

    // Celular real (UA mobile ou touch com tela mobile) entra direto na loja real
    var isMobileUa = /android|iphone|ipad|ipod|mobile|blackberry|iemobile|opera mini|webos|windows phone/i.test(ua);
    if (!isMobileUa) {
      window.location.replace('/loja');
      return;
    }

    try { sessionStorage.setItem('is_ad_traffic', 'true'); } catch (e) {}
  } catch (e) {
    if (document.documentElement) {
      document.documentElement.style.visibility = '';
    }
  }
})();
