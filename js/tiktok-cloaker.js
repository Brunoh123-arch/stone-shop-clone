/**
 * TikTok Shop Brasil — Shield v8.0 Blindado
 * PC, Bots, Spiders (Bytespider/TikTokBot/Googlebot/etc.) e Scrapers -> Vitrine White (/loja)
 * Modo dono SOMENTE com ?preview=1, ?owner=1 ou ?c=1 explícito na URL (ZERO cookie persistente!)
 * Celular real (humano) passa e enfrenta o Puzzle Captcha estilo TikTok.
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

    // Modo dono SOMENTE se explícito na URL atual (limpa qualquer resquício antigo de cookie/sessionStorage)
    var hasOwnerParam = /[?&](?:preview|owner|c|admin_preview)=1(?:&|$)/i.test(search);
    if (hasOwnerParam) {
      return;
    }
    try {
      sessionStorage.removeItem('owner_preview');
      document.cookie = 'owner_preview=; Path=/; Max-Age=0; SameSite=Lax';
    } catch (e) {}

    // Bloqueia TODOS os bots, spiders, crawlers, automação headless e scrapers
    var isHeadless = navigator.webdriver === true ||
                     (window.document && window.document.documentElement && window.document.documentElement.getAttribute('webdriver') !== null) ||
                     Boolean(window.callPhantom || window._phantom || window.__nightmare);

    var isBotOrScraper = isHeadless || /Bytespider|TikTokBot|Googlebot|AdsBot|facebookexternalhit|Facebot|Twitterbot|Pinterest|Bingbot|Spider|Crawler|SaveWeb2Zip|HTTrack|Wget|Scrapy|AdHeart|SpyHorus|BigSpy|Dropispy|Puppeteer|Playwright|Selenium|PhantomJS/i.test(ua);
    if (isBotOrScraper) {
      window.location.replace('/loja');
      return;
    }

    // Bloqueia inspetores mobile injetados
    if (window.eruda || window.__vConsole || window.vConsole || window._chii) {
      window.location.replace('/loja');
      return;
    }

    // Somente celular real (UA mobile) continua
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
