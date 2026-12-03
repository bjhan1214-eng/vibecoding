// '오늘의 집중' — 집중 타이머, 할 일 목록, 오늘의 기록 기능

const STORAGE_KEY_TODOS = "todayFocus.todos.v1";
const STORAGE_KEY_RECORDS = "todayFocus.records.v1";
const STORAGE_KEY_THEME = "todayFocus.theme.v1";
const VALID_CATEGORIES = ["과제", "독서", "운동", "기타"];
const IS_DEMO_MODE = new URLSearchParams(window.location.search).get("demo") === "1";
const RING_RADIUS = 94;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const TIMER_MODES = {
  focus: {
    label: "집중",
    minutes: 25,
    readyStatus: "집중 준비 완료",
    runningStatus: "집중하는 중...",
    pausedStatus: "잠시 멈춤",
    completeStatus: "집중 완료!",
    completeMessage: "수고했어요! 집중 1회 완료",
    isBreak: false,
  },
  shortBreak: {
    label: "짧은 휴식",
    minutes: 5,
    readyStatus: "짧은 휴식 준비",
    runningStatus: "잠깐 쉬는 중...",
    pausedStatus: "휴식 멈춤",
    completeStatus: "휴식 완료!",
    completeMessage: "짧은 휴식이 끝났어요. 다시 집중해 볼까요?",
    isBreak: true,
  },
  longBreak: {
    label: "긴 휴식",
    minutes: 15,
    readyStatus: "긴 휴식 준비",
    runningStatus: "충분히 쉬는 중...",
    pausedStatus: "휴식 멈춤",
    completeStatus: "휴식 완료!",
    completeMessage: "긴 휴식이 끝났어요. 새로운 집중을 시작해 보세요!",
    isBreak: true,
  },
};

const EMPTY_MESSAGES = {
  all: "아직 할 일이 없어요. 오늘 할 공부를 추가해 보세요!",
  active: "진행 중인 할 일이 없어요.",
  completed: "완료한 할 일이 없어요.",
};

const state = {
  theme: "light",
  todos: [],
  records: [],
  selectedCategory: "과제",
  activeFilter: "all",
  timer: {
    mode: "focus",
    totalSeconds: 0,
    remainingSeconds: 0,
    isRunning: false,
    intervalId: null,
    selectedTodoId: "",
    statusText: TIMER_MODES.focus.readyStatus,
    messageText: "",
  },
};

let sharedAudioContext = null;

const elements = {
  todayDate: document.getElementById("today-date"),
  themeToggle: document.getElementById("theme-toggle"),
  timerCard: document.querySelector(".timer-card"),
  demoBadge: document.getElementById("demo-badge"),
  modeTabs: document.querySelectorAll(".mode-tab"),
  timerStatus: document.getElementById("timer-status"),
  timerDisplay: document.getElementById("timer-display"),
  timerRingProgress: document.getElementById("timer-ring-progress"),
  timerMessage: document.getElementById("timer-message"),
  currentTaskSelect: document.getElementById("current-task-select"),
  timerStartBtn: document.getElementById("timer-start-btn"),
  timerPauseBtn: document.getElementById("timer-pause-btn"),
  timerResetBtn: document.getElementById("timer-reset-btn"),
  todoForm: document.getElementById("todo-form"),
  todoInput: document.getElementById("todo-input"),
  todoList: document.getElementById("todo-list"),
  todoEmpty: document.getElementById("todo-empty"),
  todoSummary: document.getElementById("todo-summary"),
  todaySessionsStat: document.getElementById("today-sessions-stat"),
  todayMinutesStat: document.getElementById("today-minutes-stat"),
  completedTodosStat: document.getElementById("completed-todos-stat"),
  categoryBars: document.getElementById("category-bars"),
  weeklyChart: document.getElementById("weekly-chart"),
  recordList: document.getElementById("record-list"),
  recordEmpty: document.getElementById("record-empty"),
  clearRecordsBtn: document.getElementById("clear-records-btn"),
  filterButtons: document.querySelectorAll(".filter-btn"),
  categoryButtons: document.querySelectorAll(".cat-choice"),
};

