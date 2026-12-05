// API Serverless: Configuração Global + Overrides de Produtos + Catbox Lock Registry (Stone Shop)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  setProductOverride,
  setBulkProductOverrides,
  resetProductOverride,
  resetAllProductOverrides,
  replaceAllProductOverrides,
  getAllProductOverrides,
} = require('./_lib/store-state');
const { getAllPixels, getPublicPixels, savePixels, hasKvConfigured } = require('./_lib/pixels-store');
const { loadCloudState, saveCloudStatePatch, hasBlobConfigured } = require('./_lib/cloud-state');

let configStore = {
  pix_mode: "gateway",
  pix_key: "financeiro@stoneshop.com.br",
  pix_beneficiario: "STONE SHOP OFICIAL LTDA",
  pix_cidade: "SAO PAULO",
  gateway_provider: "syncpayments",
  whatsapp_suporte: "5511987654321",
  oferta_timer_minutos: 30,
  pessoas_olhando_min: 34,
  pessoas_olhando_max: 68,
  cupom_texto: "12.12 Liquidação - 4 de dec – 13 de dec",
  cupom_valor: "R$ 30,00",
  cupom_porcentagem: 74,
  frete_gratis: true,
  prazo_entrega: "2 a 7 dias úteis",
  social_proof_popups: true,
  store_name: "Stone Shop",
  store_sales: "112.2K vendido(s)",
  store_response_rate: "95% responde em 24 horas",
  store_shipping_rate: "99% envios pontuais",
  tiktok_pixel_id: "DC87Q9RC77UE3V3AGSD0",
  tiktok_access_token: "ff796e3587fb0da511fb29d4c7845350288534b1",
  tiktok_test_code: "",
  meta_pixel_id: "",
  cloaker_mode: "white_black",
  studio_url: "https://retailers-reg-page-cheapest.trycloudflare.com/importador?key=e5a96ab16de4649e33f75461",
  catbox_custom_locks: {},
  atualizado_em: new Date().toISOString()
};

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

  if (req.method === "OPTIONS") return res.status(200).end();

  // Endpoint público leve (SEM access_token!) para o navegador carregar todos os pixels ativos
  if (req.method === "GET" && req.query && req.query.public_pixels) {
    const pub = await getPublicPixels();
    res.setHeader("Cache-Control", "public, max-age=30, s-maxage=60, stale-while-revalidate=300");
    return res.status(200).json({ success: true, pixels: pub });
  }

  // Endpoint público leve (SEM segredos!) para a vitrine aplicar remoções, lixeira, preços e destaques da nuvem em tempo real
  if (req.method === "GET" && req.query && req.query.public_overrides) {
    await loadCloudState(true);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    res.setHeader("CDN-Cache-Control", "no-store");
    return res.status(200).json({ success: true, overrides: getAllProductOverrides() });
  }

  if (req.method === "POST") {
    let body = req.body;
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch (e) { body = {}; }
    }
    if (!body || typeof body !== "object") {
      return res.status(400).json({ success: false, error: "Invalid body" });
    }

    // 0. Salvar lista completa de Multi-Pixels TikTok (com CAPI tokens)
    if (body.action === "save_pixels" && Array.isArray(body.pixels)) {
      const saved = await savePixels(body.pixels);
      const firstActive = saved.pixels.find((p) => p.active !== false) || saved.pixels[0];
      if (firstActive) {
        configStore.tiktok_pixel_id = firstActive.pixel_id;
        configStore.tiktok_access_token = firstActive.access_token || "";
        configStore.tiktok_test_code = firstActive.test_event_code || "";
      }
      return res.status(200).json({
        success: true,
        pixels: saved.pixels,
        persisted_kv: saved.persisted_kv,
        persistence_mode: saved.persistence_mode,
        updatedAt: saved.updatedAt,
      });
    }

    // 0B. Alternar Modo Global do Cloaker na Nuvem ('white_only' = SÓ WHITE Le Concept | 'white_black' = White + Black)
    if (body.action === "set_cloaker_mode") {
      const rawMode = String(body.mode || "").trim().toLowerCase();
      const nextMode = (rawMode === "white" || rawMode === "white_only") ? "white_only" : "white_black";
      const cloud = (await loadCloudState(true)) || {};
      if (cloud && cloud.config && typeof cloud.config === "object") {
        configStore = { ...configStore, ...cloud.config };
      }
      configStore.cloaker_mode = nextMode;
      configStore.atualizado_em = new Date().toISOString();
      const cloudRes = await saveCloudStatePatch({ config: configStore });
      return res.status(200).json({
        success: true,
        cloaker_mode: nextMode,
        persisted_cloud: Boolean(cloudRes && cloudRes.persisted),
        updatedAt: configStore.atualizado_em,
      });
    }

    // 1. Salvar override individual de produto (preço, título, badge, destaque, ativo, lixeira) NO SERVIDOR + NUVEM!
    if (body.action === "save_product_override" && body.productId) {
      await loadCloudState(true);
      const saved = setProductOverride(body.productId, body.patch || {});
      const allOv = getAllProductOverrides();
      const cloudRes = await saveCloudStatePatch({ productOverrides: allOv });
      return res.status(200).json({
        success: true,
        override: saved,
        overrides: allOv,
        persisted_cloud: Boolean(cloudRes && cloudRes.persisted),
        updatedAt: (cloudRes && cloudRes.updatedAt) || new Date().toISOString(),
      });
    }

    // 1B. Ações em massa de produtos (mover p/ lixeira, restaurar, ativar/ocultar, desconto em massa)
    if (body.action === "bulk_product_overrides" && Array.isArray(body.updates)) {
      await loadCloudState(true);
      setBulkProductOverrides(body.updates);
      const allOv = getAllProductOverrides();
      const cloudRes = await saveCloudStatePatch({ productOverrides: allOv });
      return res.status(200).json({
        success: true,
        count: body.updates.length,
        overrides: allOv,
        persisted_cloud: Boolean(cloudRes && cloudRes.persisted),
        updatedAt: (cloudRes && cloudRes.updatedAt) || new Date().toISOString(),
      });
    }

    // 1C. Resetar override de 1 produto (volta 100% ao catálogo original)
    if (body.action === "reset_product_override" && body.productId) {
      await loadCloudState(true);
      resetProductOverride(body.productId);
      const allOv = getAllProductOverrides();
      const cloudRes = await saveCloudStatePatch({ productOverrides: allOv });
      return res.status(200).json({
        success: true,
        overrides: allOv,
        persisted_cloud: Boolean(cloudRes && cloudRes.persisted),
      });
    }

    // 1D. Resetar todos os overrides ou restaurar toda a Lixeira
    if (body.action === "reset_all_overrides") {
      await loadCloudState(true);
      resetAllProductOverrides(Boolean(body.only_trash));
      const allOv = getAllProductOverrides();
      const cloudRes = await saveCloudStatePatch({ productOverrides: allOv });
      return res.status(200).json({
        success: true,
        overrides: allOv,
        persisted_cloud: Boolean(cloudRes && cloudRes.persisted),
      });
    }

    // 1E. Importar backup completo (config + productOverrides) para a nuvem
    if (body.action === "import_state") {
      await loadCloudState(true);
      if (body.productOverrides && typeof body.productOverrides === "object") {
        replaceAllProductOverrides(body.productOverrides);
      }
      if (body.config && typeof body.config === "object") {
        configStore = { ...configStore, ...body.config, atualizado_em: new Date().toISOString() };
      }
      const allOv = getAllProductOverrides();
      const cloudRes = await saveCloudStatePatch({ config: configStore, productOverrides: allOv });
      return res.status(200).json({
        success: true,
        config: configStore,
        overrides: allOv,
        persisted_cloud: Boolean(cloudRes && cloudRes.persisted),
      });
    }

    // 2. Upload direto via servidor para a Catbox com trava SHA-256 por Produto (sem bloqueio CORS!)
    if (body.action === "upload_catbox_base64" && body.base64 && body.productId) {
      try {
        const pid = Number(body.productId);
        const slot = String(body.slot || "criador");
        const buf = Buffer.from(String(body.base64), "base64");
        const sha256 = crypto.createHash("sha256").update(buf).digest("hex");

        configStore.catbox_hashes = configStore.catbox_hashes || {};
        if (configStore.catbox_hashes[sha256] && configStore.catbox_hashes[sha256].owner_product_id !== pid) {
          const prev = configStore.catbox_hashes[sha256];
          return res.status(409).json({
            success: false,
            conflict: true,
            error: `Conflito bloqueado! Este exato arquivo MP4 já pertence ao Produto #${prev.owner_product_id} (${prev.tagged_url}).`,
          });
        }

        const safeName = `stoneshop_prod_${pid}_${slot}_${Date.now()}.mp4`;
        const form = new FormData();
        form.append("reqtype", "fileupload");
        form.append("fileToUpload", new Blob([buf], { type: "video/mp4" }), safeName);
        const upRes = await fetch("https://catbox.moe/user/api.php", { method: "POST", body: form });
        const rawTxt = (await upRes.text()).trim();
        if (!upRes.ok || !rawTxt.startsWith("https://files.catbox.moe/")) {
          return res.status(502).json({ success: false, error: `Falha Catbox: ${rawTxt}` });
        }

        const cleanBase = rawTxt.split("#")[0].split("?")[0].trim();
        const taggedUrl = `${cleanBase}#prod=${pid}&slot=${encodeURIComponent(slot)}`;
        const lockEntry = {
          catbox_id: cleanBase.split("/").pop(),
          base_url: cleanBase,
          tagged_url: taggedUrl,
          sha256,
          owner_product_id: pid,
          slot,
          locked_at: new Date().toISOString(),
        };
        configStore.catbox_custom_locks[cleanBase] = lockEntry;
        configStore.catbox_hashes[sha256] = lockEntry;
        return res.status(200).json({ success: true, lock: lockEntry });
      } catch (upErr) {
        return res.status(500).json({ success: false, error: upErr.message });
      }
    }

    // 3. Registrar e travar vínculo de vídeo Catbox a um produto específico
    if (body.action === "register_catbox_lock" && body.baseUrl && body.productId) {
      const cleanBase = String(body.baseUrl).split("#")[0].split("?")[0].trim();
      const pid = Number(body.productId);
      const existing = configStore.catbox_custom_locks[cleanBase];
      if (existing && existing.owner_product_id !== pid) {
        return res.status(409).json({
          success: false,
          conflict: true,
          error: `Conflito bloqueado! Este vídeo (${cleanBase}) já pertence ao Produto #${existing.owner_product_id}.`,
          owner: existing,
        });
      }
      const taggedUrl = `${cleanBase}#prod=${pid}&slot=${encodeURIComponent(body.slot || 'criador')}`;
      const lockEntry = {
        base_url: cleanBase,
        tagged_url: taggedUrl,
        owner_product_id: pid,
        slot: body.slot || "criador",
        locked_at: new Date().toISOString(),
      };
      configStore.catbox_custom_locks[cleanBase] = lockEntry;
      return res.status(200).json({ success: true, lock: lockEntry });
    }

    await loadCloudState(false);
    configStore = {
      ...configStore,
      ...body,
      atualizado_em: new Date().toISOString()
    };
    const cloudRes = await saveCloudStatePatch({ config: configStore });
    return res.status(200).json({
      success: true,
      config: configStore,
      overrides: getAllProductOverrides(),
      persisted_cloud: Boolean(cloudRes && cloudRes.persisted),
    });
  }

  const cloud = await loadCloudState(false);
  if (cloud && cloud.config && typeof cloud.config === "object") {
    configStore = { ...configStore, ...cloud.config };
  }
  const pixels = await getAllPixels();
  return res.status(200).json({
    success: true,
    config: configStore,
    pixels,
    has_kv: hasKvConfigured(),
    has_cloud: hasBlobConfigured(),
    overrides: getAllProductOverrides(),
  });
};
