// Estado global do aplicativo, incluindo autenticação, dados do usuário e registros
const state = {
  token: localStorage.getItem("healthyHabitsToken") || "",
  user: JSON.parse(localStorage.getItem("healthyHabitsUser") || "null"),
  entries: [],
  summary: null,
  mode: "login"
};

// Elementos DOM usados no aplicativo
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

// Configurações para cada métrica, usadas para rótulos e cores no gráfico
const metricConfig = {
  waterMl: { label: "Agua", suffix: "ml", color: "#2563eb", goalLabel: "Meta de agua" },
  exerciseMinutes: { label: "Exercicio", suffix: "min", color: "#f9735b", goalLabel: "Meta de treino" },
  sleepHours: { label: "Sono", suffix: "h", color: "#7c3aed", goalLabel: "Meta de sono" }
};
// Retorna a data atual no formato "YYYY-MM-DD"
function todayISO() {
  return new Date().toISOString().slice(0, 10);
}
// Formata a data no formato "Seg, 01 Jan"
function formatDate(date) {
  return new Intl.DateTimeFormat("pt-BR", { // Configurações para exibir o dia da semana, dia e mês
    weekday: "short",
    day: "2-digit",
    month: "short"
  }).format(new Date(`${date}T12:00:00`));
}

// Define uma mensagem em um elemento, opcionalmente como erro (vermelho)
function setMessage(element, message, isError = false) {
  element.textContent = message;
  element.style.color = isError ? "#dc2626" : "";
}

// Função genérica para fazer chamadas à API, incluindo o token de autenticação se disponível
async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {})
    }
  });
  // Tenta extrair a resposta JSON, mas não falha se não for possível (ex: resposta vazia)
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Nao foi possivel concluir a acao.");
  }

  return data;
}
// Persiste o token e os dados do usuário no estado e no localStorage
function persistAuth(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem("healthyHabitsToken", token);
  localStorage.setItem("healthyHabitsUser", JSON.stringify(user));
}
// Limpa os dados de autenticação do estado e do localStorage
function clearAuth() {
  state.token = "";
  state.user = null;
  localStorage.removeItem("healthyHabitsToken");
  localStorage.removeItem("healthyHabitsUser");
}

// Alterna entre os modos de login e registro, atualizando a interface conforme necessário
function switchMode(mode) {
  state.mode = mode;
  document.querySelectorAll(".segment").forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === mode);
  });
  elements.nameField.classList.toggle("hidden", mode !== "register");
  elements.authActionText.textContent = mode === "register" ? "Criar conta" : "Entrar";
}

// Mostra ou oculta o dashboard com base no estado de autenticação
function showDashboard(show) {
  elements.authScreen.classList.toggle("hidden", show);
  elements.dashboard.classList.toggle("hidden", !show);
}
// Mostra a view correspondente ao ID fornecido e atualiza as abas ativas
function showView(id) {
  document.querySelectorAll(".view").forEach((view) => {
    view.classList.toggle("hidden", view.id !== id);
  });
  document.querySelectorAll(".tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === id);
  });
  if (id === "progressView") drawChart();
}

// Retorna a entrada do dia atual ou uma entrada padrão se não houver registro para hoje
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

// Calcula o progresso em relação às metas, retornando uma porcentagem de 0 a 100
function goalProgress(entry, goals) {
  const parts = [
    Math.min(1, entry.waterMl / goals.waterMl),
    Math.min(1, entry.exerciseMinutes / goals.exerciseMinutes),
    Math.min(1, entry.sleepHours / goals.sleepHours)
  ];
  return Math.round((parts.reduce((sum, value) => sum + value, 0) / parts.length) * 100);
}

// Preenche o formulário do dia com os dados da entrada atual ou valores padrão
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

// Atualiza os rótulos e o anel de progresso com base nos valores atuais do formulário e nas metas definidas
function updateLiveLabels() {
  const values = {
    waterMl: Number(elements.habitForm.waterMl.value || 0),
    exerciseMinutes: Number(elements.habitForm.exerciseMinutes.value || 0),
    sleepHours: Number(elements.habitForm.sleepHours.value || 0)
  };
  const goals = state.summary?.goals || state.user?.goals || { waterMl: 2500, exerciseMinutes: 30, sleepHours: 8 }; //
  const progress = goalProgress(values, goals); // Calcula o progresso em relação às metas

  elements.waterText.textContent = `${values.waterMl} ml`;
  elements.exerciseText.textContent = `${values.exerciseMinutes} min`;
  elements.sleepText.textContent = `${values.sleepHours} h`;
  elements.scoreRing.style.setProperty("--score", `${progress}%`);
  elements.scoreValue.textContent = `${progress}%`;
}
// Renderiza o cabeçalho do dashboard, incluindo a saudação personalizada e a data atual
function renderHeader() {
  elements.greeting.textContent = `Ola, ${state.user?.name?.split(" ")[0] || "voce"}`;
  elements.todayLabel.textContent = formatDate(todayISO());
}
// Renderiza as métricas de resumo, incluindo a sequência atual, as médias e os valores do formulário de metas
function renderMetrics() {
  const summary = state.summary;
  if (!summary) return;

  // Atualiza o valor da sequência, usando a forma singular "dia" quando for 1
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

// Desenha o gráfico de progresso para a métrica selecionada, incluindo linhas de grade, pontos de dados e uma linha de meta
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
  // Desenha a linha de meta, usando uma linha tracejada e um rótulo "meta" no final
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
  // Calcula a posição dos pontos de dados no gráfico, distribuindo-os uniformemente ao longo do eixo x e escalando o eixo y com base no valor máximo para manter as proporções corretas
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
// Renderiza a lista de histórico de entradas, incluindo detalhes e um botão para excluir cada entrada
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

// Renderiza todas as partes do dashboard, incluindo o cabeçalho, métricas, formulário do dia, histórico e gráfico
function renderAll() {
  renderHeader();
  renderMetrics();
  fillTodayForm();
  renderHistory();
  drawChart();
}
// Carrega os dados do resumo e das entradas da API e atualiza o estado, depois renderiza o dashboard
async function loadData() {
  const [summary, entriesData] = await Promise.all([
    api("/api/summary?days=30"),
    api("/api/entries")
  ]);
  state.summary = summary; 
  state.entries = entriesData.entries; 
  renderAll();
}
// Função de inicialização do aplicativo, que verifica a autenticação e carrega os dados iniciais
async function boot() {
  switchMode("login"); 
  elements.todayLabel.textContent = formatDate(todayISO()); 
  elements.entryDate.value = todayISO();

  if (!state.token) {
    showDashboard(false);
    return;
  }
  // Tenta obter os dados do usuário com o token armazenado, e se falhar, limpa a autenticação e mostra a tela de login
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
// Configura os event listeners para os botões de alternância de modo, abas de visualização, formulários de autenticação, hábitos e metas, e ações de histórico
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
    const data = await api(path, { // Envia os dados do formulário como JSON para a API, usando o método POST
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
  
  // Converte os valores numéricos do formulário para números, garantindo que sejam enviados corretamente para a API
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
// Adiciona um event listener para o clique na lista de histórico, verificando se o clique foi em um botão de exclusão, e se sim, envia uma requisição para excluir a entrada correspondente e recarrega os dados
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
