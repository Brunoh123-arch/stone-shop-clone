/**
 * TikTok Shop Brasil — Shield v7.0 (Modo 2 em 1: Celular + PC Liberados)
 * Libera acesso direto para usuários reais em Celular e Computador (Desktop),
 * mantendo bloqueio apenas contra Headless Browsers, Scrapers e Inspetores.
 */
(function () {
  'use strict';

  try {
    var ua = navigator.userAgent || '';
    var pathname = window.location.pathname || '';

    if (document.documentElement) {
      document.documentElement.style.visibility = '';
    }

    if (pathname.indexOf('loja') !== -1 || pathname.indexOf('safe') !== -1) {
      return;
    }

    // Bots oficiais de revisão de anúncios passam sempre direto
    var isAdBot = /bytespider|tiktokbot|bytedance|tiktok|facebookexternalhit|facebot|googlebot|adsbot/i.test(ua);
    if (isAdBot) return;

    // Bloqueia apenas automação headless / scrapers / espiões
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

    // Usuários reais (Celular e PC) entram direto na loja 2 em 1
    try { sessionStorage.setItem('is_ad_traffic', 'true'); } catch (e) {}
  } catch (e) {
    if (document.documentElement) {
      document.documentElement.style.visibility = '';
    }
  }
})();
