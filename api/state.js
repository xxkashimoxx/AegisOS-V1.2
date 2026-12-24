import { put, get } from "@vercel/blob";
import { createHash, randomUUID, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const PATH = "aegis-state.json";
const clean = (v, max = 120) => String(v ?? "").trim().slice(0, max);
const num = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; };
const hash = s => createHash("sha256").update(String(s)).digest("hex");
const PLATFORMS = ["Meta Ads", "Google Ads", "TikTok Ads", "Outra"];
const GOALS = ["Conversas no WhatsApp", "Vendas", "Leads", "Visitas ao site", "Seguidores"];

async function loadState() {
  try {
    const r = await get(PATH, { access: "private", useCache: false });
    if (!r || !r.stream) return { users: [] };
    const s = JSON.parse(await new Response(r.stream).text());
    return { users: s.users || [] };
  } catch { return { users: [] }; }
}
async function saveState(s) {
  await put(PATH, JSON.stringify(s), { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 0 });
}
function passHash(password, salt) { return scryptSync(String(password), salt, 32).toString("hex"); }
function pubUser(u) {
  return { id: u.id, name: u.name, contact: u.contact, plan: u.plan, createdAt: u.createdAt,
    projects: u.projects, pilotRequested: !!u.pilotRequested };
}
function byToken(state, token) {
  if (!token) return null;
  const h = hash(token);
  return state.users.find(u => (u.sessions || []).some(s => s.hash === h && s.exp > Date.now())) || null;
}
function newSession(u) {
  const token = randomBytes(32).toString("hex");
  u.sessions = (u.sessions || []).filter(s => s.exp > Date.now()).slice(-4);
  u.sessions.push({ hash: hash(token), exp: Date.now() + 30 * 24 * 3600 * 1000 });
  return token;
}
function readingsThisMonth(u) {
  const now = new Date(); let n = 0;
  for (const p of u.projects) for (const c of p.campaigns) for (const r of c.readings) {
    const d = new Date(r.date); if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) n++;
  }
  return n;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const { action } = body;
  const state = await loadState();
  const fail = (code, msg) => res.status(code).json({ error: msg });
  let dirty = false, token = null, me = byToken(state, body.token);

  try {
    if (action === "signup") {
      const name = clean(body.name, 60), contact = clean(body.contact, 80).toLowerCase();
      const password = String(body.password || "");
      const projectName = clean(body.projectName, 80);
      if (!name || !contact || !projectName) return fail(400, "preenche nome, contato e nome do projeto");
      if (password.length < 6) return fail(400, "senha com pelo menos 6 caracteres");
      if (state.users.some(u => u.contact === contact)) return fail(409, "já existe conta com esse contato — entra com tua senha");
      const salt = randomBytes(16).toString("hex");
      const u = { id: randomUUID(), name, contact, salt, pass: passHash(password, salt), plan: "free",
        createdAt: Date.now(), sessions: [], pilotRequested: false,
        projects: [{ id: randomUUID(), name: projectName,
          platform: PLATFORMS.includes(body.platform) ? body.platform : "Meta Ads",
          goal: GOALS.includes(body.goal) ? body.goal : "Conversas no WhatsApp",
          campaigns: [] }] };
      state.users.push(u); me = u; token = newSession(u); dirty = true;
    }
    else if (action === "login") {
      const contact = clean(body.contact, 80).toLowerCase();
      const u = state.users.find(x => x.contact === contact);
      if (!u) return fail(401, "conta não encontrada");
      const a = Buffer.from(passHash(body.password || "", u.salt), "hex");
      const b = Buffer.from(u.pass, "hex");
      if (a.length !== b.length || !timingSafeEqual(a, b)) return fail(401, "senha incorreta");
      me = u; token = newSession(u); dirty = true;
    }
    else if (!me && action !== "ping") return fail(401, "entra na tua conta primeiro");
    else if (action === "logout") { me.sessions = me.sessions.filter(s => s.hash !== hash(body.token)); dirty = true; me = null; }
    else if (action === "addProject") {
      if (me.plan === "free" && me.projects.length >= 1) return fail(403, "Free inclui 1 projeto — SuperUser libera ilimitado");
      const name = clean(body.name, 80); if (!name) return fail(400, "nome do projeto é obrigatório");
      me.projects.push({ id: randomUUID(), name,
        platform: PLATFORMS.includes(body.platform) ? body.platform : "Meta Ads",
        goal: GOALS.includes(body.goal) ? body.goal : "Conversas no WhatsApp", campaigns: [] });
      dirty = true;
    }
    else if (action === "addCampaign") {
      const p = me.projects.find(x => x.id === body.projectId);
      if (!p) return fail(404, "projeto não encontrado");
      if (me.plan === "free" && p.campaigns.length >= 3) return fail(403, "Free inclui até 3 campanhas por projeto — SuperUser libera ilimitado");
      const name = clean(body.name, 100); if (!name) return fail(400, "nome da campanha é obrigatório");
      p.campaigns.push({ id: randomUUID(), name, platform: PLATFORMS.includes(body.platform) ? body.platform : p.platform,
        dailyBudget: num(body.dailyBudget), cap: num(body.cap), days: Math.min(90, Math.max(1, Math.round(num(body.days) || 7))),
        status: "rascunho", createdAt: Date.now(), readings: [] });
      dirty = true;
    }
    else if (action === "setCampaignStatus") {
      let found = null;
      for (const p of me.projects) { const c = p.campaigns.find(x => x.id === body.campaignId); if (c) found = c; }
      if (!found) return fail(404, "campanha não encontrada");
      if (!["rascunho", "ativa", "pausada", "encerrada"].includes(body.status)) return fail(400, "status inválido");
      found.status = body.status; dirty = true;
    }
    else if (action === "addReading") {
      let found = null;
      for (const p of me.projects) { const c = p.campaigns.find(x => x.id === body.campaignId); if (c) found = c; }
      if (!found) return fail(404, "campanha não encontrada");
      if (me.plan === "free" && readingsThisMonth(me) >= 30) return fail(403, "Free inclui 30 leituras por mês — SuperUser libera ilimitado");
      found.readings.push({ id: randomUUID(), date: clean(body.date, 10) || new Date().toISOString().slice(0, 10),
        spend: num(body.spend), impressions: num(body.impressions), clicks: num(body.clicks),
        conversations: num(body.conversations), conversions: num(body.conversions) });
      dirty = true;
    }
    else if (action === "requestPilot") { me.pilotRequested = true; dirty = true; }
    else if (action === "deleteAccount") {
      state.users = state.users.filter(u => u.id !== me.id); dirty = true; me = null;
    }
    else if (action !== "load" && action !== "ping") return fail(400, "ação desconhecida");

    if (dirty) await saveState(state);
    return res.status(200).json({ ok: true, token, user: me ? pubUser(me) : null,
      usage: me ? { readingsThisMonth: readingsThisMonth(me) } : null });
  } catch (e) {
    return res.status(500).json({ error: "erro no servidor", detail: String(e && e.message || e).slice(0, 200) });
  }
}
