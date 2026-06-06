const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");
const db = require("./database");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": type.startsWith("application/json") ? "no-store" : "public, max-age=3600"
  });

  if (type.startsWith("application/json")) {
    res.end(JSON.stringify(body));
    return;
  }

  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Payload muito grande."));
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch (error) {
        error.status = 400;
        error.message = "JSON invalido.";
        reject(error);
      }
    });
  });
}

function getToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return "";
  return header.slice("Bearer ".length).trim();
}

function requireUser(req) {
  const user = db.findUserByToken(getToken(req));
  if (!user) {
    const error = new Error("Sessao expirada ou inexistente.");
    error.status = 401;
    throw error;
  }
  return user;
}

function validateUserPayload(payload, isRegister = false) {
  if (isRegister && !String(payload.name || "").trim()) {
    const error = new Error("Informe seu nome.");
    error.status = 400;
    throw error;
  }

  if (!String(payload.email || "").includes("@")) {
    const error = new Error("Informe um e-mail valido.");
    error.status = 400;
    throw error;
  }

  if (String(payload.password || "").length < 6) {
    const error = new Error("A senha deve ter pelo menos 6 caracteres.");
    error.status = 400;
    throw error;
  }
}

async function handleApi(req, res, parsedUrl) {
  const pathName = parsedUrl.pathname;

  if (req.method === "GET" && pathName === "/api/health") {
    send(res, 200, { status: "ok", app: "healthy-habits" });
    return;
  }

  if (req.method === "POST" && pathName === "/api/users/register") {
    const payload = await readBody(req);
    validateUserPayload(payload, true);
    const user = db.createUser(payload);
    const auth = db.login(payload);
    send(res, 201, { user, token: auth.token });
    return;
  }

  if (req.method === "POST" && pathName === "/api/users/login") {
    const payload = await readBody(req);
    validateUserPayload(payload);
    send(res, 200, db.login(payload));
    return;
  }

  const user = requireUser(req);

  if (req.method === "GET" && pathName === "/api/me") {
    send(res, 200, { user });
    return;
  }

  if (req.method === "GET" && pathName === "/api/entries") {
    send(res, 200, {
      entries: db.listEntries(user.id, {
        from: parsedUrl.query.from,
        to: parsedUrl.query.to
      })
    });
    return;
  }

  if (req.method === "POST" && pathName === "/api/entries") {
    send(res, 200, { entry: db.upsertEntry(user.id, await readBody(req)) });
    return;
  }

  if (req.method === "DELETE" && pathName.startsWith("/api/entries/")) {
    const date = decodeURIComponent(pathName.split("/").pop());
    send(res, 200, { deleted: db.deleteEntry(user.id, date) });
    return;
  }

  if (req.method === "PUT" && pathName === "/api/goals") {
    send(res, 200, { user: db.updateGoals(user.id, await readBody(req)) });
    return;
  }

  if (req.method === "GET" && pathName === "/api/summary") {
    const days = Math.min(90, Math.max(1, Number(parsedUrl.query.days || 30)));
    send(res, 200, db.getSummary(user.id, days));
    return;
  }

  send(res, 404, { error: "Rota nao encontrada." });
}

function serveStatic(req, res, parsedUrl) {
  const requestPath = parsedUrl.pathname === "/" ? "/index.html" : parsedUrl.pathname;
  const safePath = path.normalize(requestPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    send(res, 403, "Acesso negado.", "text/plain; charset=utf-8");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      fs.readFile(path.join(PUBLIC_DIR, "index.html"), (fallbackError, fallback) => {
        if (fallbackError) {
          send(res, 404, "Arquivo nao encontrado.", "text/plain; charset=utf-8");
          return;
        }
        send(res, 200, fallback, "text/html; charset=utf-8");
      });
      return;
    }

    const type = mimeTypes[path.extname(filePath)] || "application/octet-stream";
    send(res, 200, content, type);
  });
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);

  try {
    if (parsedUrl.pathname.startsWith("/api/")) {
      await handleApi(req, res, parsedUrl);
      return;
    }

    serveStatic(req, res, parsedUrl);
  } catch (error) {
    send(res, error.status || 500, {
      error: error.message || "Erro interno."
    });
  }
});

db.ensureDatabase();
server.listen(PORT, () => {
  console.log(`Healthy Habits rodando em http://localhost:${PORT}`);
});
