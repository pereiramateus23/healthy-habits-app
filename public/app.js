const state = {
  token: localStorage.getItem("healthyHabitsToken") || "",
  user: JSON.parse(localStorage.getItem("healthyHabitsUser") || "null"),
  entries: [],
  summary: null,
  mode: "login"
};

const elements = {
  authScreen: document.querySelector("#authScreen"),
  dashboard: document.querySelector("#dashboard"),
  authForm: document.querySelector("#authForm"),
  authMessage: document.querySelector("#authMessage"),
  authActionText: document.querySelector("#authActionText"),
  nameField: document.querySelector(".field-name"),
  greeting: document.querySelector("#greeting"),
  todayLabel: document.querySelector("#todayLabel"),
  habitForm: document.querySelector("#habitForm"),
  saveMessage: document.querySelector("#saveMessage"),
  entryDate: document.querySelector("#entryDate"),
  waterText: document.querySelector("#waterText"),
  exerciseText: document.querySelector("#exerciseText"),
  sleepText: document.querySelector("#sleepText"),
  scoreRing: document.querySelector("#scoreRing"),
  scoreValue: document.querySelector("#scoreValue"),
  streakValue: document.querySelector("#streakValue"),
  metricGrid: document.querySelector("#metricGrid"),
  chartMetric: document.querySelector("#chartMetric"),
  chart: document.querySelector("#progressChart"),
  goalsForm: document.querySelector("#goalsForm"),
  goalsMessage: document.querySelector("#goalsMessage"),
  historyList: document.querySelector("#historyList")
};

const metricConfig = {
  waterMl: { label: "Agua", suffix: "ml", color: "#2563eb", goalLabel: "Meta de agua" },
  exerciseMinutes: { label: "Exercicio", suffix: "min", color: "#f9735b", goalLabel: "Meta de treino" },
  sleepHours: { label: "Sono", suffix: "h", color: "#7c3aed", goalLabel: "Meta de sono" }
};

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(date) {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short"
  }).format(new Date(`${date}T12:00:00`));
}

function setMessage(element, message, isError = false) {
  element.textContent = message;
  element.style.color = isError ? "#dc2626" : "";
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Nao foi possivel concluir a acao.");
  }

  return data;
}

function persistAuth(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem("healthyHabitsToken", token);
  localStorage.setItem("healthyHabitsUser", JSON.stringify(user));
}

function clearAuth() {
  state.token = "";
  state.user = null;
  localStorage.removeItem("healthyHabitsToken");
  localStorage.removeItem("healthyHabitsUser");
}

function switchMode(mode) {
  state.mode = mode;
  document.querySelectorAll(".segment").forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === mode);
  });
  elements.nameField.classList.toggle("hidden", mode !== "register");
  elements.authActionText.textContent = mode === "register" ? "Criar conta" : "Entrar";
}

function showDashboard(show) {
  elements.authScreen.classList.toggle("hidden", show);
  elements.dashboard.classList.toggle("hidden", !show);
}

function showView(id) {
  document.querySelectorAll(".view").forEach((view) => {
    view.classList.toggle("hidden", view.id !== id);
  });
  document.querySelectorAll(".tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === id);
  });
  if (id === "progressView") drawChart();
}

function getTodayEntry() {
  return state.entries.find((entry) => entry.date === todayISO()) || {
    date: todayISO(),
    waterMl: 0,
    exerciseMinutes: 0,
    exerciseType: "Caminhada",
    sleepHours: 0,
    mood: "leve"
  };
}

function goalProgress(entry, goals) {
  const parts = [
    Math.min(1, entry.waterMl / goals.waterMl),
    Math.min(1, entry.exerciseMinutes / goals.exerciseMinutes),
    Math.min(1, entry.sleepHours / goals.sleepHours)
  ];
  return Math.round((parts.reduce((sum, value) => sum + value, 0) / parts.length) * 100);
}

function fillTodayForm() {
  const entry = getTodayEntry();
  elements.entryDate.value = entry.date;
  elements.habitForm.waterMl.value = entry.waterMl;
  elements.habitForm.exerciseMinutes.value = entry.exerciseMinutes;
  elements.habitForm.exerciseType.value = entry.exerciseType || "Caminhada";
  elements.habitForm.sleepHours.value = entry.sleepHours;
  elements.habitForm.mood.value = entry.mood || "leve";
  updateLiveLabels();
}