/**
 * 로컬 시간 기준 'YYYY-MM-DD' 날짜 키를 반환합니다.
 */
function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * 오늘 날짜를 'YYYY년 M월 D일 (요일)' 형식으로 헤더에 표시합니다.
 */
function renderTodayDate() {
  if (!elements.todayDate) return;
  const now = new Date();
  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const weekday = weekdays[now.getDay()];
  elements.todayDate.textContent = `${year}년 ${month}월 ${day}일 (${weekday})`;
}

/**
 * localStorage 배열 읽기/쓰기 공통 헬퍼
 */
function readStorageArray(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장 공간이 제한된 환경에서도 화면 동작은 유지합니다.
  }
}

function loadTodos() {
  return readStorageArray(STORAGE_KEY_TODOS)
    .filter((item) => item && typeof item.text === "string" && item.text.trim())
    .map((item) => ({
      id: String(item.id || `${Date.now()}-${Math.random()}`),
      text: item.text.trim(),
      category: VALID_CATEGORIES.includes(item.category) ? item.category : "기타",
      completed: Boolean(item.completed),
    }));
}

function saveTodos() {
  writeStorage(STORAGE_KEY_TODOS, state.todos);
}

function loadRecords() {
  return readStorageArray(STORAGE_KEY_RECORDS)
    .filter((item) => item && typeof item.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date))
    .map((item) => ({
      id: String(item.id || `${Date.now()}-${Math.random()}`),
      date: item.date,
      time: typeof item.time === "string" ? item.time : "",
      category: VALID_CATEGORIES.includes(item.category) ? item.category : "기타",
      minutes: Number(item.minutes) > 0 ? Number(item.minutes) : TIMER_MODES.focus.minutes,
      taskText: typeof item.taskText === "string" && item.taskText.trim() ? item.taskText.trim() : "자유 집중",
    }));
}

function saveRecords() {
  writeStorage(STORAGE_KEY_RECORDS, state.records);
}

/**
 * 현재 선택된 필터('all' | 'active' | 'completed')에 맞는 할 일만 반환합니다.
 */
function getFilteredTodos() {
  if (state.activeFilter === "active") {
    return state.todos.filter((todo) => !todo.completed);
  }
  if (state.activeFilter === "completed") {
    return state.todos.filter((todo) => todo.completed);
  }
  return state.todos;
}

/**
 * 단일 할 일 항목의 DOM 노드를 생성합니다.
 */
function createTodoItemElement(todo) {
  const li = document.createElement("li");
  li.className = `todo-item${todo.completed ? " is-done" : ""}`;
  li.dataset.id = todo.id;

  const label = document.createElement("label");
  label.className = "todo-label";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "todo-checkbox";
  checkbox.checked = todo.completed;
  checkbox.setAttribute("aria-label", `${todo.text} 완료 표시`);
  checkbox.addEventListener("change", () => toggleTodo(todo.id));

  const badge = document.createElement("span");
  badge.className = "todo-badge";
  badge.dataset.category = todo.category;

  const dot = document.createElement("span");
  dot.className = "cat-dot";
  dot.dataset.category = todo.category;

  const badgeText = document.createElement("span");
  badgeText.textContent = todo.category;

  badge.append(dot, badgeText);

  const textSpan = document.createElement("span");
  textSpan.className = "todo-text";
  textSpan.textContent = todo.text;

  label.append(checkbox, badge, textSpan);

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "btn-delete";
  deleteBtn.textContent = "🗑";
  deleteBtn.setAttribute("aria-label", `${todo.text} 삭제`);
  deleteBtn.setAttribute("title", "삭제");
  deleteBtn.addEventListener("click", () => deleteTodo(todo.id));

  li.append(label, deleteBtn);
  return li;
}

/**
 * 할 일 목록, 요약 개수, 빈 상태 안내를 화면에 다시 그립니다.
 */
