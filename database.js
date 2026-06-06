const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "healthy-habits-db.json");

function todayISO(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

function uid(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

function hashPassword(password, salt = crypto.randomBytes(12).toString("hex")) {
  const hash = crypto
    .pbkdf2Sync(password, salt, 100000, 32, "sha256")
    .toString("hex");
  return { salt, hash };
}

function verifyPassword(password, stored) {
  const candidate = hashPassword(password, stored.salt);
  return crypto.timingSafeEqual(Buffer.from(candidate.hash), Buffer.from(stored.hash));
}

function defaultGoals() {
  return {
    waterMl: 2500,
    exerciseMinutes: 30,
    sleepHours: 8
  };
}

function buildSeed() {
  const demoPassword = hashPassword("demo123");
  const userId = "user_demo";
  const entries = [];

  for (let index = 20; index >= 0; index -= 1) {
    const day = 20 - index;
    entries.push({
      id: uid("entry"),
      userId,
      date: todayISO(-index),
      waterMl: 1700 + ((day * 137) % 1200),
      exerciseMinutes: 12 + ((day * 9) % 48),
      exerciseType: ["Caminhada", "Musculacao", "Yoga", "Corrida"][day % 4],
      sleepHours: Number((6.2 + ((day * 0.37) % 2.4)).toFixed(1)),
      mood: ["leve", "focado", "energico", "tranquilo"][day % 4],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
  }

  return {
    meta: {
      name: "Healthy Habits DB",
      version: 1,
      createdAt: new Date().toISOString()
    },
    users: [
      {
        id: userId,
        name: "Usuario Demo",
        email: "demo@habitos.app",
        password: demoPassword,
        goals: defaultGoals(),
        createdAt: new Date().toISOString()
      }
    ],
    sessions: [],
    entries
  };
}

function ensureDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(DB_PATH)) {
    writeDatabase(buildSeed());
  }
}

function readDatabase() {
  ensureDatabase();
  return JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
}

function writeDatabase(data) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const tempPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2));
  fs.renameSync(tempPath, DB_PATH);
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    goals: user.goals || defaultGoals(),
    createdAt: user.createdAt
  };
}

function createUser({ name, email, password }) {
  const db = readDatabase();
  const normalizedEmail = String(email || "").trim().toLowerCase();

  if (db.users.some((user) => user.email === normalizedEmail)) {
    const error = new Error("E-mail ja cadastrado.");
    error.status = 409;
    throw error;
  }

  const user = {
    id: uid("user"),
    name: String(name || "").trim(),
    email: normalizedEmail,
    password: hashPassword(password),
    goals: defaultGoals(),
    createdAt: new Date().toISOString()
  };

  db.users.push(user);
  writeDatabase(db);
  return publicUser(user);
}

function createSession(userId) {
  const db = readDatabase();
  const token = crypto.randomBytes(24).toString("hex");
  const session = {
    id: uid("session"),
    token,
    userId,
    createdAt: new Date().toISOString()
  };

  db.sessions = db.sessions.filter((item) => item.userId !== userId);
  db.sessions.push(session);
  writeDatabase(db);
  return token;
}

function login({ email, password }) {
  const db = readDatabase();
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const user = db.users.find((item) => item.email === normalizedEmail);

  if (!user || !verifyPassword(password || "", user.password)) {
    const error = new Error("Credenciais invalidas.");
    error.status = 401;
    throw error;
  }

  return {
    token: createSession(user.id),
    user: publicUser(user)
  };
}

function findUserByToken(token) {
  if (!token) return null;

  const db = readDatabase();
  const session = db.sessions.find((item) => item.token === token);
  if (!session) return null;

  const user = db.users.find((item) => item.id === session.userId);
  return user ? publicUser(user) : null;
}

function upsertEntry(userId, payload) {
  const db = readDatabase();
  const date = String(payload.date || todayISO()).slice(0, 10);
  const existing = db.entries.find((item) => item.userId === userId && item.date === date);
  const normalized = {
    waterMl: Math.max(0, Number(payload.waterMl || 0)),
    exerciseMinutes: Math.max(0, Number(payload.exerciseMinutes || 0)),
    exerciseType: String(payload.exerciseType || "").trim(),
    sleepHours: Math.max(0, Number(payload.sleepHours || 0)),
    mood: String(payload.mood || "").trim()
  };

  if (existing) {
    Object.assign(existing, normalized, {
      updatedAt: new Date().toISOString()
    });
    writeDatabase(db);
    return existing;
  }

  const entry = {
    id: uid("entry"),
    userId,
    date,
    ...normalized,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  db.entries.push(entry);
  writeDatabase(db);
  return entry;
}

function deleteEntry(userId, date) {
  const db = readDatabase();
  const before = db.entries.length;
  db.entries = db.entries.filter((item) => !(item.userId === userId && item.date === date));
  writeDatabase(db);
  return before !== db.entries.length;
}

function listEntries(userId, { from, to } = {}) {
  const lower = from || "0000-01-01";
  const upper = to || "9999-12-31";

  return readDatabase()
    .entries
    .filter((item) => item.userId === userId && item.date >= lower && item.date <= upper)
    .sort((a, b) => a.date.localeCompare(b.date));
}

function updateGoals(userId, goals) {
  const db = readDatabase();
  const user = db.users.find((item) => item.id === userId);
  if (!user) {
    const error = new Error("Usuario nao encontrado.");
    error.status = 404;
    throw error;
  }

  user.goals = {
    waterMl: Math.max(1, Number(goals.waterMl || user.goals?.waterMl || 2500)),
    exerciseMinutes: Math.max(1, Number(goals.exerciseMinutes || user.goals?.exerciseMinutes || 30)),
    sleepHours: Math.max(1, Number(goals.sleepHours || user.goals?.sleepHours || 8))
  };

  writeDatabase(db);
  return publicUser(user);
}

function getSummary(userId, days = 30) {
  const db = readDatabase();
  const user = db.users.find((item) => item.id === userId);
  const goals = user?.goals || defaultGoals();
  const entries = listEntries(userId).slice(-days);
  const totals = entries.reduce(
    (acc, entry) => {
      acc.waterMl += entry.waterMl;
      acc.exerciseMinutes += entry.exerciseMinutes;
      acc.sleepHours += entry.sleepHours;
      acc.days += 1;
      return acc;
    },
    { waterMl: 0, exerciseMinutes: 0, sleepHours: 0, days: 0 }
  );

  const averages = {
    waterMl: totals.days ? Math.round(totals.waterMl / totals.days) : 0,
    exerciseMinutes: totals.days ? Math.round(totals.exerciseMinutes / totals.days) : 0,
    sleepHours: totals.days ? Number((totals.sleepHours / totals.days).toFixed(1)) : 0
  };

  const streak = [...entries]
    .reverse()
    .reduce(
      (acc, entry) => {
        if (acc.done) return acc;
        const hitAll =
          entry.waterMl >= goals.waterMl &&
          entry.exerciseMinutes >= goals.exerciseMinutes &&
          entry.sleepHours >= goals.sleepHours;
        if (!hitAll) return { ...acc, done: true };
        return { ...acc, value: acc.value + 1 };
      },
      { value: 0, done: false }
    ).value;

  return {
    goals,
    totals,
    averages,
    streak,
    entries
  };
}

module.exports = {
  createUser,
  login,
  findUserByToken,
  listEntries,
  upsertEntry,
  deleteEntry,
  updateGoals,
  getSummary,
  ensureDatabase
};
