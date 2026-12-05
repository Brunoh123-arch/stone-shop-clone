/**
 * Verificação Humana — Puzzle Slider estilo TikTok (100% próprio, sem dependência externa)
 * Bloqueia bots/spiders/automação; só humanos com arraste real (touch/pointer) passam.
 * Persiste em sessionStorage durante a visita para não incomodar no checkout.
 */
(function () {
  'use strict';

  try {
    var path = window.location.pathname || '';
    var search = window.location.search || '';

    // Não exibe em rotas internas nem na loja white
    if (/\/(loja|safe|admin|subir-ads|videos-ads|ads|fake)(\/|$|\.)/i.test(path)) {
      return;
    }

    // Força teste via ?captcha=1 (mesmo no modo dono ou já verificado)
    var forceCaptcha = /[?&]captcha=1(?:&|$)/i.test(search);

    // Modo dono explícito na URL (?preview=1 / ?owner=1 / ?c=1) pula, salvo ?captcha=1
    var isOwnerParam = /[?&](?:preview|owner|c|admin_preview)=1(?:&|$)/i.test(search);
    if (isOwnerParam && !forceCaptcha) {
      return;
    }

    // Já verificado nesta sessão? Libera direto
    if (!forceCaptcha) {
      try {
        if (sessionStorage.getItem('tt_human_verified_v1') === '1') {
          return;
        }
      } catch (e) {}
    }

    // Esconde conteúdo imediatamente enquanto não resolve o puzzle
    var lockStyle = document.createElement('style');
    lockStyle.id = 'tt-captcha-lock-style';
    lockStyle.textContent = [
      'html.tt-captcha-locked, html.tt-captcha-locked body { overflow: hidden !important; height: 100% !important; touch-action: none !important; }',
      '#tt-captcha-backdrop { position: fixed; inset: 0; z-index: 2147483647; background: rgba(0, 0, 0, 0.78); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); display: flex; align-items: center; justify-content: center; padding: 16px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; box-sizing: border-box; }',
      '#tt-captcha-card { width: 100%; max-width: 348px; background: #ffffff; border-radius: 10px; box-shadow: 0 18px 50px rgba(0,0,0,0.45); padding: 16px 16px 14px; box-sizing: border-box; color: #161823; user-select: none; -webkit-user-select: none; }',
      '.tt-cap-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }',
      '.tt-cap-title { font-size: 16px; font-weight: 600; color: #161823; letter-spacing: -0.2px; }',
      '.tt-cap-close { width: 28px; height: 28px; border: none; background: transparent; color: #52545c; font-size: 20px; line-height: 1; cursor: pointer; display: flex; align-items: center; justify-content: center; border-radius: 50%; padding: 0; }',
      '.tt-cap-stage { position: relative; width: 100%; aspect-ratio: 316 / 192; border-radius: 6px; overflow: hidden; background: #eef1f5; }',
      '.tt-cap-stage canvas { display: block; width: 100%; height: 100%; }',
      '#tt-cap-piece { position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; will-change: transform; }',
      '.tt-cap-status { position: absolute; left: 0; right: 0; bottom: 0; padding: 7px 10px; font-size: 12.5px; font-weight: 600; color: #fff; text-align: center; transform: translateY(100%); transition: transform 0.2s ease; }',
      '.tt-cap-status.show-ok { background: rgba(16, 185, 129, 0.94); transform: translateY(0); }',
      '.tt-cap-status.show-err { background: rgba(239, 68, 68, 0.94); transform: translateY(0); }',
      '.tt-cap-track { position: relative; margin-top: 14px; height: 42px; background: #f1f1f2; border-radius: 21px; border: 1px solid #e5e7eb; display: flex; align-items: center; justify-content: center; overflow: hidden; touch-action: none; }',
      '.tt-cap-fill { position: absolute; left: 0; top: 0; bottom: 0; width: 0; background: rgba(37, 244, 238, 0.16); border-radius: 21px 0 0 21px; pointer-events: none; }',
      '.tt-cap-track.is-ok .tt-cap-fill { background: rgba(16, 185, 129, 0.22); }',
      '.tt-cap-track.is-err .tt-cap-fill { background: rgba(239, 68, 68, 0.22); }',
      '.tt-cap-hint { font-size: 13px; color: #8a8b91; font-weight: 500; pointer-events: none; padding-left: 36px; transition: opacity 0.15s; }',
      '.tt-cap-knob { position: absolute; left: 3px; top: 3px; width: 52px; height: 34px; border-radius: 18px; background: #ffffff; box-shadow: 0 2px 8px rgba(0,0,0,0.16); display: flex; align-items: center; justify-content: center; cursor: grab; touch-action: none; will-change: transform; }',
      '.tt-cap-knob:active { cursor: grabbing; background: #fafafa; }',
      '.tt-cap-knob svg { width: 18px; height: 18px; stroke: #161823; }',
      '.tt-cap-foot { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; padding-top: 10px; border-top: 1px solid #f0f0f2; color: #52545c; font-size: 12.5px; }',
      '.tt-cap-actions { display: flex; align-items: center; gap: 14px; }',
      '.tt-cap-btn { display: inline-flex; align-items: center; gap: 5px; border: none; background: transparent; color: #52545c; font-size: 12.5px; font-weight: 500; cursor: pointer; padding: 2px 0; }',
      '.tt-cap-btn svg { width: 15px; height: 15px; }',
      '.tt-cap-code { font-size: 10px; color: #b0b2b8; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: 0.2px; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(lockStyle);
    document.documentElement.classList.add('tt-captcha-locked');

    var W = 316, H = 192;
    var PIECE = 46, TAB = 9;
    var targetX = 180, targetY = 64;
    var currentX = 0;
    var dragging = false;
    var startClientX = 0;
    var startTime = 0;
    var moveSamples = [];
    var sceneIdx = Math.floor(Math.random() * 4);
    var solved = false;

    function drawPuzzlePath(ctx, x, y, s, r) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      // Topo com aba saliente
      ctx.lineTo(x + s * 0.34, y);
      ctx.arc(x + s * 0.5, y - r * 0.35, r, Math.PI * 0.85, Math.PI * 0.15, false);
      ctx.lineTo(x + s, y);
      // Direita com encaixe entrante
      ctx.lineTo(x + s, y + s * 0.34);
      ctx.arc(x + s - r * 0.35, y + s * 0.5, r, -Math.PI * 0.35, Math.PI * 0.35, true);
      ctx.lineTo(x + s, y + s);
      // Base com encaixe entrante
      ctx.lineTo(x + s * 0.66, y + s);
      ctx.arc(x + s * 0.5, y + s - r * 0.35, r, Math.PI * 0.15, Math.PI * 0.85, true);
      ctx.lineTo(x, y + s);
      // Esquerda reta
      ctx.lineTo(x, y);
      ctx.closePath();
    }

    // Desenha paisagens ricas e realistas no canvas (céu, montanha/lago, horizonte urbano, pôr do sol, praia)
    function drawScene(ctx, idx) {
      var sky = ctx.createLinearGradient(0, 0, 0, H * 0.64);
      var water = ctx.createLinearGradient(0, H * 0.62, 0, H);
      if (idx === 0) {
        // Lago + Montanha nevada (estilo print 2)
        sky.addColorStop(0, '#3898EC');
        sky.addColorStop(0.55, '#89CCF8');
        sky.addColorStop(1, '#E6F4FE');
        water.addColorStop(0, '#78B6DF');
        water.addColorStop(0.5, '#5897C4');
        water.addColorStop(1, '#31658F');
      } else if (idx === 1) {
        // Horizonte urbano + lago azul (estilo print 1)
        sky.addColorStop(0, '#1D74DC');
        sky.addColorStop(0.6, '#6EB9F7');
        sky.addColorStop(1, '#DDF0FF');
        water.addColorStop(0, '#2B8CE6');
        water.addColorStop(0.5, '#1970CA');
        water.addColorStop(1, '#0F4F9A');
      } else if (idx === 2) {
        // Pôr do sol dourado no mar
        sky.addColorStop(0, '#3B5998');
        sky.addColorStop(0.5, '#E97D64');
        sky.addColorStop(1, '#FDE09B');
        water.addColorStop(0, '#E89B6B');
        water.addColorStop(0.5, '#8F5B6B');
        water.addColorStop(1, '#2D3A58');
      } else {
        // Vale verde + serra azulada
        sky.addColorStop(0, '#2A8BE0');
        sky.addColorStop(0.65, '#9BD3F9');
        sky.addColorStop(1, '#EEF8FF');
        water.addColorStop(0, '#4CA373');
        water.addColorStop(0.5, '#2E7D5B');
        water.addColorStop(1, '#1D543D');
      }

      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H * 0.64);

      // Nuvens suaves
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      for (var c = 0; c < 6; c++) {
        var cx = ((c * 67 + idx * 41) % (W + 40)) - 20;
        var cy = 22 + ((c * 23 + idx * 17) % 44);
        ctx.beginPath();
        ctx.ellipse(cx, cy, 34 + (c % 3) * 12, 9 + (c % 2) * 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Sol / brilho atmosférico
      var sunX = idx === 2 ? W * 0.68 : W * 0.25;
      var sunY = idx === 2 ? H * 0.56 : H * 0.22;
      var sunG = ctx.createRadialGradient(sunX, sunY, 3, sunX, sunY, 55);
      sunG.addColorStop(0, 'rgba(255,252,230,0.92)');
      sunG.addColorStop(0.4, 'rgba(255,240,190,0.28)');
      sunG.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = sunG;
      ctx.fillRect(0, 0, W, H * 0.66);

      if (idx === 1) {
        // Skyline urbano com torre central
        ctx.fillStyle = '#2A4E73';
        var bldgs = [
          [12, 22, 26], [40, 18, 34], [62, 24, 20], [92, 16, 28],
          [114, 20, 18], [148, 8, 62], [166, 20, 26], [192, 28, 36],
          [224, 18, 24], [248, 22, 30], [276, 24, 22]
        ];
        for (var b = 0; b < bldgs.length; b++) {
          ctx.fillRect(bldgs[b][0], H * 0.63 - bldgs[b][2], bldgs[b][1], bldgs[b][2]);
        }
        // Torre fina
        ctx.fillRect(151, H * 0.63 - 86, 3, 86);
        ctx.beginPath();
        ctx.ellipse(152.5, H * 0.63 - 66, 8, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Montanhas em camadas
        ctx.fillStyle = idx === 2 ? '#6E4C63' : '#5F8BB5';
        ctx.beginPath();
        ctx.moveTo(0, H * 0.64);
        ctx.lineTo(W * 0.22, H * 0.38);
        ctx.lineTo(W * 0.44, H * 0.24);
        ctx.lineTo(W * 0.68, H * 0.48);
        ctx.lineTo(W * 0.88, H * 0.34);
        ctx.lineTo(W, H * 0.50);
        ctx.lineTo(W, H * 0.64);
        ctx.closePath();
        ctx.fill();

        // Neve no pico principal
        if (idx === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.88)';
          ctx.beginPath();
          ctx.moveTo(W * 0.44, H * 0.24);
          ctx.lineTo(W * 0.37, H * 0.34);
          ctx.lineTo(W * 0.41, H * 0.33);
          ctx.lineTo(W * 0.45, H * 0.36);
          ctx.lineTo(W * 0.51, H * 0.34);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Água / vale inferior
      ctx.fillStyle = water;
      ctx.fillRect(0, H * 0.63, W, H * 0.37);

      // Reflexos na água
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (var w = 0; w < 14; w++) {
        var wy = H * 0.66 + w * 4.6;
        var wx = 18 + ((w * 47 + idx * 31) % (W - 70));
        ctx.fillRect(wx, wy, 26 + (w % 4) * 14, 1.8);
      }

      // Píer / silhueta de árvores na margem
      ctx.fillStyle = '#1D334A';
      ctx.fillRect(W * 0.66, H * 0.62, W * 0.34, 5);
      for (var p = 0; p < 5; p++) {
        ctx.fillRect(W * 0.69 + p * 18, H * 0.64, 3, 14);
      }
    }

    function genCode() {
      var chars = '0123456789ABCDEF';
      var out = '20261204';
      for (var i = 0; i < 18; i++) out += chars[Math.floor(Math.random() * chars.length)];
      return out;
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
        '    <span class="tt-cap-title">Arraste a peça para encaixar</span>',
        '    <button type="button" class="tt-cap-close" id="tt-cap-refresh-top" aria-label="Atualizar">×</button>',
        '  </div>',
        '  <div class="tt-cap-stage" id="tt-cap-stage">',
        '    <canvas id="tt-cap-bg" width="' + W + '" height="' + H + '"></canvas>',
        '    <canvas id="tt-cap-piece" width="' + W + '" height="' + H + '"></canvas>',
        '    <div class="tt-cap-status" id="tt-cap-status"></div>',
        '  </div>',
        '  <div class="tt-cap-track" id="tt-cap-track">',
        '    <div class="tt-cap-fill" id="tt-cap-fill"></div>',
        '    <span class="tt-cap-hint" id="tt-cap-hint">Arraste o controle para encaixar</span>',
        '    <div class="tt-cap-knob" id="tt-cap-knob">',
        '      <svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/></svg>',
        '    </div>',
        '  </div>',
        '  <div class="tt-cap-foot">',
        '    <div class="tt-cap-actions">',
        '      <button type="button" class="tt-cap-btn" id="tt-cap-refresh">',
        '        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
        '        <span>Atualizar</span>',
        '      </button>',
        '    </div>',
        '    <span class="tt-cap-code" id="tt-cap-code">' + genCode() + '</span>',
        '  </div>',
        '</div>'
      ].join('');
      document.body.appendChild(backdrop);

      var bgCanvas = document.getElementById('tt-cap-bg');
      var pieceCanvas = document.getElementById('tt-cap-piece');
      var track = document.getElementById('tt-cap-track');
      var fill = document.getElementById('tt-cap-fill');
      var knob = document.getElementById('tt-cap-knob');
      var hint = document.getElementById('tt-cap-hint');
      var statusEl = document.getElementById('tt-cap-status');
      var codeEl = document.getElementById('tt-cap-code');

      function resetPuzzle(nextScene) {
        if (nextScene) sceneIdx = (sceneIdx + 1) % 4;
        currentX = 0;
        dragging = false;
        moveSamples = [];
        knob.style.transform = 'translateX(0px)';
        pieceCanvas.style.transform = 'translateX(0px)';
        fill.style.width = '0px';
        hint.style.opacity = '1';
        track.classList.remove('is-ok', 'is-err');
        statusEl.className = 'tt-cap-status';
        statusEl.textContent = '';
        codeEl.textContent = genCode();

        // Gera posição aleatória segura da lacuna
        targetX = Math.floor(125 + Math.random() * (W - PIECE - 155));
        targetY = Math.floor(38 + Math.random() * (H - PIECE - 58));

        var bctx = bgCanvas.getContext('2d');
        var pctx = pieceCanvas.getContext('2d');
        bctx.clearRect(0, 0, W, H);
        pctx.clearRect(0, 0, W, H);

        // 1. Desenha cena base completa em canvas temporário
        var tmp = document.createElement('canvas');
        tmp.width = W;
        tmp.height = H;
        var tctx = tmp.getContext('2d');
        drawScene(tctx, sceneIdx);

        // 2. Cola cena no fundo + recorta buraco escuro com borda branca
        bctx.drawImage(tmp, 0, 0);
        bctx.save();
        drawPuzzlePath(bctx, targetX, targetY, PIECE, TAB);
        bctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
        bctx.fill();
        bctx.lineWidth = 1.6;
        bctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        bctx.stroke();
        bctx.restore();

        // 3. Desenha a peça móvel posicionada inicialmente em x = 10
        var startPieceX = 10;
        pctx.save();
        pctx.shadowColor = 'rgba(0,0,0,0.45)';
        pctx.shadowBlur = 7;
        drawPuzzlePath(pctx, startPieceX, targetY, PIECE, TAB);
        pctx.clip();
        pctx.drawImage(tmp, startPieceX - targetX, 0);
        pctx.restore();

        pctx.save();
        drawPuzzlePath(pctx, startPieceX, targetY, PIECE, TAB);
        pctx.lineWidth = 2;
        pctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
        pctx.stroke();
        pctx.restore();
      }

      resetPuzzle(false);

      function getMaxKnobX() {
        return Math.max(10, track.clientWidth - knob.offsetWidth - 6);
      }

      function onStart(clientX) {
        if (solved) return;
        dragging = true;
        startClientX = clientX;
        startTime = Date.now();
        moveSamples = [{ x: 0, t: 0 }];
        hint.style.opacity = '0';
        track.classList.remove('is-err');
        statusEl.className = 'tt-cap-status';
      }

      function onMove(clientX) {
        if (!dragging || solved) return;
        var maxKnob = getMaxKnobX();
        var dx = Math.max(0, Math.min(maxKnob, clientX - startClientX));
        currentX = dx;
        var ratio = dx / maxKnob;
        var pieceShift = ratio * (W - PIECE - 20);
        knob.style.transform = 'translateX(' + dx + 'px)';
        fill.style.width = (dx + knob.offsetWidth * 0.5) + 'px';
        pieceCanvas.style.transform = 'translateX(' + (pieceShift / W * 100) + '%)';
        moveSamples.push({ x: dx, t: Date.now() - startTime });
      }

      function onEnd() {
        if (!dragging || solved) return;
        dragging = false;
        var maxKnob = getMaxKnobX();
        var ratio = currentX / maxKnob;
        var actualPieceX = 10 + ratio * (W - PIECE - 20);
        var diff = Math.abs(actualPieceX - targetX);
        var elapsed = Date.now() - startTime;

        // Validação humana: distância <= 9px + movimento real (>= 200ms e >= 4 amostras)
        var isHumanTiming = elapsed >= 180 && moveSamples.length >= 4;
        if (diff <= 9 && isHumanTiming) {
          solved = true;
          track.classList.add('is-ok');
          statusEl.textContent = 'Verificação concluída ✓';
          statusEl.className = 'tt-cap-status show-ok';
          try { sessionStorage.setItem('tt_human_verified_v1', '1'); } catch (e) {}
          setTimeout(function () {
            document.documentElement.classList.remove('tt-captcha-locked');
            if (backdrop && backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
            if (lockStyle && lockStyle.parentNode) lockStyle.parentNode.removeChild(lockStyle);
          }, 380);
        } else {
          track.classList.add('is-err');
          statusEl.textContent = 'Tente novamente — encaixe a peça na sombra';
          statusEl.className = 'tt-cap-status show-err';
          setTimeout(function () { resetPuzzle(true); }, 680);
        }
      }

      knob.addEventListener('touchstart', function (e) {
        if (e.touches && e.touches[0]) { e.preventDefault(); onStart(e.touches[0].clientX); }
      }, { passive: false });
      window.addEventListener('touchmove', function (e) {
        if (dragging && e.touches && e.touches[0]) { e.preventDefault(); onMove(e.touches[0].clientX); }
      }, { passive: false });
      window.addEventListener('touchend', onEnd);

      knob.addEventListener('mousedown', function (e) { e.preventDefault(); onStart(e.clientX); });
      window.addEventListener('mousemove', function (e) { if (dragging) onMove(e.clientX); });
      window.addEventListener('mouseup', onEnd);

      document.getElementById('tt-cap-refresh').addEventListener('click', function () { resetPuzzle(true); });
      document.getElementById('tt-cap-refresh-top').addEventListener('click', function () { resetPuzzle(true); });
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
