"use strict";
const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const STORE_FILE = path.join(DATA_DIR, "store.json");
const SESSION_SECRET = String(process.env.SESSION_SECRET || "zyphor-cloud-development-secret-change-me");
if (process.env.NODE_ENV === "production" && SESSION_SECRET.length < 32) throw new Error("Configure SESSION_SECRET com pelo menos 32 caracteres em produção.");
const OWNER_EMAIL = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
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
const cleanEmail = value => String(value || "").trim().toLowerCase();
const publicUser = user => ({ id: user.id, name: user.name, email: user.email, role: user.role, plan: user.plan, createdAt: user.createdAt });
function hashSessionToken(token) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(token).digest("hex");
}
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
function auth(req, res, next) {
  const token = readCookie(req, "zyphor_session");
  const tokenHash = token && hashSessionToken(token);
  const session = tokenHash && store.sessions.find(item => safeEqual(item.tokenHash, tokenHash));
  if (!session || session.expiresAt < Date.now()) {
    return res.status(401).json({ error: "Faça login para continuar." });
  }
  const user = store.users.find(u => u.id === session.userId);
  if (!user) return res.status(401).json({ error: "Sessão inválida." });
  req.user = user; req.sessionToken = token; next();
}
function owner(req, res, next) {
  if (req.user.role !== "owner") return res.status(403).json({ error: "Acesso restrito ao proprietário." });
  next();
}
function audit(actorId, action, details = {}) {
  store.audit.push({ id: id(), actorId, action, details, createdAt: now() });
  if (store.audit.length > 500) store.audit.splice(0, store.audit.length - 500);
}

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], scriptSrc: ["'self'"], imgSrc: ["'self'", "data:"], connectSrc: ["'self'"] } } }));
app.use(express.json({ limit: "32kb" }));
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
app.post("/api/auth/register", async (req, res) => {
  const name = String(req.body.name || "").trim().slice(0, 60);
  const email = cleanEmail(req.body.email);
  const password = String(req.body.password || "");
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10 || password.length > 200) {
    return res.status(400).json({ error: "Informe nome, e-mail válido e senha com pelo menos 10 caracteres." });
  }
  if (store.users.some(u => u.email === email)) return res.status(409).json({ error: "Este e-mail já está cadastrado." });
  const salt = crypto.randomBytes(16);
  const hash = await new Promise((resolve, reject) => crypto.scrypt(password, salt, 64, (e, key) => e ? reject(e) : resolve(key)));
  const isOwner = Boolean(OWNER_EMAIL) && email === OWNER_EMAIL;
  const user = { id: id(), name, email, salt: salt.toString("hex"), passwordHash: hash.toString("hex"), role: isOwner ? "owner" : "user", plan: "free", createdAt: now() };
  store.users.push(user); audit(user.id, "account.registered"); await save();
  const token = await makeSession(user.id);
  res.cookie("zyphor_session", token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 86400000, path: "/" });
  res.status(201).json({ user: publicUser(user) });
});
app.post("/api/auth/login", async (req, res) => {
  const email = cleanEmail(req.body.email); const password = String(req.body.password || "");
  const user = store.users.find(u => u.email === email);
  if (!user) return res.status(401).json({ error: "E-mail ou senha incorretos." });
  const hash = await new Promise((resolve, reject) => crypto.scrypt(password, Buffer.from(user.salt, "hex"), 64, (e, key) => e ? reject(e) : resolve(key)));
  if (!safeEqual(hash.toString("hex"), user.passwordHash)) return res.status(401).json({ error: "E-mail ou senha incorretos." });
  const token = await makeSession(user.id);
  res.cookie("zyphor_session", token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 86400000, path: "/" });
  res.json({ user: publicUser(user) });
});
app.get("/api/auth/me", auth, (req, res) => res.json({ user: publicUser(req.user) }));
app.post("/api/auth/logout", async (req, res) => {
  const token = readCookie(req, "zyphor_session");
  if (token) {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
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
