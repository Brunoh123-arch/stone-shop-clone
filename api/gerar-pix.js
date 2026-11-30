// Vercel Serverless Function: Geração de PIX via Paradise Pagamentos (legado /api/gerar-pix)
// Documentação: https://multi.paradisepags.com/documentation

const PARADISE_API_KEY =
  process.env.PARADISE_API_KEY ||
  "sk_9ef0b5bcccc720554d32531dd1b62bd73e2a73ea55d39877cbb4b0d7570a4282";
const PARADISE_TX_URL = "https://multi.paradisepags.com/api/v1/transaction.php";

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

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,PATCH,DELETE,POST,PUT");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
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
    const { name, cpf, email, phone, amount } = body || {};

    let cleanName = name && name.trim().length > 0 ? name.trim() : "Cliente Consumidor";
    if (/tiktok|quiz|iof|recompensas|premio|resgate/i.test(cleanName)) {
      cleanName = "Cliente Consumidor";
    }

    let cleanCpf = String(cpf || "").replace(/\D/g, "");
    if (!isValidCpf(cleanCpf)) {
      cleanCpf = generateValidFallbackCpf();
    }

    let cleanEmail = email && email.includes("@") ? email.trim() : "";
    if (!cleanEmail || /tiktok|spikebet|quiz|recompensas/i.test(cleanEmail)) {
      const randomId = Math.random().toString(36).substring(2, 8);
      cleanEmail = `pedido.${randomId}@sac-lojavirtual.com`;
    }

    let cleanPhone = String(phone || "").replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      cleanPhone = "11985472190";
    }

    const valorFinal = typeof amount === "number" && amount > 0 ? Number(amount.toFixed(2)) : 21.74;
    const orderNum = Math.floor(10000 + Math.random() * 90000);
    const reference = `STONE-${orderNum}-${Date.now()}`;

    const payload = JSON.stringify({
      amount: Math.max(100, Math.round(valorFinal * 100)),
      description: `Pedido #${orderNum} - Loja Stone`,
      reference,
      source: "api_externa",
      customer: {
        name: cleanName,
        email: cleanEmail,
        document: cleanCpf,
        phone: cleanPhone,
      },
    });

    const resp = await fetch(PARADISE_TX_URL, {
      method: "POST",
      headers: {
        "X-API-Key": PARADISE_API_KEY,
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "StoneShopPlatform/3.0",
      },
      body: payload,
    });

    if (!resp.ok) {
      const errText = await resp.text();
      console.error("Erro Paradise /api/gerar-pix:", errText);
      return res.status(500).json({ error: "Erro ao emitir PIX na Paradise", details: errText });
    }

    const data = await resp.json();
    const txId = String(data.transaction_id || data.id || reference);

    return res.status(200).json({
      success: true,
      identifier: txId,
      pix_code: data.qr_code || data.pix_code || "",
      qr_code_base64: data.qr_code_base64 || "",
      amount: valorFinal,
      gateway: "paradise",
    });
  } catch (error) {
    console.error("Erro no handler /api/gerar-pix (Paradise):", error);
    return res.status(500).json({ error: error.message || "Erro interno do servidor" });
  }
}
