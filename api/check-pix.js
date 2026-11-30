// Vercel Serverless Function: Consulta de Status de PIX via Paradise Pagamentos (legado /api/check-pix)
// Documentação: https://multi.paradisepags.com/documentation

const PARADISE_API_KEY =
  process.env.PARADISE_API_KEY ||
  "sk_9ef0b5bcccc720554d32531dd1b62bd73e2a73ea55d39877cbb4b0d7570a4282";
const PARADISE_QUERY_URL = "https://multi.paradisepags.com/api/v1/query.php";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,POST");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    let identifier = null;

    if (req.method === "GET") {
      identifier = req.query.identifier || req.query.id;
    } else if (req.method === "POST") {
      let body = req.body;
      if (typeof body === "string") {
        try {
          body = JSON.parse(body);
        } catch (_) {
          body = {};
        }
      }
      identifier = body.identifier || body.id;
    }

    if (!identifier) {
      return res.status(400).json({ error: "Parâmetro 'identifier' é obrigatório" });
    }

    const isExternalRef = /^STONE-/i.test(String(identifier));
    const url = isExternalRef
      ? `${PARADISE_QUERY_URL}?action=list_transactions&external_id=${encodeURIComponent(identifier)}`
      : `${PARADISE_QUERY_URL}?action=get_transaction&id=${encodeURIComponent(identifier)}`;

    const checkRes = await fetch(url, {
      method: "GET",
      headers: {
        "X-API-Key": PARADISE_API_KEY,
        "Accept": "application/json",
        "User-Agent": "StoneShopPlatform/3.0",
      },
    });

    if (!checkRes.ok) {
      const errText = await checkRes.text();
      return res.status(checkRes.status).json({
        error: "Erro ao consultar transação na Paradise Pagamentos",
        details: errText,
      });
    }

    const result = await checkRes.json();
    const tx = Array.isArray(result) ? result[0] || {} : result.data || result;
    const rawStatus = String(tx.status || "pending").toLowerCase();

    const isPaid =
      rawStatus === "approved" ||
      rawStatus === "paid" ||
      rawStatus === "completed" ||
      rawStatus === "confirmed" ||
      rawStatus === "liquidated";

    const amountReais =
      typeof tx.amount === "number" ? Number((tx.amount / 100).toFixed(2)) : undefined;

    return res.status(200).json({
      success: true,
      identifier: String(tx.id || tx.external_id || identifier),
      status: rawStatus,
      paid: isPaid,
      amount: amountReais,
      gateway: "paradise",
    });
  } catch (error) {
    console.error("Erro no handler /api/check-pix (Paradise):", error);
    return res.status(500).json({ error: error.message || "Erro interno do servidor" });
  }
}