function renderTodos() {
  const completedCount = state.todos.filter((todo) => todo.completed).length;
  const remainingCount = state.todos.length - completedCount;

  if (elements.todoSummary) {
    elements.todoSummary.textContent = `남은 할 일 ${remainingCount}개 · 완료 ${completedCount}개`;
  }
  if (elements.completedTodosStat) {
    elements.completedTodosStat.textContent = `${completedCount}개`;
  }

  renderCurrentTaskSelect();

  const visibleTodos = getFilteredTodos();
  elements.todoList.textContent = "";

  if (visibleTodos.length === 0) {
    elements.todoEmpty.textContent = EMPTY_MESSAGES[state.activeFilter];
    elements.todoEmpty.hidden = false;
    return;
  }

  elements.todoEmpty.hidden = true;
  const fragment = document.createDocumentFragment();
  visibleTodos.forEach((todo) => {
    fragment.appendChild(createTodoItemElement(todo));
  });
  elements.todoList.appendChild(fragment);
}

/**
 * 새 할 일을 추가하고 저장 후 화면을 갱신합니다.
 */
function addTodo(rawText) {
  const text = rawText.trim();
  if (!text) return;

  const newTodo = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text,
    category: state.selectedCategory,
    completed: false,
  };

  state.todos.unshift(newTodo);
  saveTodos();
  renderTodos();
}

/**
 * 할 일의 완료 상태를 반전합니다.
 */
function toggleTodo(id) {
  const target = state.todos.find((todo) => todo.id === id);
  if (!target) return;

  target.completed = !target.completed;
  saveTodos();
  renderTodos();
}

/**
 * 특정 할 일을 목록에서 삭제합니다.
 */
function deleteTodo(id) {
  state.todos = state.todos.filter((todo) => todo.id !== id);
  saveTodos();
  renderTodos();
}

/**
 * 분류 선택 버튼 상태를 갱신합니다.
 */
function setSelectedCategory(category) {
  if (!VALID_CATEGORIES.includes(category)) return;
  state.selectedCategory = category;

  elements.categoryButtons.forEach((btn) => {
    const isSelected = btn.dataset.category === category;
    btn.classList.toggle("is-selected", isSelected);
    btn.setAttribute("aria-pressed", String(isSelected));
  });
}

/**
 * 목록 필터 상태를 갱신하고 화면을 다시 그립니다.
 */
function setActiveFilter(filter) {
  if (!Object.prototype.hasOwnProperty.call(EMPTY_MESSAGES, filter)) return;
  state.activeFilter = filter;

  elements.filterButtons.forEach((btn) => {
    const isActive = btn.dataset.filter === filter;
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });

  renderTodos();
}

/**
 * 현재 타이머 모드의 전체 초를 계산합니다. (?demo=1일 때는 1분=1초)
 */
function getModeDurationSeconds(modeKey) {
  const mode = TIMER_MODES[modeKey] || TIMER_MODES.focus;
  return IS_DEMO_MODE ? mode.minutes : mode.minutes * 60;
}

/**
 * 초 단위를 'MM:SS' 문자열로 변환합니다.
 */
function formatTime(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const mins = String(Math.floor(safeSeconds / 60)).padStart(2, "0");
  const secs = String(safeSeconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

/**
 * Web Audio API로 부드러운 짧은 알림음을 재생합니다.
 */
function ensureAudioContext() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx();
  }
  if (sharedAudioContext.state === "suspended") {
    sharedAudioContext.resume().catch(() => {});
  }
  return sharedAudioContext;
}

function playNotificationChime() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [587.33, 880.0];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startTime = now + idx * 0.16;

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(0.18, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.36);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + 0.38);
    });
  } catch {
    // 오디오 재생이 차단된 환경에서도 화면 알림은 정상 동작합니다.
  }
}

/**
 * '지금 하는 일' 드롭다운을 진행 중인 할 일 목록과 동기화합니다.
 */
function renderCurrentTaskSelect() {
  const select = elements.currentTaskSelect;
  if (!select) return;

  const activeTodos = state.todos.filter((todo) => !todo.completed);
  const hasPrevious = activeTodos.some((todo) => todo.id === state.timer.selectedTodoId);
  if (!hasPrevious) {
    state.timer.selectedTodoId = "";
  }

  select.textContent = "";
  const defaultOption = document.createElement("option");
  defaultOption.value = "";
  defaultOption.textContent = activeTodos.length > 0 ? "선택 안 함 (자유 집중)" : "진행 중인 할 일이 없어요";
  select.appendChild(defaultOption);

  activeTodos.forEach((todo) => {
    const option = document.createElement("option");
    option.value = todo.id;
    option.textContent = `[${todo.category}] ${todo.text}`;
    select.appendChild(option);
  });

  select.value = state.timer.selectedTodoId;
}