function updateLiveLabels() {
  const values = {
    waterMl: Number(elements.habitForm.waterMl.value || 0),
    exerciseMinutes: Number(elements.habitForm.exerciseMinutes.value || 0),
    sleepHours: Number(elements.habitForm.sleepHours.value || 0)
  };
  const goals = state.summary?.goals || state.user?.goals || { waterMl: 2500, exerciseMinutes: 30, sleepHours: 8 };
  const progress = goalProgress(values, goals);

  elements.waterText.textContent = `${values.waterMl} ml`;
  elements.exerciseText.textContent = `${values.exerciseMinutes} min`;
  elements.sleepText.textContent = `${values.sleepHours} h`;
  elements.scoreRing.style.setProperty("--score", `${progress}%`);
  elements.scoreValue.textContent = `${progress}%`;
}

function renderHeader() {
  elements.greeting.textContent = `Ola, ${state.user?.name?.split(" ")[0] || "voce"}`;
  elements.todayLabel.textContent = formatDate(todayISO());
}

function renderMetrics() {
  const summary = state.summary;
  if (!summary) return;

  elements.streakValue.textContent = `${summary.streak} ${summary.streak === 1 ? "dia" : "dias"}`;
  elements.metricGrid.innerHTML = [
    { key: "waterMl", value: summary.averages.waterMl },
    { key: "exerciseMinutes", value: summary.averages.exerciseMinutes },
    { key: "sleepHours", value: summary.averages.sleepHours }
  ]
    .map(({ key, value }) => {
      const config = metricConfig[key];
      return `
        <article class="metric-card">
          <span>${config.label} media</span>
          <strong>${value}${config.suffix}</strong>
        </article>
      `;
    })
    .join("");

  elements.goalsForm.waterMl.value = summary.goals.waterMl;
  elements.goalsForm.exerciseMinutes.value = summary.goals.exerciseMinutes;
  elements.goalsForm.sleepHours.value = summary.goals.sleepHours;
}

