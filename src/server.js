import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import {
  createOrder,
  createReservation,
  createSession,
  ensureSchema,
  getAdminDashboard,
  getAvailableRedemptions,
  getClientProfile,
  getUserBySession,
  listMenu,
  listRewards,
  redeemReward,
  removeSession,
  seedData,
  validateUser
} from "./db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, "..", "public");
const app = express();
const port = Number(process.env.PORT || 8080);

app.use(express.json());
app.use(express.static(publicDir));

function parseCookies(cookieHeader = "") {
  return cookieHeader
    .split(";")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .reduce((acc, item) => {
      const index = item.indexOf("=");
      if (index > 0) {
        acc[item.slice(0, index)] = decodeURIComponent(item.slice(index + 1));
      }
      return acc;
    }, {});
}

app.use(async (req, _res, next) => {
  const cookies = parseCookies(req.headers.cookie);
  req.authUser = await getUserBySession(cookies.cr_session);
  next();
});

function requireAuth(req, res, next) {
  if (!req.authUser) {
    return res.status(401).json({ error: "Debes iniciar sesion" });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.authUser || req.authUser.role !== "admin") {
    return res.status(403).json({ error: "Acceso restringido" });
  }
  next();
}

function setSessionCookie(res, token) {
  const parts = [
    `cr_session=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=604800"
  ];
  if (process.env.NODE_ENV === "production") {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", "cr_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
}

function sendError(res, error, status = 400) {
  res.status(status).json({ error: error.message || "Error inesperado" });
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, now: new Date().toISOString() });
});

app.get("/api/bootstrap", async (req, res) => {
  const [menu, rewards, availableRedemptions] = await Promise.all([
    listMenu(),
    listRewards(),
    req.authUser?.role === "client" ? getAvailableRedemptions(req.authUser.id) : Promise.resolve([])
  ]);
  res.json({
    appName: "Corazon Roto",
    menu,
    rewards,
    authUser: req.authUser || null,
    availableRedemptions
  });
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const user = await validateUser(email || "", password || "");
    if (!user) {
      return res.status(401).json({ error: "Credenciales invalidas" });
    }
    const token = await createSession(user.id);
    setSessionCookie(res, token);
    res.json({ user });
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/auth/logout", async (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies.cr_session) {
    await removeSession(cookies.cr_session);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post("/api/orders", async (req, res) => {
  try {
    const result = await createOrder(req.body || {}, req.authUser || null);
    res.status(201).json(result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/reservations", async (req, res) => {
  try {
    const result = await createReservation(req.body || {}, req.authUser || null);
    res.status(201).json(result);
  } catch (error) {
    sendError(res, error);
  }
});

app.post("/api/rewards/redeem", requireAuth, async (req, res) => {
  try {
    if (req.authUser.role !== "client") {
      return res.status(403).json({ error: "Solo clientes pueden redimir puntos" });
    }
    const result = await redeemReward(req.authUser.id, req.body?.rewardId);
    res.status(201).json(result);
  } catch (error) {
    sendError(res, error);
  }
});

app.get("/api/profile/client", requireAuth, async (req, res) => {
  if (req.authUser.role !== "client") {
    return res.status(403).json({ error: "Perfil de cliente no disponible" });
  }
  const profile = await getClientProfile(req.authUser.id);
  profile.availableRedemptions = await getAvailableRedemptions(req.authUser.id);
  res.json(profile);
});

app.get("/api/admin/dashboard", requireAdmin, async (_req, res) => {
  const result = await getAdminDashboard();
  res.json(result);
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

async function bootstrap() {
  if (process.env.AUTO_MIGRATE === "true") {
    await ensureSchema();
  }
  if (process.env.SEED_SAMPLE_DATA === "true") {
    await seedData();
  }
  app.listen(port, () => {
    console.log(`Corazon Roto escuchando en puerto ${port}`);
  });
}

bootstrap().catch((error) => {
  console.error(`Startup failure ${crypto.randomUUID()}`, error);
  process.exit(1);
});
