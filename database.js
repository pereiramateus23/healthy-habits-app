// database.js
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
// Define o diretório e caminho do arquivo para armazenar os dados do banco de dados
const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "healthy-habits-db.json");
// Função auxiliar para obter a data atual em formato ISO, com um deslocamento opcional de dias
function todayISO(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}
// Função para gerar um ID único com um prefixo específico, usando bytes aleatórios convertidos para hexadecimal
function uid(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}
// Função para hash de senha usando PBKDF2, com um salt gerado aleatoriamente se não for fornecido
function hashPassword(password, salt = crypto.randomBytes(12).toString("hex")) {
  const hash = crypto
    .pbkdf2Sync(password, salt, 100000, 32, "sha256")
    .toString("hex");
  return { salt, hash };
}
// Função para verificar se a senha fornecida corresponde ao hash armazenado, usando comparação segura de tempo
function verifyPassword(password, stored) {
  const candidate = hashPassword(password, stored.salt);
  return crypto.timingSafeEqual(Buffer.from(candidate.hash), Buffer.from(stored.hash));
}
// Função para retornar os objetivos padrão de água, exercício e sono
function defaultGoals() {
  return {
    waterMl: 2500,
    exerciseMinutes: 30,
    sleepHours: 8
  };
}
// Função para construir os dados iniciais do banco de dados, incluindo um usuário demo e entradas de hábitos para os últimos 20 dias
function buildSeed() {
  const demoPassword = hashPassword("demo123");
  const userId = "user_demo";
  const entries = [];
  // Gera entradas de hábitos para os últimos 20 dias, com valores variáveis para água, exercício, sono e humor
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
  // Função para garantir que o diretório de dados e o arquivo do banco de dados existam, criando-os com os dados iniciais se necessário
function ensureDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(DB_PATH)) {
    writeDatabase(buildSeed());
  }
}
// Função para ler os dados do banco de dados a partir do arquivo JSON, garantindo que o banco de dados exista antes de ler
function readDatabase() {
  ensureDatabase();
  return JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
}
//
function writeDatabase(data) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const tempPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2));
  fs.renameSync(tempPath, DB_PATH);
}
  // Função para retornar uma representação pública do usuário, excluindo informações sensíveis como a senha e incluindo os objetivos e data de criação
function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    goals: user.goals || defaultGoals(),
    createdAt: user.createdAt
  };
}
// Função para criar um novo usuário, verificando se o e-mail já está cadastrado, hash da senha e adicionando o usuário ao banco de dados
function createUser({ name, email, password }) {
  const db = readDatabase();
  const normalizedEmail = String(email || "").trim().toLowerCase();

  if (db.users.some((user) => user.email === normalizedEmail)) {
    const error = new Error("E-mail ja cadastrado.");
    error.status = 409;
    throw error;
  }
  // Cria um novo usuário com um ID único, nome, e-mail normalizado, senha hash, objetivos padrão e data de criação, e adiciona ao banco de dados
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
// Função para criar uma nova sessão para um usuário, gerando um token aleatório, removendo sessões anteriores do mesmo usuário e adicionando a nova sessão ao banco de dados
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
// Função para autenticar um usuário, verificando se o e-mail existe e se a senha corresponde ao hash armazenado, e retornando um token de sessão e os dados públicos do usuário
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
// Função para encontrar um usuário com base em um token de sessão, verificando se o token é válido e retornando os dados públicos do usuário associado
function findUserByToken(token) {
  if (!token) return null;

  const db = readDatabase();
  const session = db.sessions.find((item) => item.token === token);
  if (!session) return null;

  const user = db.users.find((item) => item.id === session.userId);
  return user ? publicUser(user) : null;
}
// Função para criar ou atualizar uma entrada de hábitos para um usuário em uma data específica, normalizando os valores e atualizando o banco de dados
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
  // Cria uma nova entrada com um ID único, associada ao usuário e data, incluindo os valores normalizados e datas de criação e atualização, e adiciona ao banco de dados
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
  // Função para deletar uma entrada de hábitos para um usuário em uma data específica, removendo do banco de dados e retornando se a operação foi bem-sucedida
function deleteEntry(userId, date) {
  const db = readDatabase();
  const before = db.entries.length;
  db.entries = db.entries.filter((item) => !(item.userId === userId && item.date === date));
  writeDatabase(db);
  return before !== db.entries.length;
}
// Função para listar as entradas de hábitos de um usuário, com opções de filtro por intervalo de datas, ordenando por data
function listEntries(userId, { from, to } = {}) {
  const lower = from || "0000-01-01";
  const upper = to || "9999-12-31";

  return readDatabase()
    .entries
    .filter((item) => item.userId === userId && item.date >= lower && item.date <= upper)
    .sort((a, b) => a.date.localeCompare(b.date));
}
// Função para atualizar os objetivos de um usuário, verificando se o usuário existe, normalizando os valores e atualizando o banco de dados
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
// Função para obter um resumo dos hábitos de um usuário nos últimos dias, incluindo os objetivos, totais, médias, sequência de dias com metas atingidas e as entradas correspondentes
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
  // Calcula as médias diárias para água, exercício e sono, dividindo os totais pelo número de dias, e arredondando os valores para facilitar a leitura
  const averages = {
    waterMl: totals.days ? Math.round(totals.waterMl / totals.days) : 0,
    exerciseMinutes: totals.days ? Math.round(totals.exerciseMinutes / totals.days) : 0,
    sleepHours: totals.days ? Number((totals.sleepHours / totals.days).toFixed(1)) : 0
  };
  // Calcula a sequência de dias consecutivos, começando do mais recente, em que o usuário atingiu ou superou os objetivos definidos, parando quando encontrar um dia que não atendeu a todos os objetivos
  const streak = [...entries]
    .reverse()
    .reduce(
      (acc, entry) => {
        if (acc.done) return acc;
        const hitAll = entry.waterMl >= goals.waterMl &&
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
