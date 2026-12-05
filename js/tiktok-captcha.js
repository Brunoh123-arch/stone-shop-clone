/**
 * Verificação Humana — Puzzle Slider 1:1 TikTok Mobile Oficial (v2 Aprimorado)
 * - Fotografias reais HD locais (/img/captcha-*.jpg) + peça C lateral com chanfro 3D real
 * - Animação 60fps via translate3d, brilho de sucesso ao encaixar, shake + retorno suave no erro
 * - Anti-bot real: isTrusted, duração humana, variação de velocidade (rejeita bots lineares)
 * - Dispara 'tt:captcha-verified' para abrir a Roleta logo em seguida
 */
(function () {
  'use strict';

  try {
    var path = window.location.pathname || '';
    var search = window.location.search || '';

    if (/\/(loja|safe|admin|subir-ads|videos-ads|ads|fake)(\/|$|\.)/i.test(path)) {
      return;
    }

    var forceCaptcha = /[?&]captcha=1(?:&|$)/i.test(search);
    var isOwnerParam = /[?&](?:preview|owner|c|admin_preview)=1(?:&|$)/i.test(search);
    if (isOwnerParam && !forceCaptcha) {
      return;
    }

    if (!forceCaptcha) {
      try {
        if (sessionStorage.getItem('tt_human_verified_v1') === '1') {
          return;
        }
      } catch (e) {}
    }

    var lockStyle = document.createElement('style');
    lockStyle.id = 'tt-captcha-lock-style';
    lockStyle.textContent = [
      'html.tt-captcha-locked, html.tt-captcha-locked body { overflow: hidden !important; height: 100% !important; touch-action: none !important; }',
      '@keyframes ttCapShake { 0%,100%{transform:translateX(0)} 20%{transform:translateX(-7px)} 40%{transform:translateX(7px)} 60%{transform:translateX(-5px)} 80%{transform:translateX(5px)} }',
      '@keyframes ttCapShimmer { 0%{background-position:-200% 0} 100%{background-position:200% 0} }',
      '@keyframes ttCapFlash { 0%{transform:translateX(-120%) skewX(-22deg)} 100%{transform:translateX(260%) skewX(-22deg)} }',
      '#tt-captcha-backdrop { position: fixed; inset: 0; z-index: 2147483647; background: rgba(0, 0, 0, 0.72); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; padding: 16px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; box-sizing: border-box; }',
      '#tt-captcha-card { width: 100%; max-width: 336px; background: #ffffff; border-radius: 12px; box-shadow: 0 20px 50px rgba(0,0,0,0.45); padding: 16px 15px 13px; box-sizing: border-box; color: #161823; user-select: none; -webkit-user-select: none; }',
      '#tt-captcha-card.is-shake { animation: ttCapShake 0.38s ease; }',
      '.tt-cap-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }',
      '.tt-cap-title { font-size: 14.5px; font-weight: 600; color: #161823; letter-spacing: -0.15px; }',
      '.tt-cap-close { width: 26px; height: 26px; border: none; background: transparent; color: #161823; cursor: pointer; display: flex; align-items: center; justify-content: center; padding: 0; opacity: 0.78; border-radius: 50%; }',
      '.tt-cap-stage { position: relative; width: 100%; aspect-ratio: 632 / 384; border-radius: 6px; overflow: hidden; background: linear-gradient(90deg, #eceff3 25%, #f6f8fa 50%, #eceff3 75%); background-size: 200% 100%; animation: ttCapShimmer 1.4s infinite linear; }',
      '.tt-cap-stage.is-ready { animation: none; background: #e8edf2; }',
      '.tt-cap-stage canvas { display: block; width: 100%; height: 100%; }',
      '#tt-cap-piece { position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; will-change: transform; }',
      '#tt-cap-piece.is-returning { transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1); }',
      '.tt-cap-flash { position: absolute; inset: 0; width: 45%; background: linear-gradient(90deg, transparent, rgba(255,255,255,0.65), transparent); pointer-events: none; opacity: 0; }',
      '.tt-cap-flash.run { opacity: 1; animation: ttCapFlash 0.55s ease-out forwards; }',
      '.tt-cap-status { position: absolute; left: 0; right: 0; bottom: 0; padding: 7px 10px; font-size: 12.5px; font-weight: 600; color: #fff; text-align: center; transform: translateY(100%); transition: transform 0.2s ease; }',
      '.tt-cap-status.show-ok { background: rgba(16, 185, 129, 0.94); transform: translateY(0); }',
      '.tt-cap-status.show-err { background: rgba(239, 68, 68, 0.94); transform: translateY(0); }',
      '.tt-cap-track { position: relative; margin-top: 14px; height: 44px; background: #f1f1f2; border-radius: 22px; display: flex; align-items: center; overflow: hidden; touch-action: none; transition: background 0.2s; }',
      '.tt-cap-track.is-ok { background: #e6f9f1; }',
      '.tt-cap-track.is-err { background: #fdecec; }',
      '.tt-cap-knob { position: absolute; left: 3px; top: 3px; width: 62px; height: 38px; border-radius: 19px; background: #ffffff; box-shadow: 0 2px 8px rgba(0,0,0,0.14); display: flex; align-items: center; justify-content: center; cursor: grab; touch-action: none; will-change: transform; }',
      '.tt-cap-knob.is-returning { transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1); }',
      '.tt-cap-knob:active { cursor: grabbing; box-shadow: 0 4px 14px rgba(0,0,0,0.22); }',
      '.tt-cap-knob svg { width: 18px; height: 18px; stroke: #161823; }',
      '.tt-cap-track.is-ok .tt-cap-knob svg { stroke: #10b981; }',
      '.tt-cap-track.is-err .tt-cap-knob svg { stroke: #ef4444; }',
      '.tt-cap-foot { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 13px; color: #161823; font-size: 12.5px; }',
      '.tt-cap-audio { display: inline-flex; align-items: center; gap: 5px; border: none; background: transparent; color: #161823; font-size: 13px; font-weight: 400; cursor: pointer; padding: 2px 0; flex-shrink: 0; }',
      '.tt-cap-code { font-size: 9px; color: #b5b7bd; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: 0.1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; text-align: center; }',
      '.tt-cap-icons { display: inline-flex; align-items: center; gap: 10px; flex-shrink: 0; }',
      '.tt-cap-icon-btn { border: none; background: transparent; color: #161823; cursor: pointer; padding: 2px; display: inline-flex; align-items: center; justify-content: center; opacity: 0.85; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(lockStyle);
    document.documentElement.classList.add('tt-captcha-locked');

    var W = 632, H = 384;
    var PIECE = 98, NOTCH_R = 17;
    var START_X = 24;
    var targetX = 390, targetY = 148;
    var currentX = 0;
    var dragging = false;
    var startClientX = 0;
    var startTime = 0;
    var moveSamples = [];
    var trustedStart = false;
    var solved = false;
    var ready = false;

    var PHOTOS = [
      '/img/captcha-fuji.jpg?v=20261205',
      '/img/captcha-city.jpg?v=20261205',
      '/img/captcha-lake.jpg?v=20261205'
    ];
    var photoIdx = Math.floor(Math.random() * PHOTOS.length);
    var imgCache = {};

    // Preload imediato das 3 fotos reais
    PHOTOS.forEach(function (src) {
      var im = new Image();
      im.src = src;
      imgCache[src] = im;
    });

    var ARROW_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/></svg>';
    var CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
    var ERR_SVG   = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

    function drawTikTokPiecePath(ctx, x, y, s, r) {
      var cy = y + s * 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + s, y);
      ctx.lineTo(x + s, cy - r);
      ctx.arc(x + s, cy, r, -Math.PI * 0.5, Math.PI * 0.5, true);
      ctx.lineTo(x + s, y + s);
      ctx.lineTo(x, y + s);
      ctx.closePath();
    }

    function genCode() {
      var chars = '0123456789ABCDEF';
      var out = '20261205172120';
      for (var i = 0; i < 20; i++) out += chars[Math.floor(Math.random() * chars.length)];
      return out;
    }

    function isHumanTrajectory(samples, elapsed) {
      if (elapsed < 180 || elapsed > 18000) return false;
      if (samples.length < 4) return false;
      // Verifica se houve alguma variação real de delta/tempo (rejeita bots com passo 100% constante)
      var dts = [];
      for (var i = 1; i < samples.length; i++) {
        var dt = samples[i].t - samples[i - 1].t;
        if (dt > 0) dts.push((samples[i].x - samples[i - 1].x) / dt);
      }
      if (dts.length < 3) return true;
      var minV = Math.min.apply(null, dts);
      var maxV = Math.max.apply(null, dts);
      return (maxV - minV) > 0.015;
    }

    function mountModal() {
      if (document.getElementById('tt-captcha-backdrop')) return;
      var backdrop = document.createElement('div');
      backdrop.id = 'tt-captcha-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.innerHTML = [
        '<div id="tt-captcha-card">',
        '  <div class="tt-cap-head">',
        '    <span class="tt-cap-title">Arraste a peça do quebra-cabeça para o lugar</span>',
        '    <button type="button" class="tt-cap-close" id="tt-cap-close" aria-label="Atualizar">',
        '      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        '    </button>',
        '  </div>',
        '  <div class="tt-cap-stage" id="tt-cap-stage">',
        '    <canvas id="tt-cap-bg" width="' + W + '" height="' + H + '"></canvas>',
        '    <canvas id="tt-cap-piece" width="' + W + '" height="' + H + '"></canvas>',
        '    <div class="tt-cap-flash" id="tt-cap-flash"></div>',
        '    <div class="tt-cap-status" id="tt-cap-status"></div>',
        '  </div>',
        '  <div class="tt-cap-track" id="tt-cap-track">',
        '    <div class="tt-cap-knob" id="tt-cap-knob">' + ARROW_SVG + '</div>',
        '  </div>',
        '  <div class="tt-cap-foot">',
        '    <button type="button" class="tt-cap-audio" id="tt-cap-audio" title="Verificação por áudio">',
        '      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',
        '      <span>Áudio</span>',
        '    </button>',
        '    <span class="tt-cap-code" id="tt-cap-code">' + genCode() + '</span>',
        '    <div class="tt-cap-icons">',
        '      <button type="button" class="tt-cap-icon-btn" id="tt-cap-refresh" aria-label="Atualizar imagem">',
        '        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
        '      </button>',
        '      <button type="button" class="tt-cap-icon-btn" id="tt-cap-info" aria-label="Ajuda">',
        '        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
        '      </button>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('');
      document.body.appendChild(backdrop);

      var card = document.getElementById('tt-captcha-card');
      var stage = document.getElementById('tt-cap-stage');
      var bgCanvas = document.getElementById('tt-cap-bg');
      var pieceCanvas = document.getElementById('tt-cap-piece');
      var flashEl = document.getElementById('tt-cap-flash');
      var track = document.getElementById('tt-cap-track');
      var knob = document.getElementById('tt-cap-knob');
      var statusEl = document.getElementById('tt-cap-status');
      var codeEl = document.getElementById('tt-cap-code');

      function renderWithImage(imgEl) {
        stage.classList.add('is-ready');
        ready = true;
        var bctx = bgCanvas.getContext('2d');
        var pctx = pieceCanvas.getContext('2d');
        bctx.clearRect(0, 0, W, H);
        pctx.clearRect(0, 0, W, H);

        // 1. Fotografia real HD
        bctx.drawImage(imgEl, 0, 0, W, H);

        // 2. Lacuna escura de destino com sombra interna + borda branca nítida
        bctx.save();
        drawTikTokPiecePath(bctx, targetX, targetY, PIECE, NOTCH_R);
        bctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
        bctx.fill();
        bctx.lineWidth = 3.5;
        bctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        bctx.stroke();
        bctx.restore();

        // 3. Peça móvel com sombra 3D real + chanfro branco duplo
        pctx.save();
        pctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
        pctx.shadowBlur = 12;
        pctx.shadowOffsetX = 0;
        pctx.shadowOffsetY = 3;
        drawTikTokPiecePath(pctx, START_X, targetY, PIECE, NOTCH_R);
        pctx.fillStyle = '#000';
        pctx.fill();
        pctx.restore();

        pctx.save();
        drawTikTokPiecePath(pctx, START_X, targetY, PIECE, NOTCH_R);
        pctx.clip();
        pctx.drawImage(imgEl, START_X - targetX, 0, W, H);
        pctx.restore();

        // Contorno escuro fino + borda branca externa (chanfro 3D idêntico ao TikTok)
        pctx.save();
        drawTikTokPiecePath(pctx, START_X, targetY, PIECE, NOTCH_R);
        pctx.lineWidth = 5;
        pctx.strokeStyle = 'rgba(0, 0, 0, 0.32)';
        pctx.stroke();
        pctx.lineWidth = 3.2;
        pctx.strokeStyle = '#ffffff';
        pctx.stroke();
        pctx.restore();
      }

      function resetPuzzle(nextPhoto) {
        if (nextPhoto) photoIdx = (photoIdx + 1) % PHOTOS.length;
        currentX = 0;
        dragging = false;
        moveSamples = [];
        knob.classList.remove('is-returning');
        pieceCanvas.classList.remove('is-returning');
        knob.style.transform = 'translate3d(0px,0,0)';
        pieceCanvas.style.transform = 'translate3d(0px,0,0)';
        knob.innerHTML = ARROW_SVG;
        track.classList.remove('is-ok', 'is-err');
        card.classList.remove('is-shake');
        flashEl.classList.remove('run');
        statusEl.className = 'tt-cap-status';
        statusEl.textContent = '';
        codeEl.textContent = genCode();

        targetX = Math.floor(290 + Math.random() * (W - PIECE - 335));
        targetY = Math.floor(86 + Math.random() * (H - PIECE - 155));

        var src = PHOTOS[photoIdx];
        var cached = imgCache[src];
        if (cached && cached.complete && cached.naturalWidth > 0) {
          renderWithImage(cached);
          return;
        }
        var img = new Image();
        img.onload = function () { imgCache[src] = img; renderWithImage(img); };
        img.onerror = function () {
          var fb = new Image();
          fb.onload = function () { renderWithImage(fb); };
          fb.src = '..' + src;
        };
        img.src = src;
      }

      resetPuzzle(false);

      function getMaxKnobX() {
        return Math.max(10, track.clientWidth - knob.offsetWidth - 6);
      }

      function onStart(clientX, isTrusted) {
        if (solved || !ready) return;
        dragging = true;
        trustedStart = isTrusted !== false;
        startClientX = clientX;
        startTime = Date.now();
        moveSamples = [{ x: 0, t: 0 }];
        knob.classList.remove('is-returning');
        pieceCanvas.classList.remove('is-returning');
        track.classList.remove('is-err');
        knob.innerHTML = ARROW_SVG;
        statusEl.className = 'tt-cap-status';
      }

      function onMove(clientX) {
        if (!dragging || solved) return;
        var maxKnob = getMaxKnobX();
        var dx = Math.max(0, Math.min(maxKnob, clientX - startClientX));
        currentX = dx;
        var ratio = dx / maxKnob;
        var stageW = stage.clientWidth || 304;
        var maxPieceCssPx = stageW * ((W - PIECE - START_X * 2) / W);
        knob.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,0,0)';
        pieceCanvas.style.transform = 'translate3d(' + (ratio * maxPieceCssPx).toFixed(1) + 'px,0,0)';
        moveSamples.push({ x: dx, t: Date.now() - startTime });
      }

      function onEnd() {
        if (!dragging || solved) return;
        dragging = false;
        var maxKnob = getMaxKnobX();
        var ratio = currentX / maxKnob;
        var actualPieceX = START_X + ratio * (W - PIECE - START_X * 2);
        var diff = Math.abs(actualPieceX - targetX);
        var elapsed = Date.now() - startTime;

        var okHuman = trustedStart && isHumanTrajectory(moveSamples, elapsed);
        if (diff <= 18 && okHuman) {
          solved = true;
          track.classList.add('is-ok');
          knob.innerHTML = CHECK_SVG;
          flashEl.classList.add('run');
          statusEl.textContent = 'Verificação concluída';
          statusEl.className = 'tt-cap-status show-ok';
          try { sessionStorage.setItem('tt_human_verified_v1', '1'); } catch (e) {}
          setTimeout(function () {
            document.documentElement.classList.remove('tt-captcha-locked');
            if (backdrop && backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
            if (lockStyle && lockStyle.parentNode) lockStyle.parentNode.removeChild(lockStyle);
            try { window.dispatchEvent(new CustomEvent('tt:captcha-verified')); } catch (e) {}
          }, 520);
        } else {
          track.classList.add('is-err');
          knob.innerHTML = ERR_SVG;
          card.classList.add('is-shake');
          statusEl.textContent = 'Tente novamente';
          statusEl.className = 'tt-cap-status show-err';
          knob.classList.add('is-returning');
          pieceCanvas.classList.add('is-returning');
          knob.style.transform = 'translate3d(0px,0,0)';
          pieceCanvas.style.transform = 'translate3d(0px,0,0)';
          setTimeout(function () { resetPuzzle(true); }, 650);
        }
      }

      knob.addEventListener('touchstart', function (e) {
        if (e.touches && e.touches[0]) { e.preventDefault(); onStart(e.touches[0].clientX, e.isTrusted); }
      }, { passive: false });
      window.addEventListener('touchmove', function (e) {
        if (dragging && e.touches && e.touches[0]) { e.preventDefault(); onMove(e.touches[0].clientX); }
      }, { passive: false });
      window.addEventListener('touchend', onEnd);

      knob.addEventListener('mousedown', function (e) { e.preventDefault(); onStart(e.clientX, e.isTrusted); });
      window.addEventListener('mousemove', function (e) { if (dragging) onMove(e.clientX); });
      window.addEventListener('mouseup', onEnd);

      document.getElementById('tt-cap-refresh').addEventListener('click', function () { resetPuzzle(true); });
      document.getElementById('tt-cap-close').addEventListener('click', function () { resetPuzzle(true); });
      document.getElementById('tt-cap-audio').addEventListener('click', function () {
        statusEl.textContent = 'Arraste a seta branca até encaixar a peça';
        statusEl.className = 'tt-cap-status show-ok';
        setTimeout(function () { statusEl.className = 'tt-cap-status'; }, 1600);
      });
      document.getElementById('tt-cap-info').addEventListener('click', function () {
        statusEl.textContent = 'Verificação de segurança para continuar';
        statusEl.className = 'tt-cap-status show-ok';
        setTimeout(function () { statusEl.className = 'tt-cap-status'; }, 1600);
      });
    }

    if (document.body) {
      mountModal();
    } else {
      document.addEventListener('DOMContentLoaded', mountModal);
    }
  } catch (e) {
    document.documentElement.classList.remove('tt-captcha-locked');
  }
})();
