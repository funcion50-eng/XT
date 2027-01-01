const STORAGE_KEY = "xt-workspace-v1";
const DEFAULT_STATE = { tasks: [], notes: [], theme: "light" };
const viewTitles = {
  home: "Inicio",
  tasks: "Tareas",
  notes: "Notas",
  focus: "Enfoque",
  search: "Resultados"
};

let state = { ...DEFAULT_STATE };
let storageAvailable = true;
let storageMessageShown = false;
let currentView = "home";
let taskFilter = "all";
let searchQuery = "";
let toastTimeout;
let timerInterval;
let timerDuration = 25 * 60;
let timerRemaining = timerDuration;
let timerEndsAt = null;
let timerRunning = false;

const viewContainer = document.querySelector("#view-container");
const pageTitle = document.querySelector("#page-title");
const taskCount = document.querySelector("#task-count");
const toast = document.querySelector("#toast");
const noteDialog = document.querySelector("#note-dialog");

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove("is-visible"), 3200);
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.notes)) {
      throw new Error("Los datos guardados tienen un formato inesperado.");
    }

    state = {
      tasks: parsed.tasks.filter(task => task && typeof task.id === "string" && typeof task.title === "string")
        .map(task => ({ id: task.id, title: task.title, done: Boolean(task.done) })),
      notes: parsed.notes.filter(note => note && typeof note.id === "string" && typeof note.title === "string")
        .map(note => ({
          id: note.id,
          title: note.title,
          body: typeof note.body === "string" ? note.body : "",
          updatedAt: typeof note.updatedAt === "string" && Number.isFinite(Date.parse(note.updatedAt))
            ? new Date(note.updatedAt).toISOString()
            : new Date().toISOString()
        })),
      theme: parsed.theme === "dark" ? "dark" : "light"
    };
  } catch (error) {
    storageAvailable = false;
    document.querySelector("#storage-label").textContent = "Almacenamiento no disponible";
    showToast("No se pudieron cargar los datos guardados. Los cambios de esta sesión no se sincronizarán.");
  }
}

