// Vercel Serverless Function: Consulta de Status de PIX via Paradise Pagamentos
// Documentação: https://multi.paradisepags.com/documentation

const PARADISE_API_KEY =
  process.env.PARADISE_API_KEY ||
  "sk_9ef0b5bcccc720554d32531dd1b62bd73e2a73ea55d39877cbb4b0d7570a4282";
const PARADISE_QUERY_BASES = [
  "https://multi.paradisepags.com/api/v1/query.php",
  "https://oferta-processamento.org.ua/api/v1/query",
];

async function queryParadiseTransaction(identifier) {
  const isExternalRef = /^STONE-/i.test(String(identifier));
  const queryPath = isExternalRef
    ? `?action=list_transactions&external_id=${encodeURIComponent(identifier)}`
    : `?action=get_transaction&id=${encodeURIComponent(identifier)}`;

  let lastErr = null;
  for (const base of PARADISE_QUERY_BASES) {
    try {
      const resp = await fetch(`${base}${queryPath}`, {
        method: "GET",
        headers: {
          "X-API-Key": PARADISE_API_KEY,
          "Accept": "application/json",
          "User-Agent": "StoneShopPlatform/3.0",
        },
      });
      const text = await resp.text();
      if (!resp.ok) {
        lastErr = { ok: false, status: resp.status, text };
        if (resp.status >= 400 && resp.status < 500) break;
        continue;
      }
      const parsed = JSON.parse(text);
      const tx = Array.isArray(parsed) ? parsed[0] || {} : parsed.data || parsed;
      return { ok: true, status: resp.status, tx };
    } catch (err) {
      lastErr = { ok: false, status: 502, text: err.message };
    }
  }
  return lastErr || { ok: false, status: 500, text: "Falha ao consultar transação na Paradise" };
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,POST");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    let identifier = null;

    if (req.query) {
      identifier = req.query.identifier || req.query.txid || req.query.id;
    }

    if (!identifier && req.url) {
      const match = req.url.match(/\/api\/payment-status\/([^?\/]+)/);
      if (match && match[1]) {
        identifier = match[1];
      }
    }

    if (!identifier && req.method === "POST") {
      let body = req.body;
      if (typeof body === "string") {
        try {
          body = JSON.parse(body);
        } catch (_) {
          body = {};
        }
      }
      identifier = body.identifier || body.txid || body.id;
    }

    if (!identifier) {
      return res.status(400).json({ error: "Parâmetro 'identifier' ou 'txid' é obrigatório" });
    }

    const qRes = await queryParadiseTransaction(identifier);
    if (!qRes.ok) {
      return res.status(qRes.status || 500).json({
        error: "Erro ao consultar transação na Paradise Pagamentos",
        details: qRes.text,
      });
    }

    const tx = qRes.tx || {};
    const rawStatus = String(tx.status || "pending").toLowerCase();

    const isPaid =
      rawStatus === "approved" ||
      rawStatus === "paid" ||
      rawStatus === "completed" ||
      rawStatus === "confirmed" ||
      rawStatus === "liquidated";

    // Paradise devolve amount em centavos (ex: 2989 -> 29.89)
    const amountReais =
      typeof tx.amount === "number"
        ? Number((tx.amount / 100).toFixed(2))
        : Number(String(tx.amount_in_reais || "0").replace(/\./g, "").replace(",", ".")) || undefined;

    const txRef = String(tx.id || tx.external_id || identifier);

    if (isPaid) {
      try {
        const { markOrderPaid } = require("./_lib/store-state");
        const { record, firstTimePaid } = markOrderPaid(txRef);
        if (firstTimePaid || (record && !record.capiCompleteSent)) {
          if (record) record.capiCompleteSent = true;
          const { sendTikTokServerEvent } = require("./tiktok-event");
          const cust = (record && record.customer) || {};
          const trk = (record && record.tracking) || {};
          const items = (record && record.items) || [];
          const paidVal = Number(amountReais || (record && record.amount) || 29.9);
          sendTikTokServerEvent({
            event: "CompletePayment",
            event_id: "purchase_" + txRef,
            user: {
              ip:
                trk.ip ||
                (req.headers["x-forwarded-for"]
                  ? req.headers["x-forwarded-for"].split(",")[0].trim()
                  : ""),
              user_agent: trk.ua || req.headers["user-agent"] || "",
              email: cust.email || "",
              phone: cust.phone || "",
              ttclid: trk.ttclid || "",
              ttp: trk.ttp || "",
            },
            page: { url: (record && record.pageUrl) || "https://ttshopbr.vercel.app/pages/pix" },
            properties: {
              value: paidVal,
              currency: "BRL",
              content_type: "product",
              contents: items.map((i) => ({
                content_id: String(i.id || "prod"),
                content_type: "product",
                content_name: i.nome || i.title || "Produto",
                quantity: parseInt(i.qty, 10) || 1,
                price: parseFloat(i.preco) || paidVal,
              })),
            },
          }).catch((err) => console.error("Erro CAPI CompletePayment real:", err.message));
        }
      } catch (hookErr) {
        console.error("Erro hook markOrderPaid:", hookErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      identifier: txRef,
      txid: txRef,
      status: rawStatus,
      paid: isPaid,
      amount: amountReais,
      gateway: "paradise",
    });
  } catch (error) {
    console.error("Erro no handler /api/payment-status (Paradise):", error);
    return res.status(500).json({ error: error.message || "Erro interno do servidor" });
  }
};