/**
 * 타이머 숫자, 원형 진행 표시, 버튼 상태, 브라우저 탭 제목을 갱신합니다.
 */
function renderTimer() {
  const { mode, totalSeconds, remainingSeconds, isRunning, statusText, messageText } = state.timer;
  const modeInfo = TIMER_MODES[mode];
  const formatted = formatTime(remainingSeconds);

  if (elements.timerDisplay) {
    elements.timerDisplay.textContent = formatted;
  }
  if (elements.timerStatus) {
    elements.timerStatus.textContent = statusText;
  }
  if (elements.timerCard) {
    elements.timerCard.classList.toggle("is-break", modeInfo.isBreak);
  }
  if (elements.timerRingProgress) {
    const progress = totalSeconds > 0 ? remainingSeconds / totalSeconds : 0;
    elements.timerRingProgress.style.strokeDasharray = String(RING_CIRCUMFERENCE);
    elements.timerRingProgress.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - progress));
  }
  if (elements.timerMessage) {
    elements.timerMessage.textContent = messageText;
    elements.timerMessage.hidden = !messageText;
  }
  if (elements.timerStartBtn) {
    elements.timerStartBtn.disabled = isRunning || remainingSeconds === 0;
  }
  if (elements.timerPauseBtn) {
    elements.timerPauseBtn.disabled = !isRunning;
  }
  if (elements.demoBadge) {
    elements.demoBadge.hidden = !IS_DEMO_MODE;
  }

  if (remainingSeconds === 0) {
    document.title = `완료! · ${modeInfo.label} — 오늘의 집중`;
  } else if (isRunning || remainingSeconds < totalSeconds) {
    document.title = `${formatted} · ${modeInfo.label} — 오늘의 집중`;
  } else {
    document.title = "오늘의 집중";
  }
}

function stopTimerInterval() {
  if (state.timer.intervalId !== null) {
    clearInterval(state.timer.intervalId);
    state.timer.intervalId = null;
  }
  state.timer.isRunning = false;
}

function completeTimer() {
  stopTimerInterval();
  const completedMode = state.timer.mode;
  const modeInfo = TIMER_MODES[completedMode];
  state.timer.remainingSeconds = 0;
  state.timer.statusText = modeInfo.completeStatus;
  state.timer.messageText = modeInfo.completeMessage;
  if (completedMode === "focus") {
    addFocusRecord();
  }
  playNotificationChime();
  renderTimer();
}

function startTimer() {
  if (state.timer.isRunning || state.timer.remainingSeconds <= 0) return;

  ensureAudioContext();
  const modeInfo = TIMER_MODES[state.timer.mode];
  state.timer.isRunning = true;
  state.timer.statusText = modeInfo.runningStatus;
  state.timer.messageText = "";

  state.timer.intervalId = setInterval(() => {
    state.timer.remainingSeconds -= 1;
    if (state.timer.remainingSeconds <= 0) {
      completeTimer();
      return;
    }
    renderTimer();
  }, 1000);

  renderTimer();
}

function pauseTimer() {
  if (!state.timer.isRunning) return;
  stopTimerInterval();
  state.timer.statusText = TIMER_MODES[state.timer.mode].pausedStatus;
  renderTimer();
}

function resetTimer() {
  stopTimerInterval();
  const modeInfo = TIMER_MODES[state.timer.mode];
  const duration = getModeDurationSeconds(state.timer.mode);
  state.timer.totalSeconds = duration;
  state.timer.remainingSeconds = duration;
  state.timer.statusText = modeInfo.readyStatus;
  state.timer.messageText = "";
  renderTimer();
}

function setTimerMode(modeKey) {
  if (!Object.prototype.hasOwnProperty.call(TIMER_MODES, modeKey)) return;
  state.timer.mode = modeKey;

  elements.modeTabs.forEach((tab) => {
    const isActive = tab.dataset.mode === modeKey;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
  });

  resetTimer();
}