function drawChart() {
  const canvas = elements.chart;
  const ctx = canvas.getContext("2d");
  const metric = elements.chartMetric.value;
  const config = metricConfig[metric];
  const entries = state.entries.slice(-14);
  const goals = state.summary?.goals || state.user?.goals || {};
  const goal = goals[metric] || 1;
  const values = entries.map((entry) => Number(entry[metric] || 0));
  const maxValue = Math.max(goal, ...values, 1);
  const width = canvas.width;
  const height = canvas.height;
  const padding = { top: 28, right: 24, bottom: 52, left: 46 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#fbfefd";
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "#d9e6e2";
  ctx.lineWidth = 1;
  ctx.font = "18px system-ui";
  ctx.fillStyle = "#667773";
  for (let i = 0; i <= 4; i += 1) {
    const y = padding.top + (chartHeight / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
    const label = Math.round(maxValue - (maxValue / 4) * i);
    ctx.fillText(label, 8, y + 6);
  }

  const goalY = padding.top + chartHeight - (goal / maxValue) * chartHeight;
  ctx.strokeStyle = "#d97706";
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(padding.left, goalY);
  ctx.lineTo(width - padding.right, goalY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#d97706";
  ctx.fillText("meta", width - padding.right - 46, goalY - 8);

  if (!entries.length) {
    ctx.fillStyle = "#667773";
    ctx.font = "22px system-ui";
    ctx.fillText("Sem registros ainda", padding.left, height / 2);
    return;
  }

  const step = entries.length === 1 ? chartWidth : chartWidth / (entries.length - 1);
  const points = entries.map((entry, index) => ({
    x: padding.left + step * index,
    y: padding.top + chartHeight - (Number(entry[metric] || 0) / maxValue) * chartHeight,
    value: Number(entry[metric] || 0),
    date: entry.date
  }));

  ctx.strokeStyle = config.color;
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();

  points.forEach((point, index) => {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(point.x, point.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = config.color;
    ctx.lineWidth = 4;
    ctx.stroke();

    if (index % Math.ceil(points.length / 5) === 0 || index === points.length - 1) {
      ctx.fillStyle = "#667773";
      ctx.font = "16px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(point.date.slice(5).replace("-", "/"), point.x, height - 18);
      ctx.textAlign = "start";
    }
  });
}

function renderHistory() {
  const entries = [...state.entries].reverse();
  elements.historyList.innerHTML = entries.length
    ? entries
        .map(
          (entry) => `
            <article class="history-item">
              <div>
                <div class="history-date">${formatDate(entry.date)}</div>
                <div class="history-meta">
                  ${entry.waterMl}ml agua · ${entry.exerciseMinutes}min ${entry.exerciseType || "exercicio"} · ${entry.sleepHours}h sono
                </div>
              </div>
              <button class="delete-button" type="button" data-delete="${entry.date}" title="Excluir" aria-label="Excluir ${entry.date}">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 6h18" />
                  <path d="M8 6V4h8v2" />
                  <path d="M6 6l1 15h10l1-15" />
                  <path d="M10 11v6" />
                  <path d="M14 11v6" />
                </svg>
              </button>
            </article>
          `
        )
        .join("")
    : `<p class="muted">Nenhum registro encontrado.</p>`;
}

function renderAll() {
  renderHeader();
  renderMetrics();
  fillTodayForm();
  renderHistory();
  drawChart();
}

async function loadData() {
  const [summary, entriesData] = await Promise.all([
    api("/api/summary?days=30"),
    api("/api/entries")
  ]);
  state.summary = summary;
  state.entries = entriesData.entries;
  renderAll();
}

async function boot() {
  switchMode("login");
  elements.todayLabel.textContent = formatDate(todayISO());
  elements.entryDate.value = todayISO();

  if (!state.token) {
    showDashboard(false);
    return;
  }

  try {
    const { user } = await api("/api/me");
    state.user = user;
    localStorage.setItem("healthyHabitsUser", JSON.stringify(user));
    showDashboard(true);
    await loadData();
  } catch (error) {
    clearAuth();
    showDashboard(false);
  }
}

document.querySelectorAll(".segment").forEach((button) => {
  button.addEventListener("click", () => switchMode(button.dataset.mode));
});

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.view));
});

elements.authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage(elements.authMessage, "Conectando...");
  const form = new FormData(elements.authForm);
  const payload = Object.fromEntries(form.entries());
  const path = state.mode === "register" ? "/api/users/register" : "/api/users/login";

  try {
    const data = await api(path, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    persistAuth(data.token, data.user);
    showDashboard(true);
    await loadData();
    setMessage(elements.authMessage, "");
  } catch (error) {
    setMessage(elements.authMessage, error.message, true);
  }
});

elements.habitForm.addEventListener("input", updateLiveLabels);

elements.habitForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage(elements.saveMessage, "Salvando...");
  const payload = Object.fromEntries(new FormData(elements.habitForm).entries());

  try {
    await api("/api/entries", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    await loadData();
    setMessage(elements.saveMessage, "Registro salvo.");
  } catch (error) {
    setMessage(elements.saveMessage, error.message, true);
  }
});

elements.goalsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage(elements.goalsMessage, "Atualizando...");
  const payload = Object.fromEntries(new FormData(elements.goalsForm).entries());

  try {
    const { user } = await api("/api/goals", {
      method: "PUT",
      body: JSON.stringify(payload)
    });
    state.user = user;
    localStorage.setItem("healthyHabitsUser", JSON.stringify(user));
    await loadData();
    setMessage(elements.goalsMessage, "Metas atualizadas.");
  } catch (error) {
    setMessage(elements.goalsMessage, error.message, true);
  }
});

elements.historyList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;

  await api(`/api/entries/${button.dataset.delete}`, { method: "DELETE" });
  await loadData();
});

document.querySelector("#logoutButton").addEventListener("click", () => {
  clearAuth();
  showDashboard(false);
});

document.querySelector("#refreshButton").addEventListener("click", loadData);
elements.chartMetric.addEventListener("change", drawChart);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

boot();
