"use strict";
const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { RUNTIMES } = require("../dist/backend/runtimes.js");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const STORE_FILE = path.join(DATA_DIR, "store.json");
const SESSION_SECRET = String(process.env.SESSION_SECRET || "zyphor-cloud-development-secret-change-me");
if (process.env.NODE_ENV === "production" && SESSION_SECRET.length < 32) throw new Error("Configure SESSION_SECRET com pelo menos 32 caracteres em produção.");
const DISCORD_CLIENT_ID = String(process.env.DISCORD_CLIENT_ID || "").trim();
const DISCORD_CLIENT_SECRET = String(process.env.DISCORD_CLIENT_SECRET || "").trim();
const DISCORD_REDIRECT_URI = String(process.env.DISCORD_REDIRECT_URI || "").trim();
const OWNER_DISCORD_ID = String(process.env.OWNER_DISCORD_ID || "1533306874513068093").trim();
const PROJECT_TYPES = new Set(["bot", "website", "web_app", "android_app", "ios_app", "desktop_app"]);
const PLANS = [
  { id: "free", name: "Free", price: 0, projectLimit: 1 },
  { id: "bronze", name: "Bronze", price: 7.9, projectLimit: 5 },
  { id: "silver", name: "Prata", price: 12.9, projectLimit: 15 },
  { id: "gold", name: "Ouro", price: 19.9, projectLimit: 30 },
  { id: "diamond", name: "Diamante", price: 29.9, projectLimit: 60 }
];

let store;
let writeQueue = Promise.resolve();
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const publicUser = user => ({ id: user.id, name: user.name, discordId: user.discordId, role: user.role, plan: user.plan, createdAt: user.createdAt });
function hashSessionToken(token) { return crypto.createHmac("sha256", SESSION_SECRET).update(token).digest("hex"); }
function safeEqual(a, b) {
  const aa = Buffer.from(String(a)); const bb = Buffer.from(String(b));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
async function save() {
  const snapshot = JSON.stringify(store, null, 2);
  writeQueue = writeQueue.catch(() => {}).then(async () => {
    const tmp = STORE_FILE + "." + crypto.randomBytes(8).toString("hex") + ".tmp";
    await fs.writeFile(tmp, snapshot, { mode: 0o600 });
    await fs.rename(tmp, STORE_FILE);
  });
  return writeQueue;
}
function readCookie(req, name) {
  const prefix = name + "=";
  const item = (req.headers.cookie || "").split(";").map(part => part.trim()).find(part => part.startsWith(prefix));
  return item ? item.slice(prefix.length) : "";
}
function clearOAuthCookie(res) {
  res.clearCookie("zyphor_oauth_state", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
}
async function init() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try { store = JSON.parse(await fs.readFile(STORE_FILE, "utf8")); }
  catch (e) {
    if (e.code !== "ENOENT") throw e;
    store = { users: [], projects: [], payments: [], audit: [] };
    await save();
  }
  for (const key of ["users", "projects", "payments", "audit", "sessions"]) if (!Array.isArray(store[key])) store[key] = [];
  store.sessions = store.sessions.filter(session => session.expiresAt > Date.now());
  await save();
}
async function makeSession(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(token);
  const expiresAt = Date.now() + 7 * 86400000;
  store.sessions = store.sessions.filter(session => session.expiresAt > Date.now());
  store.sessions.push({ tokenHash, userId, expiresAt, createdAt: now() });
  await save();
  return token;
}
function setSessionCookie(res, token) {
  res.cookie("zyphor_session", token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 86400000, path: "/" });
}
function auth(req, res, next) {
  const token = readCookie(req, "zyphor_session");
  const tokenHash = token && hashSessionToken(token);
  const session = tokenHash && store.sessions.find(item => safeEqual(item.tokenHash, tokenHash));
  if (!session || session.expiresAt < Date.now()) return res.status(401).json({ error: "Entre com sua conta Discord para continuar." });
  const user = store.users.find(u => u.id === session.userId);
  if (!user) return res.status(401).json({ error: "Sessão inválida." });
  req.user = user; req.sessionToken = token; next();
}
function owner(req, res, next) {
  if (req.user.role !== "owner" || req.user.discordId !== OWNER_DISCORD_ID) return res.status(403).json({ error: "Acesso restrito ao proprietário." });
  next();
}
function audit(actorId, action, details = {}) {
  store.audit.push({ id: id(), actorId, action, details, createdAt: now() });
  if (store.audit.length > 500) store.audit.splice(0, store.audit.length - 500);
}

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], scriptSrc: ["'self'"], imgSrc: ["'self'", "data:"], connectSrc: ["'self'"] } } }));
app.use(express.json({ limit: "32kb" }));
app.use("/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false }));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false }));
app.use(express.static(path.join(ROOT, "public")));
app.use("/api", (req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    const origin = req.get("origin");
    const fetchSite = req.get("sec-fetch-site");
    if (fetchSite === "cross-site") return res.status(403).json({ error: "Solicitação de outra origem bloqueada." });
    if (origin) {
      try { if (new URL(origin).host !== req.get("host")) return res.status(403).json({ error: "Origem da solicitação não permitida." }); }
      catch { return res.status(403).json({ error: "Cabeçalho de origem inválido." }); }
    }
  }
  next();
});

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "ZYPhor Cloud", time: now() }));
app.get("/api/plans", (_req, res) => res.json({ plans: PLANS }));
app.get("/api/runtimes", (_req, res) => res.json({ runtimes: RUNTIMES }));

