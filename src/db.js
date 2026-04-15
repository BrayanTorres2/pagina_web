import crypto from "node:crypto";
import pg from "pg";
import { menuSeed } from "./data/menu.js";
import { rewardCatalog } from "./data/rewards.js";

const { Pool } = pg;
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required");
}

export const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : false
});

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, expectedHash] = storedHash.split(":");
  const currentHash = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(currentHash, "hex"), Buffer.from(expectedHash, "hex"));
}

export function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    pointsBalance: user.points_balance,
    createdAt: user.created_at
  };
}

export async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'client')),
      password_hash TEXT NOT NULL,
      points_balance INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id UUID PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      category TEXT NOT NULL,
      image_url TEXT NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS reward_redemptions (
      id UUID PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reward_id TEXT NOT NULL,
      reward_name TEXT NOT NULL,
      reward_type TEXT NOT NULL,
      reward_value INTEGER NOT NULL,
      points_cost INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'applied', 'cancelled')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS orders (
      id UUID PRIMARY KEY,
      order_number TEXT NOT NULL UNIQUE,
      invoice_number TEXT NOT NULL UNIQUE,
      cufe TEXT NOT NULL,
      user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'Pendiente',
      subtotal_cents INTEGER NOT NULL,
      discount_cents INTEGER NOT NULL DEFAULT 0,
      delivery_fee_cents INTEGER NOT NULL,
      total_cents INTEGER NOT NULL,
      points_earned INTEGER NOT NULL DEFAULT 0,
      reward_redemption_id UUID REFERENCES reward_redemptions(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id UUID PRIMARY KEY,
      order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id UUID REFERENCES menu_items(id) ON DELETE SET NULL,
      item_name TEXT NOT NULL,
      item_category TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price_cents INTEGER NOT NULL,
      total_price_cents INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reservations (
      id UUID PRIMARY KEY,
      reservation_number TEXT NOT NULL UNIQUE,
      user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      reservation_date DATE NOT NULL,
      reservation_time TIME NOT NULL,
      guest_count INTEGER NOT NULL,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'Confirmada',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export async function seedData() {
  const existingUsers = await pool.query("SELECT COUNT(*)::int AS count FROM users");
  if (existingUsers.rows[0].count === 0) {
    await pool.query(
      `INSERT INTO users (id, name, email, phone, role, password_hash, points_balance)
       VALUES
       ($1, $2, $3, $4, $5, $6, $7),
       ($8, $9, $10, $11, $12, $13, $14)`,
      [
        crypto.randomUUID(),
        "Administrador",
        "admin@corazonroto.com",
        "+57 300 123 4567",
        "admin",
        hashPassword("admin123"),
        0,
        crypto.randomUUID(),
        "Cliente Demo",
        "cliente@demo.com",
        "+57 310 987 6543",
        "client",
        hashPassword("cliente123"),
        416
      ]
    );
  }

  const existingMenu = await pool.query("SELECT COUNT(*)::int AS count FROM menu_items");
  if (existingMenu.rows[0].count === 0) {
    for (const item of menuSeed) {
      await pool.query(
        `INSERT INTO menu_items (id, name, description, price_cents, category, image_url)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [crypto.randomUUID(), item.name, item.description, item.price_cents, item.category, item.image_url]
      );
    }
  }
}

export async function validateUser(email, password) {
  const result = await pool.query("SELECT * FROM users WHERE email = $1", [email.toLowerCase()]);
  const user = result.rows[0];
  if (!user || !verifyPassword(password, user.password_hash)) {
    return null;
  }
  return sanitizeUser(user);
}

export async function createSession(userId) {
  const token = crypto.randomBytes(48).toString("hex");
  await pool.query(
    "INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '7 days')",
    [token, userId]
  );
  return token;
}

export async function removeSession(token) {
  await pool.query("DELETE FROM sessions WHERE token = $1", [token]);
}

export async function getUserBySession(token) {
  if (!token) {
    return null;
  }
  const result = await pool.query(
    `SELECT u.*
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = $1
       AND s.expires_at > NOW()`,
    [token]
  );
  return result.rows[0] ? sanitizeUser(result.rows[0]) : null;
}

export async function listMenu() {
  const result = await pool.query(
    "SELECT id, name, description, price_cents, category, image_url FROM menu_items WHERE is_active = TRUE ORDER BY category, name"
  );
  return result.rows;
}

export async function listRewards() {
  return rewardCatalog;
}

export async function getAvailableRedemptions(userId) {
  const result = await pool.query(
    `SELECT id, reward_name, reward_type, reward_value, created_at
     FROM reward_redemptions
     WHERE user_id = $1 AND status = 'available'
     ORDER BY created_at DESC`,
    [userId]
  );
  return result.rows;
}

export async function redeemReward(userId, rewardId) {
  const reward = rewardCatalog.find((item) => item.id === rewardId);
  if (!reward) {
    throw new Error("Recompensa invalida");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const userResult = await client.query("SELECT points_balance FROM users WHERE id = $1 FOR UPDATE", [userId]);
    const user = userResult.rows[0];
    if (!user) {
      throw new Error("Usuario no encontrado");
    }
    if (user.points_balance < reward.points_cost) {
      throw new Error("Puntos insuficientes");
    }

    const redemptionId = crypto.randomUUID();
    await client.query("UPDATE users SET points_balance = points_balance - $1 WHERE id = $2", [
      reward.points_cost,
      userId
    ]);
    await client.query(
      `INSERT INTO reward_redemptions
       (id, user_id, reward_id, reward_name, reward_type, reward_value, points_cost)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        redemptionId,
        userId,
        reward.id,
        reward.name,
        reward.reward_type,
        reward.reward_value,
        reward.points_cost
      ]
    );
    await client.query("COMMIT");
    return { id: redemptionId, ...reward };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

function calculateRewardDiscount(items, reward) {
  if (!reward) {
    return 0;
  }

  if (reward.reward_type === "discount") {
    const subtotal = items.reduce((sum, item) => sum + item.total_price_cents, 0);
    return Math.round(subtotal * (reward.reward_value / 100));
  }

  const category = reward.reward_type === "free_dessert" ? "Postres" : "Principales";
  const candidate = items.filter((item) => item.category === category).sort((a, b) => b.price_cents - a.price_cents)[0];
  return candidate ? candidate.price_cents : 0;
}

export async function createOrder(payload, authUser) {
  const { customerName, phone, address, notes, items, rewardRedemptionId } = payload;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("El pedido no tiene productos");
  }

  const ids = items.map((item) => item.menuItemId);
  const menuResult = await pool.query(
    "SELECT id, name, category, price_cents FROM menu_items WHERE id = ANY($1::uuid[]) AND is_active = TRUE",
    [ids]
  );
  const menuMap = new Map(menuResult.rows.map((row) => [row.id, row]));

  const enrichedItems = items.map((item) => {
    const menuItem = menuMap.get(item.menuItemId);
    if (!menuItem) {
      throw new Error("Uno de los productos no existe");
    }
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error("Cantidad invalida");
    }
    return {
      menu_item_id: menuItem.id,
      name: menuItem.name,
      category: menuItem.category,
      quantity,
      price_cents: menuItem.price_cents,
      total_price_cents: menuItem.price_cents * quantity
    };
  });

  const subtotalCents = enrichedItems.reduce((sum, item) => sum + item.total_price_cents, 0);
  let reward = null;
  if (rewardRedemptionId && authUser?.role === "client") {
    const rewardResult = await pool.query(
      `SELECT * FROM reward_redemptions
       WHERE id = $1 AND user_id = $2 AND status = 'available'`,
      [rewardRedemptionId, authUser.id]
    );
    reward = rewardResult.rows[0] || null;
  }

  const discountCents = calculateRewardDiscount(enrichedItems, reward);
  const discountedSubtotal = Math.max(subtotalCents - discountCents, 0);
  const deliveryFeeCents = discountedSubtotal >= 20000000 ? 0 : 2400000;
  const totalCents = discountedSubtotal + deliveryFeeCents;
  const pointsEarned = authUser?.role === "client" ? Math.floor(totalCents / 1000000) : 0;
  const sequence = Date.now().toString().slice(-8);
  const orderId = crypto.randomUUID();
  const orderNumber = `CR-${sequence}`;
  const invoiceNumber = `INV-${sequence}`;
  const cufe = crypto.createHash("sha256").update(`${invoiceNumber}:${customerName}:${totalCents}`).digest("hex").toUpperCase();

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO orders
       (id, order_number, invoice_number, cufe, user_id, customer_name, customer_phone, delivery_address, notes,
        subtotal_cents, discount_cents, delivery_fee_cents, total_cents, points_earned, reward_redemption_id)
       VALUES
       ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [
        orderId,
        orderNumber,
        invoiceNumber,
        cufe,
        authUser?.id || null,
        customerName,
        phone,
        address,
        notes || "",
        subtotalCents,
        discountCents,
        deliveryFeeCents,
        totalCents,
        pointsEarned,
        reward ? reward.id : null
      ]
    );

    for (const item of enrichedItems) {
      await client.query(
        `INSERT INTO order_items
         (id, order_id, menu_item_id, item_name, item_category, quantity, unit_price_cents, total_price_cents)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          crypto.randomUUID(),
          orderId,
          item.menu_item_id,
          item.name,
          item.category,
          item.quantity,
          item.price_cents,
          item.total_price_cents
        ]
      );
    }

    if (reward) {
      await client.query("UPDATE reward_redemptions SET status = 'applied' WHERE id = $1", [reward.id]);
    }
    if (authUser?.role === "client" && pointsEarned > 0) {
      await client.query("UPDATE users SET points_balance = points_balance + $1 WHERE id = $2", [pointsEarned, authUser.id]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  return {
    orderId,
    orderNumber,
    invoiceNumber,
    cufe,
    subtotalCents,
    discountCents,
    deliveryFeeCents,
    totalCents,
    pointsEarned
  };
}

export async function createReservation(payload, authUser) {
  const reservationDate = new Date(`${payload.date}T${payload.time}:00`);
  if (Number.isNaN(reservationDate.valueOf()) || reservationDate <= new Date()) {
    throw new Error("La reserva debe ser futura");
  }

  const id = crypto.randomUUID();
  const reservationNumber = `R-${Date.now().toString().slice(-6)}`;
  await pool.query(
    `INSERT INTO reservations
     (id, reservation_number, user_id, full_name, phone, email, reservation_date, reservation_time, guest_count, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      id,
      reservationNumber,
      authUser?.id || null,
      payload.name,
      payload.phone,
      payload.email,
      payload.date,
      payload.time,
      Number(payload.guests),
      payload.notes || ""
    ]
  );
  return { id, reservationNumber };
}

export async function getClientProfile(userId) {
  const userResult = await pool.query(
    "SELECT id, name, email, phone, role, points_balance, created_at FROM users WHERE id = $1",
    [userId]
  );
  const ordersResult = await pool.query(
    `SELECT id, order_number, invoice_number, status, total_cents, points_earned, created_at
     FROM orders
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 10`,
    [userId]
  );
  const reservationsResult = await pool.query(
    `SELECT id, reservation_number, reservation_date, reservation_time, guest_count, status
     FROM reservations
     WHERE user_id = $1
     ORDER BY reservation_date DESC, reservation_time DESC
     LIMIT 10`,
    [userId]
  );
  const redemptionsResult = await pool.query(
    `SELECT id, reward_name, reward_type, status, created_at
     FROM reward_redemptions
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 10`,
    [userId]
  );

  return {
    user: userResult.rows[0],
    orders: ordersResult.rows,
    reservations: reservationsResult.rows,
    redemptions: redemptionsResult.rows,
    rewards: rewardCatalog
  };
}

export async function getAdminDashboard() {
  const salesResult = await pool.query(
    `SELECT COUNT(*)::int AS orders_count, COALESCE(SUM(total_cents), 0)::bigint AS sales_total
     FROM orders
     WHERE created_at::date = CURRENT_DATE`
  );
  const reservationsResult = await pool.query(
    "SELECT COUNT(*)::int AS reservations_count FROM reservations WHERE reservation_date = CURRENT_DATE"
  );
  const clientsResult = await pool.query("SELECT COUNT(*)::int AS clients_count FROM users WHERE role = 'client'");
  const recentOrdersResult = await pool.query(
    `SELECT order_number, customer_name, status, total_cents, created_at
     FROM orders
     ORDER BY created_at DESC
     LIMIT 8`
  );
  const upcomingReservationsResult = await pool.query(
    `SELECT reservation_number, full_name, guest_count, reservation_date, reservation_time, status
     FROM reservations
     ORDER BY reservation_date ASC, reservation_time ASC
     LIMIT 8`
  );

  return {
    metrics: {
      ordersToday: salesResult.rows[0].orders_count,
      salesTodayCents: Number(salesResult.rows[0].sales_total),
      reservationsToday: reservationsResult.rows[0].reservations_count,
      clients: clientsResult.rows[0].clients_count
    },
    recentOrders: recentOrdersResult.rows,
    upcomingReservations: upcomingReservationsResult.rows
  };
}
