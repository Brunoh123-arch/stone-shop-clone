/**
 * ROLETA TIKTOK SHOP 1:1 FIEL AOS PRINTS OFICIAIS
 * - Abre SOMENTE nas páginas de produto (/produto-XXX)
 * - Disco real recortado + botão GO fixo no centro
 * - Textos, estados ("Girar", "Seleção automática em 0 s") e envelope "Ofertas para novos clientes" 1:1 com o print
 */
(function () {
  'use strict';

  if (window.__roletaTikTokLoaded) return;
  window.__roletaTikTokLoaded = true;

  var DISC_NORMAL = '/img/roleta-disco-20.png?v=20261204_recorte2';
  var DISC_WIN = '/img/roleta-disco-20-win.png?v=20261204_recorte2';
  var GO_CENTER = '/img/roleta-centro-go-20.png?v=20261204_recorte2';

  try {
    var p1 = new Image(); p1.src = DISC_WIN;
    var p2 = new Image(); p2.src = GO_CENTER;
  } catch (e) {}

  var styles = `
    .roleta-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.82);
      z-index: 999999;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 16px;
      box-sizing: border-box;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.28s ease, visibility 0.28s ease;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      user-select: none;
      -webkit-tap-highlight-color: transparent;
    }
    .roleta-backdrop.roleta-visible { opacity: 1; visibility: visible; }

    .roleta-container {
      width: 100%;
      max-width: 340px;
      display: flex;
      flex-direction: column;
      align-items: center;
      position: relative;
    }

    /* PASSO 1: ROLETA */
    .roleta-step-wheel {
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }

    .roleta-title {
      font-size: 22px;
      font-weight: 800;
      line-height: 1.24;
      margin-bottom: 18px;
      position: relative;
      letter-spacing: -0.3px;
      background: linear-gradient(90deg, #F8CBA6 0%, #FFF6EB 50%, #F8CBA6 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      filter: drop-shadow(0 2px 10px rgba(0, 0, 0, 0.65));
    }

    .roleta-sparkle {
      position: absolute;
      pointer-events: none;
      animation: roletaTwinkle 1.8s infinite ease-in-out;
      z-index: 12;
    }
    @keyframes roletaTwinkle {
      0%, 100% { opacity: 0.55; transform: scale(0.85); }
      50% { opacity: 1; transform: scale(1.15); }
    }

    .roleta-wheel-box {
      position: relative;
      width: 282px;
      height: 282px;
      margin-bottom: 22px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .roleta-confetti-piece {
      position: absolute;
      border-radius: 2px;
      pointer-events: none;
      z-index: 11;
    }

    .roleta-disc-img {
      width: 100%;
      height: 100%;
      border-radius: 50%;
      object-fit: contain;
      display: block;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
      transform: rotate(0deg);
      will-change: transform;
      cursor: pointer;
    }

    .roleta-go-overlay {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: contain;
      pointer-events: none;
      z-index: 9;
      display: block;
    }

    .roleta-btn-wrap {
      position: relative;
      width: 222px;
      margin-bottom: 14px;
    }

    .roleta-spin-button {
      width: 100%;
      height: 46px;
      background: linear-gradient(180deg, #FF416C 0%, #FE2C55 100%);
      border: none;
      border-radius: 23px;
      color: #ffffff;
      font-size: 16px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 4px 18px rgba(254, 44, 85, 0.48);
      display: flex;
      align-items: center;
      justify-content: center;
      outline: none;
      animation: roletaBtnPulse 1.6s infinite ease-in-out;
    }
    .roleta-spin-button:active { transform: scale(0.97); }
    @keyframes roletaBtnPulse {
      0%, 100% { transform: scale(1); }
      35% { transform: scale(0.97); }
    }

    .roleta-finger-tap {
      position: absolute;
      right: -8px;
      bottom: -18px;
      width: 44px;
      height: 46px;
      pointer-events: none;
      z-index: 15;
      animation: roletaFingerTapAnim 1.6s infinite ease-in-out;
      filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.45));
    }
    @keyframes roletaFingerTapAnim {
      0%, 100% { transform: translate(0, 0) scale(1); }
      35% { transform: translate(-5px, -5px) scale(0.88); }
    }

    .roleta-auto-timer {
      font-size: 13.5px;
      color: #ffffff;
      font-weight: 600;
      margin-bottom: 6px;
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.55);
    }

    .roleta-terms-link {
      font-size: 12px;
      color: #b8b8b8;
      text-decoration: underline;
      cursor: pointer;
      margin-bottom: 18px;
    }

    .roleta-close-circle {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.38);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      outline: none;
      padding: 0;
    }

    /* PASSO 2: OFERTAS PARA NOVOS CLIENTES (ENVELOPE 1:1 COM O PRINT) */
    .roleta-step-result {
      width: 100%;
      display: none;
      flex-direction: column;
      align-items: center;
      text-align: center;
      animation: roletaPopIn 0.34s cubic-bezier(0.18, 0.89, 0.32, 1.28);
    }
    @keyframes roletaPopIn {
      0% { opacity: 0; transform: scale(0.88) translateY(16px); }
      100% { opacity: 1; transform: scale(1) translateY(0); }
    }

    .roleta-result-title {
      font-size: 21px;
      font-weight: 800;
      line-height: 1.22;
      margin-bottom: 16px;
      position: relative;
      padding: 0 16px;
      background: linear-gradient(90deg, #F6C89F 0%, #FFF7EC 50%, #F6C89F 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      filter: drop-shadow(0 2px 10px rgba(0, 0, 0, 0.65));
    }

    /* Envelope externo rosa com abas laterais visíveis */
    .roleta-envelope-wrap {
      position: relative;
      width: 100%;
      max-width: 316px;
      padding-top: 0;
    }

    /* Fundo rosa lateral do envelope (aparece nas bordas esquerda/direita do papel branco) */
    .roleta-envelope-back {
      position: absolute;
      left: 0;
      right: 0;
      top: 38px;
      bottom: 0;
      background: #E0264B;
      border-radius: 18px;
      z-index: 1;
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.52);
    }

    /* Papel branco interno onde ficam R$ 20,00 OFF e os 2 cupons */
    .roleta-paper-sheet {
      position: relative;
      z-index: 2;
      margin: 0 7px;
      background: #ffffff;
      border-radius: 16px 16px 0 0;
      padding: 18px 14px 28px;
    }

    .roleta-card-title {
      font-size: 22px;
      font-weight: 800;
      color: #161823;
      margin: 0 0 3px;
      letter-spacing: -0.4px;
    }
    .roleta-card-sub {
      font-size: 13px;
      color: #75767B;
      font-weight: 500;
      margin-bottom: 14px;
    }

    .roleta-coupons-body {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .roleta-coupon-item {
      border-radius: 10px;
      padding: 13px 14px;
      position: relative;
      text-align: center;
      overflow: hidden;
    }
    .roleta-coupon-cyan {
      background: #F3FBFB;
      border: 1px solid #E1F4F4;
    }
    .roleta-coupon-pink {
      background: #FFF6F7;
      border: 1px solid #FCE4E8;
      padding-bottom: 18px;
    }

    /* Entalhes circulares laterais estilo ticket do TikTok */
    .roleta-coupon-item::before,
    .roleta-coupon-item::after {
      content: "";
      position: absolute;
      top: 50%;
      transform: translateY(-50%);
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #ffffff;
      border: 1px solid rgba(0, 0, 0, 0.06);
    }
    .roleta-coupon-cyan::before, .roleta-coupon-cyan::after { border-color: #E1F4F4; }
    .roleta-coupon-pink::before, .roleta-coupon-pink::after { border-color: #FCE4E8; }
    .roleta-coupon-item::before { left: -7px; }
    .roleta-coupon-item::after { right: -7px; }

    .roleta-coupon-title-cyan {
      font-size: 20px;
      font-weight: 800;
      color: #13B5B1;
      margin-bottom: 2px;
      letter-spacing: -0.3px;
    }
    .roleta-coupon-title-pink {
      font-size: 20px;
      font-weight: 800;
      color: #FE2C55;
      margin-bottom: 2px;
      letter-spacing: -0.3px;
    }
    .roleta-coupon-desc {
      font-size: 12.5px;
      color: #22242A;
      font-weight: 500;
    }
    .roleta-coupon-terms {
      font-size: 11px;
      color: #9A9B9F;
      margin-top: 3px;
    }

    /* Aba frontal rosa do envelope com curva CÔNCAVA pra baixo igual ao print */
    .roleta-envelope-front {
      position: relative;
      z-index: 3;
      margin-top: -22px;
      background: linear-gradient(180deg, #FA2D56 0%, #F5264F 100%);
      border-radius: 0 0 18px 18px;
      padding: 26px 20px 20px;
    }
    .roleta-envelope-curve {
      position: absolute;
      top: -15px;
      left: 0;
      width: 100%;
      height: 16px;
      display: block;
      pointer-events: none;
    }

    .roleta-timer-row {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      color: #ffffff;
      font-size: 14px;
      font-weight: 700;
      margin-bottom: 14px;
    }
    .roleta-time-box {
      background: #9B1732;
      color: #ffffff;
      font-size: 13.5px;
      font-weight: 800;
      padding: 3px 6px;
      border-radius: 4px;
      min-width: 25px;
      text-align: center;
    }
    .roleta-time-colon { color: #ffffff; font-weight: 800; }

    .roleta-buy-btn {
      width: 100%;
      height: 46px;
      background: #ffffff;
      color: #FE2C55;
      font-size: 16.5px;
      font-weight: 700;
      border: none;
      border-radius: 23px;
      cursor: pointer;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
      display: flex;
      align-items: center;
      justify-content: center;
      outline: none;
    }
    .roleta-buy-btn:active { transform: scale(0.98); }
  `;

  var styleEl = document.createElement('style');
  styleEl.id = 'roleta-tiktok-styles';
  styleEl.innerHTML = styles;
  document.head.appendChild(styleEl);

  var backdrop = document.createElement('div');
  backdrop.id = 'roleta-backdrop';
  backdrop.className = 'roleta-backdrop';

  backdrop.innerHTML = `
    <div class="roleta-container">
      <!-- PASSO 1: ROLETA -->
      <div class="roleta-step-wheel" id="roleta-step-wheel">
        <div class="roleta-title">
          <svg class="roleta-sparkle" style="top: -10px; left: 2px; width: 15px; height: 15px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
          <svg class="roleta-sparkle" style="bottom: 2px; right: -8px; width: 13px; height: 13px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
          <div>Gire para desbloquear</div>
          <div>uma oferta especial</div>
        </div>

        <div class="roleta-wheel-box">
          <div class="roleta-confetti-piece" style="left: 2px; top: 38%; width: 10px; height: 13px; background: #A864FD; transform: rotate(-22deg);"></div>
          <div class="roleta-confetti-piece" style="left: -18px; bottom: 8%; width: 22px; height: 12px; background: #6EE787; transform: rotate(-10deg);"></div>
          <div class="roleta-confetti-piece" style="left: 18px; bottom: 6%; width: 22px; height: 9px; background: #FDE073; transform: rotate(-42deg);"></div>
          <div class="roleta-confetti-piece" style="right: -8px; top: 48%; width: 18px; height: 10px; background: #FDE073; transform: rotate(-45deg);"></div>

          <svg class="roleta-sparkle" style="top: 10px; left: 24px; width: 18px; height: 18px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
          <svg class="roleta-sparkle" style="top: 22px; right: -8px; width: 24px; height: 24px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
          <svg class="roleta-sparkle" style="bottom: 92px; left: -32px; width: 24px; height: 24px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
          <svg class="roleta-sparkle" style="bottom: 34px; right: 16px; width: 18px; height: 18px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>

          <!-- DISCO REAL RECORTADO (GIRA ATRÁS) -->
          <img src="${DISC_NORMAL}" id="roleta-wheel-disc" class="roleta-disc-img" alt="Roleta de Ofertas" onerror="this.src='../img/roleta-disco-20.png'">
          <!-- BOTÃO GO FIXO NO CENTRO (PARADO POR CIMA) -->
          <img src="${GO_CENTER}" class="roleta-go-overlay" alt="GO" onerror="this.src='../img/roleta-centro-go-20.png'">
        </div>

        <div class="roleta-btn-wrap">
          <button type="button" class="roleta-spin-button" id="roleta-spin-btn">Girar</button>
          <img src="/img/dedo-clique.png" id="roleta-finger-tap" class="roleta-finger-tap" alt="Dedo animado" onerror="this.src='../img/dedo-clique.png'">
        </div>

        <div class="roleta-auto-timer" id="roleta-auto-timer">Seleção automática em <span id="roleta-timer-sec">5</span> s</div>
        <div class="roleta-terms-link" onclick="window.roletaFecharModal()">Aplicam-se os termos</div>

        <button type="button" class="roleta-close-circle" id="roleta-close-wheel-btn" aria-label="Fechar" onclick="window.roletaFecharModal()">
          <svg viewBox="0 0 24 24" width="14" height="14" stroke="#ffffff" stroke-width="2.2" fill="none" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>

      <!-- PASSO 2: OFERTAS PARA NOVOS CLIENTES (1:1 COM O PRINT) -->
      <div class="roleta-step-result" id="roleta-step-result">
        <div class="roleta-result-title">
          <svg class="roleta-sparkle" style="top: -12px; left: 42px; width: 13px; height: 13px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
          <span>Ofertas para novos clientes</span>
          <svg class="roleta-sparkle" style="bottom: -10px; right: 34px; width: 13px; height: 13px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
        </div>

        <div class="roleta-envelope-wrap">
          <div class="roleta-envelope-back"></div>

          <div class="roleta-paper-sheet">
            <h3 class="roleta-card-title">R$ 20,00 OFF</h3>
            <div class="roleta-card-sub">Pacote de cupons</div>

            <div class="roleta-coupons-body">
              <div class="roleta-coupon-item roleta-coupon-cyan">
                <div class="roleta-coupon-title-cyan">Frete grátis</div>
                <div class="roleta-coupon-desc">Sem gasto mínimo</div>
                <div class="roleta-coupon-terms">Aplicam-se os termos</div>
              </div>

              <div class="roleta-coupon-item roleta-coupon-pink">
                <div class="roleta-coupon-title-pink">60% OFF</div>
                <div class="roleta-coupon-desc">nos pedidos acima de R$ 28</div>
              </div>
            </div>
          </div>

          <div class="roleta-envelope-front">
            <svg class="roleta-envelope-curve" viewBox="0 0 316 16" preserveAspectRatio="none">
              <path d="M0,0 Q158,28 316,0 L316,16 L0,16 Z" fill="#FA2D56"/>
            </svg>

            <div class="roleta-timer-row">
              <span>Termina em</span>
              <span class="roleta-time-box" id="roleta-box-hh">03</span>
              <span class="roleta-time-colon">:</span>
              <span class="roleta-time-box" id="roleta-box-mm">07</span>
              <span class="roleta-time-colon">:</span>
              <span class="roleta-time-box" id="roleta-box-ss">58</span>
            </div>

            <button type="button" class="roleta-buy-btn" id="roleta-buy-now-btn">Comprar</button>
          </div>
        </div>

        <button type="button" class="roleta-close-circle" style="margin-top: 22px;" id="roleta-close-result-btn" aria-label="Fechar" onclick="window.roletaFecharModal()">
          <svg viewBox="0 0 24 24" width="14" height="14" stroke="#ffffff" stroke-width="2.2" fill="none" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);

  var isSpinning = false;
  var hasSpun = false;
  var autoCountdownSeconds = 5;
  var countdownInterval = null;
  var offerTimerInterval = null;

  function abrirRoleta() {
    try { sessionStorage.setItem('tiktok_roleta_vista_v20', 'true'); } catch (e) {}
    backdrop.classList.add('roleta-visible');
    iniciarContagemRegressiva();
  }

  window.roletaFecharModal = function () {
    try { sessionStorage.setItem('tiktok_roleta_vista_v20', 'true'); } catch (e) {}
    backdrop.classList.remove('roleta-visible');
    if (countdownInterval) clearInterval(countdownInterval);
    if (offerTimerInterval) clearInterval(offerTimerInterval);
  };

  function iniciarContagemRegressiva() {
    var timerSecEl = document.getElementById('roleta-timer-sec');
    if (!timerSecEl) return;
    autoCountdownSeconds = 5;
    timerSecEl.textContent = autoCountdownSeconds;

    if (countdownInterval) clearInterval(countdownInterval);
    countdownInterval = setInterval(function () {
      if (isSpinning || hasSpun) {
        clearInterval(countdownInterval);
        return;
      }
      autoCountdownSeconds--;
      if (autoCountdownSeconds < 0) autoCountdownSeconds = 0;
      if (timerSecEl) timerSecEl.textContent = autoCountdownSeconds;
      if (autoCountdownSeconds <= 0) {
        clearInterval(countdownInterval);
        dispararGiroRoleta();
      }
    }, 1000);
  }

  function dispararGiroRoleta() {
    if (isSpinning || hasSpun) return;
    isSpinning = true;
    hasSpun = true;

    if (countdownInterval) clearInterval(countdownInterval);
    var timerSecEl = document.getElementById('roleta-timer-sec');
    if (timerSecEl) timerSecEl.textContent = '0';

    var finger = document.getElementById('roleta-finger-tap');
    if (finger) finger.style.display = 'none';

    var spinBtn = document.getElementById('roleta-spin-btn');
    if (spinBtn) {
      spinBtn.style.animation = 'none';
      spinBtn.textContent = 'Girar';
    }

    var disc = document.getElementById('roleta-wheel-disc');
    disc.style.transition = 'transform 3.6s cubic-bezier(0.12, 0.8, 0.3, 1)';
    disc.style.transform = 'rotate(1800deg)';

    setTimeout(function () {
      isSpinning = false;
      if (disc) disc.src = DISC_WIN;

      setTimeout(function () {
        var stepWheel = document.getElementById('roleta-step-wheel');
        var stepResult = document.getElementById('roleta-step-result');

        if (stepWheel && stepResult) {
          stepWheel.style.display = 'none';
          stepResult.style.display = 'flex';
          iniciarCronometroOferta();

          try {
            localStorage.setItem('tiktok_cupom_10_off', 'true');
            localStorage.setItem('tiktok_cupom_20_off', 'true');
            localStorage.setItem('tiktok_cupom_frete_gratis', 'true');
            localStorage.setItem('tiktok_roleta_concluida_v20', 'true');
            sessionStorage.setItem('tiktok_roleta_vista_v20', 'true');
          } catch (e) {}
        }
      }, 650);
    }, 3700);
  }

  function iniciarCronometroOferta() {
    var hhEl = document.getElementById('roleta-box-hh');
    var mmEl = document.getElementById('roleta-box-mm');
    var ssEl = document.getElementById('roleta-box-ss');

    var totalSegundos = 3 * 3600 + 7 * 60 + 58;
    if (offerTimerInterval) clearInterval(offerTimerInterval);
    offerTimerInterval = setInterval(function () {
      totalSegundos--;
      if (totalSegundos < 0) totalSegundos = 0;

      var h = Math.floor(totalSegundos / 3600);
      var m = Math.floor((totalSegundos % 3600) / 60);
      var s = totalSegundos % 60;

      if (hhEl) hhEl.textContent = (h < 10 ? '0' : '') + h;
      if (mmEl) mmEl.textContent = (m < 10 ? '0' : '') + m;
      if (ssEl) ssEl.textContent = (s < 10 ? '0' : '') + s;
    }, 1000);
  }

  var spinBtn = document.getElementById('roleta-spin-btn');
  if (spinBtn) spinBtn.addEventListener('click', dispararGiroRoleta);

  var wheelImg = document.getElementById('roleta-wheel-disc');
  if (wheelImg) wheelImg.addEventListener('click', dispararGiroRoleta);

  var buyBtn = document.getElementById('roleta-buy-now-btn');
  if (buyBtn) {
    buyBtn.addEventListener('click', function () {
      window.roletaFecharModal();
    });
  }

  function deveAutoAbrir() {
    try {
      var search = window.location.search || '';
      if (/[?&]roleta=1(?:&|$)/i.test(search)) return true;

      var path = window.location.pathname || '';
      var isProductPage = path.indexOf('produto-') !== -1 || /\/produto\/\d+/i.test(path);
      if (!isProductPage) return false;

      if (localStorage.getItem('tiktok_roleta_concluida_v20real') === 'true') return false;
      if (sessionStorage.getItem('tiktok_roleta_vista_v20real') === 'true') return false;
    } catch (e) {
      return false;
    }
    return true;
  }

  // Sincroniza flags da versão atual (v20real) e aguarda o Puzzle Captcha finalizar antes de abrir!
  var _origAbrir = abrirRoleta;
  abrirRoleta = function () {
    try { sessionStorage.setItem('tiktok_roleta_vista_v20real', 'true'); } catch (e) {}
    _origAbrir();
  };
  var _origFechar = window.roletaFecharModal;
  window.roletaFecharModal = function () {
    try {
      sessionStorage.setItem('tiktok_roleta_vista_v20real', 'true');
      if (hasSpun) localStorage.setItem('tiktok_roleta_concluida_v20real', 'true');
    } catch (e) {}
    _origFechar();
  };

  function agendarAberturaRoleta() {
    if (!deveAutoAbrir()) return;
    var captchaAtivo =
      document.documentElement.classList.contains('tt-captcha-locked') ||
      Boolean(document.getElementById('tt-captcha-backdrop'));
    if (captchaAtivo) {
      var jaDisparou = false;
      window.addEventListener('tt:captcha-verified', function () {
        if (jaDisparou) return;
        jaDisparou = true;
        setTimeout(function () {
          if (deveAutoAbrir()) abrirRoleta();
        }, 350);
      });
      return;
    }
    setTimeout(function () {
      if (deveAutoAbrir()) abrirRoleta();
    }, 400);
  }

  agendarAberturaRoleta();

  window.abrirRoletaTikTok = function () {
    var stepWheel = document.getElementById('roleta-step-wheel');
    var stepResult = document.getElementById('roleta-step-result');
    var disc = document.getElementById('roleta-wheel-disc');
    var finger = document.getElementById('roleta-finger-tap');
    var spinBtn = document.getElementById('roleta-spin-btn');

    isSpinning = false;
    hasSpun = false;

    if (stepWheel) stepWheel.style.display = 'flex';
    if (stepResult) stepResult.style.display = 'none';
    if (disc) {
      disc.src = DISC_NORMAL;
      disc.style.transition = 'none';
      disc.style.transform = 'rotate(0deg)';
    }
    if (finger) finger.style.display = 'block';
    if (spinBtn) {
      spinBtn.style.animation = 'roletaBtnPulse 1.6s infinite ease-in-out';
      spinBtn.textContent = 'Girar';
    }

    abrirRoleta();
  };
})();