function saveState() {
  if (!storageAvailable) {
    if (!storageMessageShown) {
      showToast("No se pueden guardar cambios en este dispositivo. Comprueba el almacenamiento del navegador.");
      storageMessageShown = true;
    }
    return false;
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    storageAvailable = false;
    document.querySelector("#storage-label").textContent = "No se pudieron guardar los cambios";
    showToast("No se pudieron guardar los cambios. Comprueba el espacio disponible en el navegador.");
    return false;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function createId() {
  return window.crypto && typeof window.crypto.randomUUID === "function"
    ? window.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatDate(date = new Date()) {
  return new Intl.DateTimeFormat("es", {
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(date);
}

function icon(name) {
  const paths = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 14h12l1-14M9 7V4h6v3"/>',
    note: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    play: '<path d="m8 5 12 7-12 7z"/>',
    pause: '<path d="M8 5h3v14H8zM15 5h3v14h-3z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>'
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || ""}</svg>`;
}

function emptyState(title, description, iconName = "note") {
  return `
    <div class="empty-state">
      <div>
        <span class="empty-icon">${icon(iconName)}</span>
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(description)}</p>
      </div>
    </div>`;
}

function renderTaskRows(tasks) {
  if (!tasks.length) return '<li class="empty-inline">Aún no hay tareas aquí.</li>';
  return tasks.map(task => `
    <li class="task-row">
      <button class="task-check" type="button" data-action="toggle-task" data-id="${escapeHtml(task.id)}" aria-label="${task.done ? "Marcar pendiente" : "Completar tarea"}" aria-pressed="${task.done}">
        ${icon("check")}
      </button>
      <span class="task-title${task.done ? " is-done" : ""}">${escapeHtml(task.title)}</span>
      <button class="task-delete" type="button" data-action="delete-task" data-id="${escapeHtml(task.id)}" aria-label="Eliminar ${escapeHtml(task.title)}">${icon("trash")}</button>
    </li>`).join("");
}

function quickAddForm() {
  return `
    <form class="quick-add" data-form="task">
      <input name="task" maxlength="120" placeholder="Añade una tarea..." aria-label="Nueva tarea" required>
      <button class="button button-primary" type="submit">${icon("plus")} Añadir</button>
    </form>`;
}

function renderNoteCards(notes, compact = false) {
  if (!notes.length) return '<p class="empty-inline">Tus ideas aparecerán aquí cuando crees una nota.</p>';
  return notes.map(note => `
    <article class="note-card">
      <button class="note-open" type="button" data-action="edit-note" data-id="${escapeHtml(note.id)}">
        <h3>${escapeHtml(note.title)}</h3>
        <p>${escapeHtml(note.body || "Sin contenido")}</p>
      </button>
      ${compact ? "" : `
        <div class="note-card-meta">
          <span>${escapeHtml(new Intl.DateTimeFormat("es", { day: "numeric", month: "short" }).format(new Date(note.updatedAt)))}</span>
          <button class="text-link" type="button" data-action="delete-note" data-id="${escapeHtml(note.id)}">Eliminar</button>
        </div>`}
    </article>`).join("");
}

function renderHome() {
  const completed = state.tasks.filter(task => task.done).length;
  const taskTotal = state.tasks.length;
  const percent = taskTotal ? Math.round(completed / taskTotal * 100) : 0;
  const recentTasks = state.tasks.slice(0, 4);
  const recentNotes = [...state.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 2);

  return `
    <section class="welcome-row">
      <div>
        <p class="eyebrow">TU ESPACIO, A TU RITMO</p>
        <h1>Hola, ¿qué tienes en mente?</h1>
        <p>Un lugar sencillo para organizar tus ideas y avanzar.</p>
      </div>
      <span class="date-chip">${icon("calendar")} ${escapeHtml(formatDate())}</span>
    </section>

    <section class="dashboard-grid" aria-label="Resumen de XT">
      <article class="card welcome-card">
        <div class="welcome-card-copy">
          <p class="eyebrow">BIENVENIDO A XT</p>
          <h2>Todo lo importante, en un mismo lugar.</h2>
          <p>Organiza tus tareas, guarda ideas y reserva un momento para concentrarte.</p>
        </div>
        <div class="welcome-illustration" aria-hidden="true"><span>XT</span></div>
      </article>

      <article class="card progress-card">
        <div class="card-heading"><h2>Tu progreso</h2><span class="eyebrow">EN TU LISTA</span></div>
        <div class="progress-number"><strong>${completed}</strong><span>de ${taskTotal} tareas completas</span></div>
        <progress class="progress-track" aria-label="Tareas completadas" value="${percent}" max="100"></progress>
        <p class="progress-caption">${taskTotal ? `${percent}% completado. Un paso a la vez.` : "Añade una tarea para empezar a medir tu progreso."}</p>
        ${quickAddForm()}
      </article>

      <article class="card tasks-preview">
        <div class="card-heading">
          <h2>Próximas tareas</h2>
          <button class="text-link" type="button" data-view="tasks">Ver todas</button>
        </div>
        <ul class="task-list">${renderTaskRows(recentTasks)}</ul>
      </article>

      <article class="card notes-preview">
        <div class="card-heading">
          <h2>Notas recientes</h2>
          <button class="text-link" type="button" data-action="new-note">Nueva nota</button>
        </div>
        <div class="note-grid">${renderNoteCards(recentNotes, true)}</div>
      </article>

      <article class="card focus-card">
        <div class="card-heading"><h2>Un momento para ti</h2><span class="action-icon focus">${icon("play")}</span></div>
        <div class="progress-number"><strong>${formatTimer(timerRemaining)}</strong><span>de enfoque</span></div>
        <p class="progress-caption">Una sesión corta puede ayudarte a empezar.</p>
        <button class="button button-primary" type="button" data-action="start-focus">${timerRunning ? "Volver al enfoque" : "Iniciar sesión"}</button>
      </article>
    </section>

    <section class="quick-actions" aria-label="Accesos rápidos">
      <button class="quick-action" type="button" data-view="tasks">
        <span class="action-icon tasks">${icon("check")}</span>
        <span><strong>Organiza tu día</strong><span>Revisa tus tareas</span></span>
      </button>
      <button class="quick-action" type="button" data-action="new-note">
        <span class="action-icon notes">${icon("note")}</span>
        <span><strong>Guarda una idea</strong><span>Crea una nota rápida</span></span>
      </button>
      <button class="quick-action" type="button" data-view="focus">
        <span class="action-icon focus">${icon("play")}</span>
        <span><strong>Entra en modo foco</strong><span>Tómate un tiempo</span></span>
      </button>
    </section>`;
}

function renderTasks() {
  const filtered = state.tasks.filter(task => {
    if (taskFilter === "pending") return !task.done;
    if (taskFilter === "done") return task.done;
    return true;
  });

  return `
    <section class="page-heading">
      <div><p class="eyebrow">ORGANIZA TU DÍA</p><h1>Tareas</h1><p>Pequeños pasos también cuentan.</p></div>
      <button class="button button-primary" type="button" data-action="focus-task-input">${icon("plus")} Nueva tarea</button>
    </section>
    <article class="card task-panel">
      ${quickAddForm()}
      <div class="filter-row" role="group" aria-label="Filtrar tareas">
        ${[["all", "Todas"], ["pending", "Pendientes"], ["done", "Completadas"]].map(([id, label]) =>
          `<button class="filter-button${taskFilter === id ? " is-active" : ""}" type="button" data-filter="${id}" aria-pressed="${taskFilter === id}">${label}</button>`).join("")}
      </div>
      <ul class="task-list">${renderTaskRows(filtered)}</ul>
    </article>`;
}

function renderNotes() {
  const notes = [...state.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return `
    <section class="page-heading">
      <div><p class="eyebrow">CAPTURA TUS IDEAS</p><h1>Notas</h1><p>Un espacio para lo que no quieres olvidar.</p></div>
      <button class="button button-primary" type="button" data-action="new-note">${icon("plus")} Nueva nota</button>
    </section>
    ${notes.length
      ? `<section class="notes-grid" aria-label="Tus notas">${renderNoteCards(notes)}</section>`
      : emptyState("Aún no hay notas", "Crea una nota rápida para guardar una idea, un recordatorio o algo que quieras retomar.", "note")}`;
}

function formatTimer(seconds) {
  const safeSeconds = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(safeSeconds / 60)).padStart(2, "0")}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

function renderFocus() {
  return `
    <section class="page-heading">
      <div><p class="eyebrow">UN PASO A LA VEZ</p><h1>Enfoque</h1><p>Elige un intervalo y dedica ese tiempo a una sola cosa.</p></div>
    </section>
    <section class="focus-layout">
      <article class="card timer-card">
        <p class="eyebrow">${timerRunning ? "SESIÓN EN CURSO" : "TIEMPO PARA CONCENTRARTE"}</p>
        <div class="timer-ring"><span id="timer-display">${formatTimer(timerRemaining)}</span></div>
        <p>${timerRunning ? "Vas bien. Mantén el ritmo y vuelve cuando termine." : "Silencia las distracciones y empieza cuando estés listo."}</p>
        <div class="timer-controls">
          <button class="button button-primary" type="button" data-action="${timerRunning ? "pause-timer" : "start-timer"}">
            ${icon(timerRunning ? "pause" : "play")} ${timerRunning ? "Pausar" : "Empezar"}
          </button>
          <button class="button button-quiet" type="button" data-action="reset-timer">Reiniciar</button>
        </div>
        <div class="timer-options" role="group" aria-label="Duración de la sesión">
          ${[15, 25, 45].map(minutes => `<button class="timer-option${timerDuration === minutes * 60 ? " is-active" : ""}" type="button" data-duration="${minutes}" aria-pressed="${timerDuration === minutes * 60}">${minutes} min</button>`).join("")}
        </div>
      </article>
      <aside class="focus-aside">
        <article class="card focus-info">
          <h2>Una forma simple de empezar</h2>
          <ul>
            <li>Elige una sola tarea para este bloque.</li>
            <li>Deja el teléfono fuera de alcance.</li>
            <li>Al terminar, haz una pausa breve.</li>
          </ul>
        </article>
        <article class="card focus-info">
          <h2>Tu lista pendiente</h2>
          ${state.tasks.filter(task => !task.done).length
            ? `<ul>${state.tasks.filter(task => !task.done).slice(0, 4).map(task => `<li>${escapeHtml(task.title)}</li>`).join("")}</ul>`
            : "<p>No tienes tareas pendientes. Puedes disfrutar de ese espacio.</p>"}
        </article>
      </aside>
    </section>`;
}

function renderSearch() {
  const query = searchQuery.trim().toLocaleLowerCase("es");
  const matchingTasks = state.tasks.filter(task => task.title.toLocaleLowerCase("es").includes(query));
  const matchingNotes = state.notes.filter(note =>
    `${note.title} ${note.body}`.toLocaleLowerCase("es").includes(query));
  const resultsExist = matchingTasks.length || matchingNotes.length;

  return `
    <section class="page-heading">
      <div><p class="eyebrow">BÚSQUEDA</p><h1>Resultados</h1><p>Coincidencias para “${escapeHtml(searchQuery)}”.</p></div>
    </section>
    ${resultsExist ? `<div class="search-results">
      <article class="card search-group"><h2>Tareas (${matchingTasks.length})</h2>
        ${matchingTasks.length ? `<ul class="task-list">${renderTaskRows(matchingTasks)}</ul>` : '<p class="empty-inline">No hay tareas coincidentes.</p>'}
      </article>
      <article class="card search-group"><h2>Notas (${matchingNotes.length})</h2>
        ${matchingNotes.length ? matchingNotes.map(note => `
          <button class="search-note" type="button" data-action="edit-note" data-id="${escapeHtml(note.id)}">
            <strong>${escapeHtml(note.title)}</strong><span>${escapeHtml(note.body || "Sin contenido")}</span>
          </button>`).join("") : '<p class="empty-inline">No hay notas coincidentes.</p>'}
      </article>
    </div>` : emptyState("Sin coincidencias", "Prueba con otra palabra o crea una nueva tarea o nota.")}`;
}

function render() {
  pageTitle.textContent = viewTitles[currentView] || "Inicio";
  taskCount.textContent = String(state.tasks.filter(task => !task.done).length);
  document.querySelectorAll("[data-view]").forEach(button => {
    button.classList.toggle("is-active", button.dataset.view === currentView);
  });

  const renderers = {
    home: renderHome,
    tasks: renderTasks,
    notes: renderNotes,
    focus: renderFocus,
    search: renderSearch
  };
  viewContainer.innerHTML = renderers[currentView]();
  document.body.classList.toggle("dark-theme", state.theme === "dark");
}

function setView(view) {
  if (!viewTitles[view]) return;
  currentView = view;
  document.querySelector("#sidebar").classList.remove("is-open");
  render();
  document.querySelector("#main-content").focus({ preventScroll: true });
}

function addTask(title) {
  const cleanTitle = title.trim();
  if (!cleanTitle) return;
  state.tasks.unshift({ id: createId(), title: cleanTitle, done: false });
  saveState();
  render();
  showToast("Tarea añadida a tu lista.");
}

function setTaskDone(id) {
  const task = state.tasks.find(item => item.id === id);
  if (!task) return;
  task.done = !task.done;
  saveState();
  render();
}

function deleteTask(id) {
  state.tasks = state.tasks.filter(task => task.id !== id);
  saveState();
  render();
  showToast("Tarea eliminada.");
}

function openNoteDialog(note) {
  const form = document.querySelector("#note-form");
  form.elements.noteId.value = note ? note.id : "";
  form.elements.title.value = note ? note.title : "";
  form.elements.body.value = note ? note.body : "";
  document.querySelector("#note-dialog-title").textContent = note ? "Editar nota" : "Nueva nota";
  noteDialog.showModal();
  form.elements.title.focus();
}

function saveNote(form) {
  const noteId = form.elements.noteId.value;
  const title = form.elements.title.value.trim();
  const body = form.elements.body.value.trim();
  if (!title) {
    form.elements.title.focus();
    return;
  }

  const existing = state.notes.find(note => note.id === noteId);
  if (existing) {
    existing.title = title;
    existing.body = body;
    existing.updatedAt = new Date().toISOString();
  } else {
    state.notes.unshift({ id: createId(), title, body, updatedAt: new Date().toISOString() });
  }

  saveState();
  noteDialog.close();
  render();
  showToast(existing ? "Nota actualizada." : "Nota guardada.");
}

function deleteNote(id) {
  state.notes = state.notes.filter(note => note.id !== id);
  saveState();
  render();
  showToast("Nota eliminada.");
}

function startTimer() {
  if (timerRunning) return;
  if (timerRemaining <= 0) timerRemaining = timerDuration;
  timerRunning = true;
  timerEndsAt = Date.now() + timerRemaining * 1000;
  timerInterval = window.setInterval(updateTimer, 250);
  render();
}

function updateTimer() {
  timerRemaining = Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000));
  const display = document.querySelector("#timer-display");
  if (display) display.textContent = formatTimer(timerRemaining);

  if (timerRemaining <= 0) {
    window.clearInterval(timerInterval);
    timerRunning = false;
    timerEndsAt = null;
    render();
    showToast("Sesión de enfoque completada. Tómate un momento para descansar.");
  }
}

function pauseTimer() {
  if (!timerRunning) return;
  timerRemaining = Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000));
  window.clearInterval(timerInterval);
  timerRunning = false;
  timerEndsAt = null;
  render();
}

function resetTimer() {
  window.clearInterval(timerInterval);
  timerRunning = false;
  timerEndsAt = null;
  timerRemaining = timerDuration;
  render();
}

function setTimerDuration(minutes) {
  if (timerRunning) return;
  timerDuration = minutes * 60;
  timerRemaining = timerDuration;
  render();
}

viewContainer.addEventListener("submit", event => {
  const form = event.target.closest('[data-form="task"]');
  if (!form) return;
  event.preventDefault();
  addTask(form.elements.task.value);
});

document.querySelector("#note-form").addEventListener("submit", event => {
  event.preventDefault();
  saveNote(event.currentTarget);
});

document.addEventListener("click", event => {
  const viewButton = event.target.closest("[data-view]");
  if (viewButton) {
    setView(viewButton.dataset.view);
    return;
  }

  const filterButton = event.target.closest("[data-filter]");
  if (filterButton) {
    taskFilter = filterButton.dataset.filter;
    render();
    return;
  }

  const durationButton = event.target.closest("[data-duration]");
  if (durationButton) {
    setTimerDuration(Number(durationButton.dataset.duration));
    return;
  }

  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) return;

  switch (actionButton.dataset.action) {
    case "toggle-task":
      setTaskDone(actionButton.dataset.id);
      break;
    case "delete-task":
      deleteTask(actionButton.dataset.id);
      break;
    case "new-note":
      openNoteDialog(null);
      break;
    case "edit-note": {
      const note = state.notes.find(item => item.id === actionButton.dataset.id);
      if (note) openNoteDialog(note);
      break;
    }
    case "delete-note":
      deleteNote(actionButton.dataset.id);
      break;
    case "close-note":
      noteDialog.close();
      break;
    case "start-focus":
      setView("focus");
      if (!timerRunning) startTimer();
      break;
    case "start-timer":
      startTimer();
      break;
    case "pause-timer":
      pauseTimer();
      break;
    case "reset-timer":
      resetTimer();
      break;
    case "focus-task-input":
      viewContainer.querySelector('[data-form="task"] input')?.focus();
      break;
    case "theme":
      state.theme = state.theme === "dark" ? "light" : "dark";
      saveState();
      render();
      break;
    case "menu":
      document.querySelector("#sidebar").classList.toggle("is-open");
      break;
  }
});

document.querySelector("#global-search").addEventListener("input", event => {
  searchQuery = event.currentTarget.value;
  if (searchQuery.trim()) {
    currentView = "search";
    render();
  } else if (currentView === "search") {
    currentView = "home";
    render();
  }
});

document.querySelector("#global-search").addEventListener("keydown", event => {
  if (event.key === "Escape") {
    event.currentTarget.value = "";
    searchQuery = "";
    if (currentView === "search") setView("home");
  }
});

document.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    document.querySelector("#global-search").focus();
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "n") {
    event.preventDefault();
    openNoteDialog(null);
  }
});

loadState();
render();

if ("serviceWorker" in navigator && /^https?:$/.test(window.location.protocol)) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    showToast("La app funciona, pero no se pudo activar el modo sin conexión.");
  });
}
