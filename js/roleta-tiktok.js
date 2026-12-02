/**
 * ROLETA TIKTOK SHOP - R$ 20,00 OFF + FRETE GRÁTIS (SEM RODINHA DO GO)
 * 1. Abre ao entrar na vitrine com animação suave.
 * 2. Roda vetorial 4 fatias (R$ 20,00 OFF + frete grátis / R$ 2,00 OFF / R$ 6,00 OFF / R$ 10,00 OFF) sem botão GO no centro.
 * 3. Ao parar, acende a fatia R$ 20,00 OFF + frete grátis em rosa (#FE2C55) com texto branco.
 * 4. Transiciona para "Ofertas para novos clientes" (R$ 20,00 OFF Pacote de cupons: Frete grátis + 60% OFF acima de R$ 28).
 */
(function () {
  'use strict';

  if (window.__roletaTikTokLoaded) return;
  window.__roletaTikTokLoaded = true;

  var styles = `
    .roleta-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.80);
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
      z-index: 999999;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 16px;
      box-sizing: border-box;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.3s ease, visibility 0.3s ease;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      user-select: none;
      -webkit-tap-highlight-color: transparent;
    }
    .roleta-backdrop.roleta-visible { opacity: 1; visibility: visible; }

    .roleta-container {
      width: 100%;
      max-width: 336px;
      display: flex;
      flex-direction: column;
      align-items: center;
      position: relative;
    }

    .roleta-step-wheel {
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      transition: transform 0.3s ease, opacity 0.3s ease;
    }

    .roleta-title {
      font-size: 21px;
      font-weight: 800;
      color: #FFE7BE;
      line-height: 1.25;
      margin-bottom: 18px;
      text-shadow: 0 2px 12px rgba(0, 0, 0, 0.65);
      position: relative;
      letter-spacing: -0.3px;
    }

    .roleta-sparkle {
      position: absolute;
      width: 16px;
      height: 16px;
      pointer-events: none;
      animation: roletaTwinkle 1.8s infinite ease-in-out;
    }
    @keyframes roletaTwinkle {
      0%, 100% { opacity: 0.45; transform: scale(0.8); }
      50% { opacity: 1; transform: scale(1.18); }
    }

    .roleta-wheel-box {
      position: relative;
      width: 266px;
      height: 266px;
      margin-bottom: 22px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .roleta-confetti-piece {
      position: absolute;
      border-radius: 2px;
      pointer-events: none;
      z-index: 6;
    }

    .roleta-wheel-svg {
      width: 100%;
      height: 100%;
      display: block;
      filter: drop-shadow(0 10px 26px rgba(0, 0, 0, 0.55));
      transform: rotate(0deg);
      will-change: transform;
      cursor: pointer;
    }

    .roleta-top-pointer {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -100%);
      width: 0;
      height: 0;
      border-left: 9px solid transparent;
      border-right: 9px solid transparent;
      border-bottom: 24px solid #59331C;
      z-index: 8;
      pointer-events: none;
      filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.35));
    }

    .roleta-btn-wrap {
      position: relative;
      width: 220px;
      margin-bottom: 14px;
    }

    .roleta-spin-button {
      width: 100%;
      height: 46px;
      background: linear-gradient(90deg, #FE2C55, #FF3B6B);
      border: none;
      border-radius: 23px;
      color: #ffffff;
      font-size: 16px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 4px 18px rgba(254, 44, 85, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      outline: none;
      animation: roletaBtnPulse 1.6s infinite ease-in-out;
    }
    .roleta-spin-button:active { transform: scale(0.96); }
    @keyframes roletaBtnPulse {
      0%, 100% { transform: scale(1); }
      35% { transform: scale(0.97); }
    }

    .roleta-finger-tap {
      position: absolute;
      right: -10px;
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
      font-size: 11.5px;
      color: #c4c4c4;
      text-decoration: underline;
      cursor: pointer;
      margin-bottom: 14px;
      opacity: 0.88;
    }

    .roleta-close-circle {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.14);
      border: 1px solid rgba(255, 255, 255, 0.35);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      outline: none;
      margin-top: 6px;
      transition: background 0.2s ease, transform 0.15s ease;
    }
    .roleta-close-circle:hover { background: rgba(0, 0, 0, 0.8); transform: scale(1.08); }

    /* PASSO 2: RESULTADO (OFERTAS PARA NOVOS CLIENTES) */
    .roleta-step-result {
      width: 100%;
      display: none;
      flex-direction: column;
      align-items: center;
      text-align: center;
      animation: roletaPopIn 0.36s cubic-bezier(0.18, 0.89, 0.32, 1.28);
    }
    @keyframes roletaPopIn {
      0% { opacity: 0; transform: scale(0.86) translateY(18px); }
      100% { opacity: 1; transform: scale(1) translateY(0); }
    }

    .roleta-result-title {
      font-size: 20px;
      font-weight: 800;
      color: #FFE7BE;
      line-height: 1.2;
      margin-bottom: 14px;
      text-shadow: 0 2px 10px rgba(0, 0, 0, 0.6);
      position: relative;
      padding: 0 22px;
    }

    .roleta-result-card {
      width: 100%;
      background: #ffffff;
      border-radius: 18px;
      overflow: hidden;
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.48);
    }

    .roleta-card-header {
      padding: 18px 16px 10px;
      text-align: center;
    }
    .roleta-card-title {
      font-size: 22px;
      font-weight: 800;
      color: #161823;
      margin: 0 0 2px;
      letter-spacing: -0.4px;
    }
    .roleta-card-sub {
      font-size: 12.5px;
      color: #6b7280;
      font-weight: 500;
    }

    .roleta-coupons-body {
      padding: 4px 16px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .roleta-coupon-item {
      border-radius: 10px;
      padding: 12px 14px;
      position: relative;
      text-align: center;
      border: 1px solid rgba(0, 0, 0, 0.05);
    }
    .roleta-coupon-cyan { background: #F2FBFB; border-color: #DDF3F3; }
    .roleta-coupon-pink { background: #FFF5F6; border-color: #FDE0E5; }

    .roleta-coupon-title-cyan { font-size: 19px; font-weight: 800; color: #00B8B0; margin-bottom: 2px; }
    .roleta-coupon-title-pink { font-size: 19px; font-weight: 800; color: #FE2C55; margin-bottom: 2px; }
    .roleta-coupon-desc { font-size: 12.5px; color: #161823; font-weight: 600; }
    .roleta-coupon-terms { font-size: 10.5px; color: #9ca3af; margin-top: 2px; }

    .roleta-card-footer {
      background: linear-gradient(180deg, #FF2B56 0%, #F4214B 100%);
      padding: 16px 18px 18px;
      border-top-left-radius: 50% 14px;
      border-top-right-radius: 50% 14px;
      margin-top: 2px;
    }

    .roleta-timer-row {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      color: #ffffff;
      font-size: 13px;
      font-weight: 700;
      margin-bottom: 12px;
    }
    .roleta-time-box {
      background: #9B1330;
      color: #ffffff;
      font-size: 13px;
      font-weight: 800;
      padding: 3px 6px;
      border-radius: 4px;
      min-width: 24px;
      text-align: center;
    }
    .roleta-time-colon { color: #ffffff; font-weight: 800; }

    .roleta-buy-btn {
      width: 100%;
      height: 44px;
      background: #ffffff;
      color: #FE2C55;
      font-size: 16px;
      font-weight: 800;
      border: none;
      border-radius: 22px;
      cursor: pointer;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.14);
      display: flex;
      align-items: center;
      justify-content: center;
      outline: none;
    }
    .roleta-buy-btn:active { transform: scale(0.97); }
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
          <svg class="roleta-sparkle" style="top: -8px; left: -12px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
          <svg class="roleta-sparkle" style="top: 26px; right: -16px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
          <div>Gire para desbloquear</div>
          <div>uma oferta especial</div>
        </div>

        <div class="roleta-wheel-box">
          <div class="roleta-confetti-piece" style="left: -4px; top: 36%; width: 7px; height: 13px; background: #A855F7; transform: rotate(-28deg);"></div>
          <div class="roleta-confetti-piece" style="left: -2px; bottom: 16%; width: 15px; height: 8px; background: #4ADE80; transform: rotate(18deg);"></div>
          <div class="roleta-confetti-piece" style="right: -6px; top: 44%; width: 14px; height: 8px; background: #FBBF24; transform: rotate(35deg);"></div>
          <div class="roleta-confetti-piece" style="left: 24px; bottom: 10%; width: 14px; height: 8px; background: #FCD34D; transform: rotate(-22deg);"></div>

          <svg class="roleta-sparkle" style="top: 12px; left: 22px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
          <svg class="roleta-sparkle" style="top: 4px; right: 6px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
          <svg class="roleta-sparkle" style="bottom: 62px; left: -12px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
          <svg class="roleta-sparkle" style="bottom: 42px; right: 16px;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>

          <!-- PONTEIRO DISCRETO NO CENTRO (SEM RODINHA DO GO) -->
          <div class="roleta-top-pointer"></div>

          <!-- DISCO VETORIAL 4 FATIAS EXATO -->
          <svg id="roleta-wheel-disc" class="roleta-wheel-svg" viewBox="0 0 300 300" xmlns="http://www.w3.org/2000/svg">
            <!-- Borda externa marrom dourada -->
            <circle cx="150" cy="150" r="146" fill="#B56A36"/>
            <!-- Borda interna creme -->
            <circle cx="150" cy="150" r="136" fill="#FFECC9"/>
            <!-- Fatia TOPO (R$ 20,00 OFF + frete grátis): -45° a +45° -->
            <path id="roleta-win-slice" d="M150,150 L60.2,60.2 A127,127 0 0,1 239.8,60.2 Z" fill="#FFF9EE"/>
            <!-- Fatia DIREITA (R$ 2,00 OFF): +45° a +135° -->
            <path d="M150,150 L239.8,60.2 A127,127 0 0,1 239.8,239.8 Z" fill="#FFE0C2"/>
            <!-- Fatia BAIXO (R$ 6,00 OFF): +135° a +225° -->
            <path d="M150,150 L239.8,239.8 A127,127 0 0,1 60.2,239.8 Z" fill="#FFF9EE"/>
            <!-- Fatia ESQUERDA (R$ 10,00 OFF): +225° a +315° -->
            <path d="M150,150 L60.2,239.8 A127,127 0 0,1 60.2,60.2 Z" fill="#FFE0C2"/>

            <!-- Linhas divisórias suaves -->
            <line x1="60.2" y1="60.2" x2="239.8" y2="239.8" stroke="#F4D3AE" stroke-width="1.5"/>
            <line x1="239.8" y1="60.2" x2="60.2" y2="239.8" stroke="#F4D3AE" stroke-width="1.5"/>

            <!-- Texto TOPO (vencedor) -->
            <g id="roleta-win-text" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
              <text x="150" y="64" font-size="18.5" font-weight="800" fill="#111111">R$ 20,00 <tspan font-size="13.5" font-weight="600" fill="#555555" id="roleta-win-off">OFF</tspan></text>
              <text x="150" y="81" font-size="12" font-weight="700" fill="#555555" id="roleta-win-plus">+</text>
              <text x="150" y="99" font-size="15" font-weight="600" fill="#444444" id="roleta-win-frete">frete grátis</text>
            </g>

            <!-- Texto DIREITA -->
            <g transform="rotate(90 150 150)" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
              <text x="150" y="64" font-size="18.5" font-weight="800" fill="#111111">R$ 2,00</text>
              <text x="150" y="84" font-size="14" font-weight="600" fill="#666666">OFF</text>
            </g>

            <!-- Texto BAIXO -->
            <g transform="rotate(180 150 150)" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
              <text x="150" y="64" font-size="18.5" font-weight="800" fill="#111111">R$ 6,00</text>
              <text x="150" y="84" font-size="14" font-weight="600" fill="#666666">OFF</text>
            </g>

            <!-- Texto ESQUERDA -->
            <g transform="rotate(270 150 150)" text-anchor="middle" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
              <text x="150" y="64" font-size="18.5" font-weight="800" fill="#111111">R$ 10,00</text>
              <text x="150" y="84" font-size="14" font-weight="600" fill="#666666">OFF</text>
            </g>

            <!-- Centro limpo sem rodinha do GO -->
            <circle cx="150" cy="150" r="8" fill="#59331C"/>
          </svg>
        </div>

        <div class="roleta-btn-wrap">
          <button type="button" class="roleta-spin-button" id="roleta-spin-btn">Girar</button>
          <img src="/img/dedo-clique.png" id="roleta-finger-tap" class="roleta-finger-tap" alt="Dedo animado" onerror="this.src='../img/dedo-clique.png'">
        </div>

        <div class="roleta-auto-timer" id="roleta-auto-timer">Seleção automática em <span id="roleta-timer-sec">5</span> s</div>
        <div class="roleta-terms-link" onclick="window.roletaFecharModal()">Aplicam-se os termos</div>

        <button type="button" class="roleta-close-circle" id="roleta-close-wheel-btn" aria-label="Fechar" onclick="window.roletaFecharModal()">
          <svg viewBox="0 0 24 24" width="15" height="15" stroke="#ffffff" stroke-width="2.5" fill="none" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>

      <!-- PASSO 2: RESULTADO -->
      <div class="roleta-step-result" id="roleta-step-result">
        <div class="roleta-result-title">
          <svg class="roleta-sparkle" style="top: -4px; left: 0;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
          <span>Ofertas para novos clientes</span>
          <svg class="roleta-sparkle" style="top: 10px; right: 0;" viewBox="0 0 24 24" fill="#ffffff"><polygon points="12,1 14.2,9.8 23,12 14.2,14.2 12,23 9.8,14.2 1,12 9.8,9.8"/></svg>
        </div>

        <div class="roleta-result-card">
          <div class="roleta-card-header">
            <h3 class="roleta-card-title">R$ 20,00 OFF</h3>
            <div class="roleta-card-sub">Pacote de cupons</div>
          </div>

          <div class="roleta-coupons-body">
            <div class="roleta-coupon-item roleta-coupon-cyan">
              <div class="roleta-coupon-title-cyan">Frete grátis</div>
              <div class="roleta-coupon-desc">Sem gasto mínimo</div>
              <div class="roleta-coupon-terms">Aplicam-se os termos</div>
            </div>

            <div class="roleta-coupon-item roleta-coupon-pink">
              <div class="roleta-coupon-title-pink">60% OFF</div>
              <div class="roleta-coupon-desc">nos pedidos acima de R$ 28</div>
              <div class="roleta-coupon-terms">Aplicam-se os termos</div>
            </div>
          </div>

          <div class="roleta-card-footer">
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

        <button type="button" class="roleta-close-circle" style="margin-top: 14px;" id="roleta-close-result-btn" aria-label="Fechar" onclick="window.roletaFecharModal()">
          <svg viewBox="0 0 24 24" width="15" height="15" stroke="#ffffff" stroke-width="2.5" fill="none" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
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
    try { sessionStorage.setItem('tiktok_roleta_vista', 'true'); } catch (e) {}
    backdrop.classList.add('roleta-visible');
    iniciarContagemRegressiva();
  }

  window.roletaFecharModal = function () {
    try { sessionStorage.setItem('tiktok_roleta_vista', 'true'); } catch (e) {}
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
      if (timerSecEl) timerSecEl.textContent = autoCountdownSeconds;
      if (autoCountdownSeconds <= 0) {
        clearInterval(countdownInterval);
        dispararGiroRoleta();
      }
    }, 1000);
  }

  function highlightWinnerSlice(on) {
    var slice = document.getElementById('roleta-win-slice');
    var txtGroup = document.getElementById('roleta-win-text');
    var offEl = document.getElementById('roleta-win-off');
    var plusEl = document.getElementById('roleta-win-plus');
    var freteEl = document.getElementById('roleta-win-frete');
    if (slice) slice.setAttribute('fill', on ? '#FE2C55' : '#FFF9EE');
    if (txtGroup) {
      var texts = txtGroup.querySelectorAll('text');
      for (var i = 0; i < texts.length; i++) texts[i].setAttribute('fill', on ? '#FFFFFF' : '#111111');
    }
    if (offEl) offEl.setAttribute('fill', on ? '#FFFFFF' : '#555555');
    if (plusEl) plusEl.setAttribute('fill', on ? '#FFFFFF' : '#555555');
    if (freteEl) freteEl.setAttribute('fill', on ? '#FFFFFF' : '#444444');
  }

  function dispararGiroRoleta() {
    if (isSpinning || hasSpun) return;
    isSpinning = true;
    hasSpun = true;

    if (countdownInterval) clearInterval(countdownInterval);

    var finger = document.getElementById('roleta-finger-tap');
    if (finger) finger.style.display = 'none';

    var autoTimer = document.getElementById('roleta-auto-timer');
    if (autoTimer) autoTimer.style.opacity = '0';

    var spinBtn = document.getElementById('roleta-spin-btn');
    if (spinBtn) {
      spinBtn.style.animation = 'none';
      spinBtn.style.opacity = '0.88';
      spinBtn.textContent = 'Girando...';
    }

    var disc = document.getElementById('roleta-wheel-disc');
    disc.style.transition = 'transform 3.6s cubic-bezier(0.12, 0.8, 0.3, 1)';
    disc.style.transform = 'rotate(1800deg)';

    setTimeout(function () {
      isSpinning = false;
      highlightWinnerSlice(true);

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
            localStorage.setItem('tiktok_roleta_concluida', 'true');
            sessionStorage.setItem('tiktok_roleta_vista', 'true');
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

  var wheelSvg = document.getElementById('roleta-wheel-disc');
  if (wheelSvg) wheelSvg.addEventListener('click', dispararGiroRoleta);

  var buyBtn = document.getElementById('roleta-buy-now-btn');
  if (buyBtn) {
    buyBtn.addEventListener('click', function () {
      window.roletaFecharModal();
      if (typeof window.showToast === 'function') {
        window.showToast('Cupons de R$ 20,00 OFF e Frete Grátis ativados!', 3000);
      }
    });
  }

  function deveAutoAbrir() {
    try {
      if (localStorage.getItem('tiktok_roleta_concluida') === 'true' || localStorage.getItem('tiktok_cupom_10_off') === 'true') {
        return false;
      }
      if (sessionStorage.getItem('tiktok_roleta_vista') === 'true') {
        return false;
      }
      var path = window.location.pathname || '';
      if (path.indexOf('produto-') !== -1 || path.indexOf('resumo') !== -1 || path.indexOf('carrinho') !== -1) {
        return false;
      }
    } catch (e) {
      return false;
    }
    return true;
  }

  setTimeout(function () {
    if (deveAutoAbrir()) abrirRoleta();
  }, 450);

  window.abrirRoletaTikTok = function () {
    var stepWheel = document.getElementById('roleta-step-wheel');
    var stepResult = document.getElementById('roleta-step-result');
    var disc = document.getElementById('roleta-wheel-disc');
    var finger = document.getElementById('roleta-finger-tap');
    var autoTimer = document.getElementById('roleta-auto-timer');
    var spinBtn = document.getElementById('roleta-spin-btn');

    isSpinning = false;
    hasSpun = false;
    highlightWinnerSlice(false);

    if (stepWheel) stepWheel.style.display = 'flex';
    if (stepResult) stepResult.style.display = 'none';
    if (disc) {
      disc.style.transition = 'none';
      disc.style.transform = 'rotate(0deg)';
    }
    if (finger) finger.style.display = 'block';
    if (autoTimer) autoTimer.style.opacity = '1';
    if (spinBtn) {
      spinBtn.style.animation = 'roletaBtnPulse 1.6s infinite ease-in-out';
      spinBtn.style.opacity = '1';
      spinBtn.textContent = 'Girar';
    }

    abrirRoleta();
  };
})();