/**
 * 집중 1회 완료 시 날짜 · 분류 · 25분을 기록에 저장합니다.
 */
function addFocusRecord() {
  const now = new Date();
  const selectedTodo = state.todos.find((todo) => todo.id === state.timer.selectedTodoId);
  const hours = String(now.getHours()).padStart(2, "0");
  const mins = String(now.getMinutes()).padStart(2, "0");

  const newRecord = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    date: getLocalDateKey(now),
    time: `${hours}:${mins}`,
    category: selectedTodo ? selectedTodo.category : "기타",
    minutes: TIMER_MODES.focus.minutes,
    taskText: selectedTodo ? selectedTodo.text : "자유 집중",
  };

  state.records.unshift(newRecord);
  saveRecords();
  renderRecords();
}

/**
 * 오늘 날짜의 기록만 비웁니다.
 */
function clearTodayRecords() {
  const todayKey = getLocalDateKey();
  state.records = state.records.filter((record) => record.date !== todayKey);
  saveRecords();
  renderRecords();
}

/**
 * 오늘의 분류별 집중 시간 가로 막대 그래프를 그립니다.
 */
function renderCategoryBars(todayRecords) {
  if (!elements.categoryBars) return;

  const totals = Object.fromEntries(VALID_CATEGORIES.map((cat) => [cat, 0]));
  todayRecords.forEach((record) => {
    const cat = VALID_CATEGORIES.includes(record.category) ? record.category : "기타";
    totals[cat] += record.minutes;
  });

  const maxMinutes = Math.max(...Object.values(totals), 0);
  elements.categoryBars.textContent = "";

  VALID_CATEGORIES.forEach((category) => {
    const minutes = totals[category];
    const widthPercent = maxMinutes > 0 ? Math.round((minutes / maxMinutes) * 100) : 0;

    const row = document.createElement("div");
    row.className = "hbar-row";

    const label = document.createElement("span");
    label.className = "hbar-label";

    const dot = document.createElement("span");
    dot.className = "cat-dot";
    dot.dataset.category = category;

    const labelText = document.createElement("span");
    labelText.textContent = category;
    label.append(dot, labelText);

    const track = document.createElement("div");
    track.className = "hbar-track";

    const fill = document.createElement("div");
    fill.className = "hbar-fill";
    fill.dataset.category = category;
    fill.style.width = `${widthPercent}%`;
    track.appendChild(fill);

    const value = document.createElement("span");
    value.className = "hbar-value";
    value.textContent = `${minutes}분`;

    row.append(label, track, value);
    elements.categoryBars.appendChild(row);
  });
}

/**
 * 최근 7일 세로 막대그래프를 그립니다.
 */
function renderWeeklyChart() {
  if (!elements.weeklyChart) return;

  const dailyTotals = new Map();
  state.records.forEach((record) => {
    dailyTotals.set(record.date, (dailyTotals.get(record.date) || 0) + record.minutes);
  });

  const today = new Date();
  const todayKey = getLocalDateKey(today);
  const days = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = getLocalDateKey(d);
    days.push({
      key,
      label: offset === 0 ? "오늘" : `${d.getMonth() + 1}/${d.getDate()}`,
      minutes: dailyTotals.get(key) || 0,
      isToday: key === todayKey,
    });
  }

  const maxMinutes = Math.max(...days.map((day) => day.minutes), 25);
  elements.weeklyChart.textContent = "";

  days.forEach((day) => {
    const heightPercent = day.minutes > 0 ? Math.max(8, Math.round((day.minutes / maxMinutes) * 100)) : 0;

    const col = document.createElement("div");
    col.className = `vbar-col${day.isToday ? " is-today" : ""}`;

    const value = document.createElement("span");
    value.className = "vbar-value";
    value.textContent = day.minutes > 0 ? `${day.minutes}분` : "";

    const track = document.createElement("div");
    track.className = "vbar-track";
    track.title = `${day.key}: ${day.minutes}분`;

    const fill = document.createElement("div");
    fill.className = "vbar-fill";
    fill.style.height = `${heightPercent}%`;
    track.appendChild(fill);

    const label = document.createElement("span");
    label.className = "vbar-label";
    label.textContent = day.label;

    col.append(value, track, label);
    elements.weeklyChart.appendChild(col);
  });
}