app.get("/auth/discord", (req, res) => {
  if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET || !DISCORD_REDIRECT_URI) {
    return res.status(503).send("Login Discord ainda não configurado no servidor.");
  }
  const state = crypto.randomBytes(32).toString("hex");
  res.cookie("zyphor_oauth_state", state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 10 * 60 * 1000, path: "/" });
  const query = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    response_type: "code",
    redirect_uri: DISCORD_REDIRECT_URI,
    scope: "identify",
    state
  });
  res.redirect("https://discord.com/oauth2/authorize?" + query.toString());
});

app.get("/auth/discord/callback", async (req, res) => {
  const expectedState = readCookie(req, "zyphor_oauth_state");
  const receivedState = String(req.query.state || "");
  clearOAuthCookie(res);
  if (!expectedState || !receivedState || !safeEqual(expectedState, receivedState)) {
    return res.status(400).send("Não foi possível validar o login Discord. Volte ao painel e tente novamente.");
  }
  if (req.query.error || !req.query.code) return res.redirect("/app.html?login=discord_error");
  if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET || !DISCORD_REDIRECT_URI) return res.status(503).send("Login Discord ainda não configurado no servidor.");
  try {
    const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type: "authorization_code",
        code: String(req.query.code),
        redirect_uri: DISCORD_REDIRECT_URI
      })
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) throw new Error("Falha ao trocar o código OAuth.");
    const discordResponse = await fetch("https://discord.com/api/users/@me", {
      headers: { Authorization: "Bearer " + tokenData.access_token }
    });
    const discordUser = await discordResponse.json();
    if (!discordResponse.ok || !/^[0-9]{17,20}$/.test(String(discordUser.id || ""))) throw new Error("Não foi possível obter a conta Discord.");
    const discordId = String(discordUser.id);
    const name = String(discordUser.global_name || discordUser.username || "Discord User").slice(0, 60);
    let user = store.users.find(item => item.discordId === discordId);
    if (!user) {
      user = { id: id(), discordId, name, role: discordId === OWNER_DISCORD_ID ? "owner" : "user", plan: "free", createdAt: now() };
      store.users.push(user);
      audit(user.id, "account.discord_registered");
    } else {
      user.name = name;
      if (discordId === OWNER_DISCORD_ID) user.role = "owner";
    }
    await save();
    const sessionToken = await makeSession(user.id);
    setSessionCookie(res, sessionToken);
    res.redirect("/app.html");
  } catch (error) {
    console.error("Discord OAuth error:", error.message);
    res.redirect("/app.html?login=discord_error");
  }
});

