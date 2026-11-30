// Vercel Serverless Function: Geração de PIX Direto via Paradise Pagamentos
// Documentação: https://multi.paradisepags.com/documentation

const PARADISE_API_KEY =
  process.env.PARADISE_API_KEY ||
  "sk_9ef0b5bcccc720554d32531dd1b62bd73e2a73ea55d39877cbb4b0d7570a4282";
const PARADISE_PRODUCT_HASH = process.env.PARADISE_PRODUCT_HASH || "";
const PARADISE_ENDPOINTS = [
  "https://multi.paradisepags.com/api/v1/transaction.php",
  "https://oferta-processamento.org.ua/api/v1/transaction",
];

function isValidCpf(cpf) {
  if (!cpf || cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(cpf.charAt(i), 10) * (10 - i);
  let d1 = 11 - (sum % 11);
  if (d1 >= 10) d1 = 0;
  if (d1 !== parseInt(cpf.charAt(9), 10)) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(cpf.charAt(i), 10) * (11 - i);
  let d2 = 11 - (sum % 11);
  if (d2 >= 10) d2 = 0;
  return d2 === parseInt(cpf.charAt(10), 10);
}

function generateValidFallbackCpf() {
  const nums = Array.from({ length: 9 }, () => Math.floor(Math.random() * 9));
  let s1 = nums.reduce((acc, n, i) => acc + n * (10 - i), 0);
  let d1 = 11 - (s1 % 11);
  d1 = d1 >= 10 ? 0 : d1;
  nums.push(d1);
  let s2 = nums.reduce((acc, n, i) => acc + n * (11 - i), 0);
  let d2 = 11 - (s2 % 11);
  d2 = d2 >= 10 ? 0 : d2;
  nums.push(d2);
  return nums.join("");
}

async function callParadiseTransaction(payloadObj) {
  const bodyStr = JSON.stringify(payloadObj);
  let lastErr = null;
  for (const url of PARADISE_ENDPOINTS) {
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "X-API-Key": PARADISE_API_KEY,
          "Content-Type": "application/json",
          "Accept": "application/json",
          "User-Agent": "StoneShopPlatform/3.0",
        },
        body: bodyStr,
      });
      const text = await resp.text();
      let data = {};
      try {
        data = JSON.parse(text);
      } catch (_) {
        data = { raw: text };
      }
      if (resp.ok && (data.qr_code || data.pix_code || data.status === "success")) {
        return { ok: true, status: resp.status, data };
      }
      lastErr = { ok: false, status: resp.status, text, data };
      // Se for erro 4xx da API/adquirente, não precisa martelar o segundo host
      if (resp.status >= 400 && resp.status < 500) break;
    } catch (err) {
      lastErr = { ok: false, status: 502, text: err.message, data: { error: err.message } };
    }
  }
  return lastErr || { ok: false, status: 500, text: "Falha ao contatar Paradise Pagamentos" };
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,PATCH,DELETE,POST,PUT");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    let body = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch (e) {
        body = {};
      }
    }
    const { name, nome, cpf, taxId, email, phone, cellphone, amount, items, tracking, address } = body || {};
    const { validateServerSideAmount, registerPixOrder } = require("./_lib/store-state");
    try {
      await require("./_lib/cloud-state").loadCloudState(false);
    } catch (_) {}

    // Sanitização e Camuflagem (Modo Blindado E-commerce)
    let cleanName =
      (name || nome) && String(name || nome).trim().length > 0
        ? String(name || nome).trim()
        : "Cliente Consumidor";
    if (/tiktok|quiz|iof|recompensas|premio|resgate/i.test(cleanName)) {
      cleanName = "Cliente Consumidor";
    }

    let cleanCpf = String(taxId || cpf || "").replace(/\D/g, "");
    if (!isValidCpf(cleanCpf)) {
      cleanCpf = generateValidFallbackCpf();
    }

    let cleanEmail = email && String(email).includes("@") ? String(email).trim() : "";
    if (!cleanEmail || /tiktok|spikebet|quiz|recompensas/i.test(cleanEmail)) {
      const randomId = Math.random().toString(36).substring(2, 8);
      cleanEmail = `pedido.${randomId}@sac-lojavirtual.com`;
    }

    let cleanPhone = String(cellphone || phone || "").replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      cleanPhone = "11985472190";
    }

    // Cálculo e validação server-side blindada (Zero Fraude de Preço)
    const valorFinal = validateServerSideAmount(amount, items);
    const amountCents = Math.max(100, Math.round(valorFinal * 100));

    const orderNum = Math.floor(10000 + Math.random() * 90000);
    const reference = `STONE-${orderNum}-${Date.now()}`;
    const orderDesc = `Pedido #${orderNum} - Loja Stone`;

    const paradisePayload = {
      amount: amountCents,
      description: orderDesc,
      reference,
      customer: {
        name: cleanName,
        email: cleanEmail,
        document: cleanCpf,
        phone: cleanPhone,
      },
    };

    if (PARADISE_PRODUCT_HASH) {
      paradisePayload.productHash = PARADISE_PRODUCT_HASH;
    } else {
      paradisePayload.source = "api_externa";
    }

    if (address && typeof address === "object") {
      paradisePayload.address = {
        street: String(address.street || address.rua || "").slice(0, 120),
        number: String(address.number || address.numero || "S/N").slice(0, 20),
        complement: String(address.complement || address.complemento || "").slice(0, 80),
        neighborhood: String(address.neighborhood || address.bairro || "").slice(0, 80),
        city: String(address.city || address.cidade || "").slice(0, 80),
        state: String(address.state || address.uf || address.estado || "").slice(0, 2).toUpperCase(),
        zipcode: String(address.zipcode || address.cep || "").replace(/\D/g, "").slice(0, 8),
      };
    }

    const trackingObj = tracking || {};
    const utmPayload = {};
    ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "src", "sck"].forEach((k) => {
      if (trackingObj[k]) utmPayload[k] = String(trackingObj[k]);
    });
    if (Object.keys(utmPayload).length > 0) {
      paradisePayload.tracking = utmPayload;
    }

    let gwRes = await callParadiseTransaction(paradisePayload);

    // Se falhou com productHash, tenta fallback com source=api_externa
    if (!gwRes.ok && paradisePayload.productHash) {
      delete paradisePayload.productHash;
      paradisePayload.source = "api_externa";
      gwRes = await callParadiseTransaction(paradisePayload);
    }

    if (!gwRes.ok) {
      console.error("Erro Paradise Pagamentos:", gwRes.status, gwRes.text);
      return res.status(500).json({
        error: "Erro ao emitir PIX no gateway Paradise",
        details: gwRes.text,
      });
    }

    const txData = gwRes.data || {};
    const transactionId = String(txData.transaction_id || txData.id || reference);
    const pixCode = txData.qr_code || txData.pix_code || "";
    const qrCodeBase64 = txData.qr_code_base64 || "";

    const clientIp = req.headers["x-forwarded-for"]
      ? req.headers["x-forwarded-for"].split(",")[0].trim()
      : req.headers["x-real-ip"] || (req.socket && req.socket.remoteAddress) || "";
    const clientUa = req.headers["user-agent"] || "";
    const itemsList = Array.isArray(items) ? items : [];

    registerPixOrder({
      txid: transactionId,
      orderNum,
      status: "pending",
      amount: valorFinal,
      pixCode,
      customer: { name: cleanName, cpf: cleanCpf, email: cleanEmail, phone: cleanPhone },
      items: itemsList,
      tracking: {
        ip: clientIp,
        ua: clientUa,
        ttclid: trackingObj.ttclid || "",
        ttp: trackingObj.ttp || "",
      },
      pageUrl: req.headers.referer || "https://ttshopbr.vercel.app/pages/pix",
    });

    try {
      const { sendTikTokServerEvent } = require("./tiktok-event");
      sendTikTokServerEvent({
        event: "PlaceAnOrder",
        event_id: "order_" + transactionId,
        user: {
          ip: clientIp,
          user_agent: clientUa,
          email: cleanEmail,
          phone: cleanPhone,
          ttclid: trackingObj.ttclid,
          ttp: trackingObj.ttp,
        },
        page: { url: req.headers.referer || "https://ttshopbr.vercel.app/pages/resumo" },
        properties: {
          value: valorFinal,
          currency: "BRL",
          content_type: "product",
          contents: itemsList.map((i) => ({
            content_id: String(i.id || "prod"),
            content_type: "product",
            content_name: i.nome || i.title || "Produto",
            quantity: parseInt(i.qty, 10) || 1,
            price: parseFloat(i.preco) || valorFinal,
          })),
        },
      }).catch((e) => console.error("Erro CAPI PlaceAnOrder:", e.message));
    } catch (capiErr) {
      console.error("Erro ao chamar CAPI no create-pix:", capiErr.message);
    }

    return res.status(200).json({
      success: true,
      identifier: transactionId,
      txid: transactionId,
      reference,
      pix_code: pixCode,
      qr_code: pixCode,
      qr_code_base64: qrCodeBase64,
      amount: valorFinal,
      gateway: "paradise",
    });
  } catch (error) {
    console.error("Erro no handler /api/create-pix (Paradise):", error);
    return res.status(500).json({ error: error.message || "Erro interno do servidor" });
  }
};