/**
 * 오늘의 기록 카드 전체(요약 타일 3개, 가로/세로 그래프, 기록 목록)를 갱신합니다.
 */
function renderRecords() {
  const todayKey = getLocalDateKey();
  const todayRecords = state.records.filter((record) => record.date === todayKey);
  const totalMinutes = todayRecords.reduce((sum, record) => sum + record.minutes, 0);

  if (elements.todaySessionsStat) {
    elements.todaySessionsStat.textContent = `${todayRecords.length}회`;
  }
  if (elements.todayMinutesStat) {
    elements.todayMinutesStat.textContent = `${totalMinutes}분`;
  }

  renderCategoryBars(todayRecords);
  renderWeeklyChart();

  if (!elements.recordList || !elements.recordEmpty) return;
  elements.recordList.textContent = "";

  if (todayRecords.length === 0) {
    elements.recordEmpty.hidden = false;
    return;
  }

  elements.recordEmpty.hidden = true;
  const fragment = document.createDocumentFragment();
  todayRecords.forEach((record) => {
    const li = document.createElement("li");
    li.className = "record-item";

    const timeSpan = document.createElement("span");
    timeSpan.className = "record-time";
    timeSpan.textContent = `${record.date} ${record.time}`.trim();

    const badge = document.createElement("span");
    badge.className = "todo-badge";
    badge.dataset.category = record.category;
    const dot = document.createElement("span");
    dot.className = "cat-dot";
    dot.dataset.category = record.category;
    const catText = document.createElement("span");
    catText.textContent = record.category;
    badge.append(dot, catText);

    const minsBadge = document.createElement("span");
    minsBadge.className = "record-badge";
    minsBadge.textContent = `${record.minutes}분 집중`;

    const noteSpan = document.createElement("span");
    noteSpan.className = "record-note";
    noteSpan.textContent = record.taskText;

    li.append(timeSpan, badge, minsBadge, noteSpan);
    fragment.appendChild(li);
  });
  elements.recordList.appendChild(fragment);
}

/**
 * 다크 모드/라이트 모드를 불러오고 적용합니다.
 */
function loadTheme() {
  try {
    return localStorage.getItem(STORAGE_KEY_THEME) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function applyTheme(theme) {
  const isDark = theme === "dark";
  state.theme = isDark ? "dark" : "light";
  document.documentElement.dataset.theme = state.theme;

  if (elements.themeToggle) {
    elements.themeToggle.textContent = isDark ? "☀️ 라이트 모드" : "🌙 다크 모드";
    elements.themeToggle.setAttribute("aria-pressed", String(isDark));
  }
}

function toggleTheme() {
  const nextTheme = state.theme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
  try {
    localStorage.setItem(STORAGE_KEY_THEME, nextTheme);
  } catch {
    // 저장 공간이 제한된 환경에서도 화면 전환은 유지합니다.
  }
}

function bindEvents() {
  elements.themeToggle?.addEventListener("click", toggleTheme);

  elements.modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      setTimerMode(tab.dataset.mode);
    });
  });

  elements.timerStartBtn?.addEventListener("click", startTimer);
  elements.timerPauseBtn?.addEventListener("click", pauseTimer);
  elements.timerResetBtn?.addEventListener("click", resetTimer);
  elements.clearRecordsBtn?.addEventListener("click", clearTodayRecords);

  elements.currentTaskSelect?.addEventListener("change", (event) => {
    state.timer.selectedTodoId = event.target.value;
  });

  elements.todoForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    addTodo(elements.todoInput.value);
    elements.todoInput.value = "";
    elements.todoInput.focus();
  });

  elements.categoryButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      setSelectedCategory(btn.dataset.category);
    });
  });

  elements.filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      setActiveFilter(btn.dataset.filter);
    });
  });
}

function init() {
  applyTheme(loadTheme());
  renderTodayDate();
  state.todos = loadTodos();
  state.records = loadRecords();
  bindEvents();
  renderTodos();
  renderRecords();
  setTimerMode("focus");
}

init();