app.get("/api/auth/me", auth, (req, res) => res.json({ user: publicUser(req.user) }));
app.post("/api/auth/logout", async (req, res) => {
  const token = readCookie(req, "zyphor_session");
  if (token) {
    const tokenHash = hashSessionToken(token);
    store.sessions = store.sessions.filter(session => !safeEqual(session.tokenHash, tokenHash));
    await save();
  }
  res.clearCookie("zyphor_session", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  res.json({ ok: true });
});
app.patch("/api/account/profile", auth, async (req, res) => {
  const name = String(req.body.name || "").trim().slice(0, 60);
  if (name.length < 2) return res.status(400).json({ error: "O nome precisa ter pelo menos 2 caracteres." });
  req.user.name = name;
  audit(req.user.id, "account.profile.updated");
  await save();
  res.json({ user: publicUser(req.user) });
});
app.get("/api/projects", auth, (req, res) => {
  res.json({ projects: store.projects.filter(p => p.userId === req.user.id).sort((a,b) => b.createdAt.localeCompare(a.createdAt)) });
});
app.post("/api/projects", auth, async (req, res) => {
  const name = String(req.body.name || "").trim().slice(0, 70);
  const type = String(req.body.type || "");
  if (name.length < 2 || !PROJECT_TYPES.has(type)) return res.status(400).json({ error: "Nome ou tipo de projeto inválido." });
  const plan = PLANS.find(p => p.id === req.user.plan) || PLANS[0];
  const count = store.projects.filter(p => p.userId === req.user.id).length;
  if (count >= plan.projectLimit) return res.status(403).json({ error: "Limite do seu plano atingido." });
  const project = { id: id(), userId: req.user.id, name, type, status: "draft", createdAt: now(), updatedAt: now() };
  store.projects.push(project); audit(req.user.id, "project.created", { projectId: project.id, type }); await save();
  res.status(201).json({ project });
});
app.delete("/api/projects/:projectId", auth, async (req, res) => {
  const index = store.projects.findIndex(p => p.id === req.params.projectId && p.userId === req.user.id);
  if (index < 0) return res.status(404).json({ error: "Projeto não encontrado." });
  store.projects.splice(index, 1); audit(req.user.id, "project.deleted", { projectId: req.params.projectId }); await save();
  res.json({ ok: true });
});
app.get("/api/owner/overview", auth, owner, (_req, res) => {
  res.json({ users: store.users.map(publicUser), projects: store.projects.length, payments: store.payments.length, audit: store.audit.slice(-50).reverse() });
});
app.patch("/api/owner/users/:userId/plan", auth, owner, async (req, res) => {
  const user = store.users.find(u => u.id === req.params.userId);
  const plan = PLANS.find(p => p.id === req.body.plan);
  if (!user || !plan) return res.status(400).json({ error: "Usuário ou plano inválido." });
  user.plan = plan.id; audit(req.user.id, "owner.plan.changed", { userId: user.id, plan: plan.id }); await save();
  res.json({ user: publicUser(user) });
});
app.post("/api/payments/checkout", auth, rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false }), (_req, res) => {
  res.status(503).json({ error: "Checkout Pix temporariamente indisponível: integração WyviPay ainda não foi configurada e validada." });
});
app.post("/api/webhooks/wyvipay", rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false }), (_req, res) => {
  res.status(503).json({ error: "Webhook desativado até implementar a validação oficial da assinatura WyviPay." });
});
app.use("/api", (_req, res) => res.status(404).json({ error: "Rota da API não encontrada." }));
app.use((err, _req, res, _next) => {
  if (res.headersSent) return;
  const status = err.status === 400 ? 400 : 500;
  res.status(status).json({ error: status === 400 ? "JSON inválido na solicitação." : "Erro interno do servidor." });
});
app.get("*", (_req, res) => res.sendFile(path.join(ROOT, "public", "index.html")));

init().then(() => app.listen(PORT, () => console.log("ZYPhor Cloud listening on " + PORT))).catch(err => { console.error(err); process.exit(1); });
