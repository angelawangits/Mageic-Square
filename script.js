(() => {
  const { generate, isSolved } = window.MagicSquare;

  const SIZES = [3, 4, 5, 6, 7, 8];
  const LEVELS = {
    easy: { label: '簡單', ratio: 0.55 },
    normal: { label: '普通', ratio: 0.4 },
    hard: { label: '困難', ratio: 0.25 },
  };
  const MULTI_DIGIT_WINDOW_MS = 1000;
  const DIGIT_PAD_MIN_SIZE = 6;

  const $ = (id) => document.getElementById(id);
  const boardEl = $('board');
  const padEl = $('pad');
  const padAreaEl = $('pad-area');
  const messageEl = $('message');
  const timerEl = $('timer');

  const state = {
    n: 3,
    level: 'easy',
    solution: [],
    given: [],
    hinted: [],
    values: [],
    selected: null,
    hints: 0,
    startedAt: 0,
    elapsed: 0,
    timerId: null,
    solved: false,
    keyBuffer: '',
    keyBufferAt: 0,
  };

  const cellEls = [];
  let rowSumEls = [];
  let colSumEls = [];

  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem('magic-square-prefs') || '{}');
      if (SIZES.includes(saved.n)) state.n = saved.n;
      if (LEVELS[saved.level]) state.level = saved.level;
    } catch { /* 無法存取 localStorage 時使用預設值 */ }
  }

  function savePrefs() {
    try {
      localStorage.setItem('magic-square-prefs', JSON.stringify({ n: state.n, level: state.level }));
    } catch { /* 無法存取 localStorage 時略過 */ }
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 逐格挑選題目數字，任何一列、行或對角線都不能被題目填滿，避免玩家直接算出目標和
  function pickGivens(n, count) {
    const given = Array.from({ length: n }, () => Array(n).fill(false));
    const rows = Array(n).fill(0);
    const cols = Array(n).fill(0);
    let diag = 0;
    let anti = 0;
    let picked = 0;
    for (const idx of shuffle([...Array(n * n).keys()])) {
      if (picked >= count) break;
      const r = Math.floor(idx / n);
      const c = idx % n;
      const onDiag = r === c;
      const onAnti = r + c === n - 1;
      const completes = rows[r] === n - 1 || cols[c] === n - 1
        || (onDiag && diag === n - 1) || (onAnti && anti === n - 1);
      if (completes) continue;
      given[r][c] = true;
      rows[r]++;
      cols[c]++;
      if (onDiag) diag++;
      if (onAnti) anti++;
      picked++;
    }
    return given;
  }

  const isLocked = (r, c) => state.given[r][c] || state.hinted[r][c];

  const initialValues = () =>
    state.solution.map((row, r) => row.map((v, c) => (isLocked(r, c) ? v : 0)));

  function newGame() {
    const n = state.n;
    state.solution = generate(n);
    const givenCount = Math.max(2, Math.round(n * n * LEVELS[state.level].ratio));
    state.given = pickGivens(n, givenCount);
    state.hinted = Array.from({ length: n }, () => Array(n).fill(false));
    state.values = initialValues();
    state.hints = 0;
    state.solved = false;
    state.selected = firstEmpty();
    state.keyBuffer = '';
    startTimer();
    buildBoard();
    buildPad();
    render();
    setMessage(`${n} × ${n}・${LEVELS[state.level].label}：讓每列、每行與兩條對角線的和都相同`);
  }

  function resetGame() {
    state.values = initialValues();
    state.keyBuffer = '';
    state.solved = false;
    state.selected = firstEmpty();
    startTimer();
    render();
    setMessage('已清除所有自己填入的數字');
  }

  function firstEmpty() {
    for (let r = 0; r < state.n; r++) {
      for (let c = 0; c < state.n; c++) if (!state.values[r][c]) return [r, c];
    }
    return null;
  }

  // ---------- timer ----------
  function startTimer() {
    clearInterval(state.timerId);
    state.startedAt = Date.now();
    state.elapsed = 0;
    timerEl.textContent = '00:00';
    state.timerId = setInterval(tick, 1000);
  }

  function tick() {
    state.elapsed = Math.floor((Date.now() - state.startedAt) / 1000);
    timerEl.textContent = formatTime(state.elapsed);
  }

  const formatTime = (s) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  // ---------- build DOM ----------
  function buildBoard() {
    const n = state.n;
    boardEl.style.setProperty('--n', n);
    boardEl.replaceChildren();
    cellEls.length = 0;
    rowSumEls = [];
    colSumEls = [];

    for (let r = 0; r < n; r++) {
      cellEls[r] = [];
      for (let c = 0; c < n; c++) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'cell';
        cell.setAttribute('role', 'gridcell');
        cell.addEventListener('click', () => select(r, c));
        boardEl.append(cell);
        cellEls[r][c] = cell;
      }
      const rowSum = document.createElement('div');
      rowSum.className = 'sum row';
      boardEl.append(rowSum);
      rowSumEls.push(rowSum);
    }
    for (let c = 0; c < n; c++) {
      const colSum = document.createElement('div');
      colSum.className = 'sum col';
      boardEl.append(colSum);
      colSumEls.push(colSum);
    }
    boardEl.append(document.createElement('div'));
  }

  const usesDigitPad = () => state.n >= DIGIT_PAD_MIN_SIZE;

  function makeButton(label, onClick, extra = {}) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    Object.assign(b.dataset, extra);
    b.addEventListener('click', onClick);
    return b;
  }

  function buildPad() {
    const max = state.n * state.n;
    const digitMode = usesDigitPad();
    padAreaEl.classList.toggle('digit-mode', digitMode);
    padEl.dataset.size = state.n;
    padEl.replaceChildren();
    state.keyBuffer = '';

    if (!digitMode) {
      padEl.style.setProperty('--cols', state.n);
      for (let v = 1; v <= max; v++) padEl.append(makeButton(v, () => input(v), { value: v }));
      return;
    }

    padEl.style.setProperty('--cols', 3);
    for (let d = 1; d <= 9; d++) padEl.append(makeButton(d, () => typeDigit(d, false), { digit: d }));
    padEl.append(
      makeButton('清除', erase, { action: 'erase' }),
      makeButton(0, () => typeDigit(0, false), { digit: 0 }),
      makeButton('完成', finishEntry, { action: 'done' }),
    );
  }

  function renderRemaining(counts) {
    const max = state.n * state.n;
    const remaining = [];
    for (let v = 1; v <= max; v++) if (!counts.has(v)) remaining.push(v);
    $('remaining-summary').textContent = `還沒用過的數字（${remaining.length}）`;
    const listEl = $('remaining-list');
    const prefix = state.keyBuffer;
    listEl.classList.toggle('filtering', Boolean(prefix));
    if (!remaining.length) {
      const empty = document.createElement('span');
      empty.className = 'remaining-empty';
      empty.textContent = '全部數字都用上了';
      listEl.replaceChildren(empty);
      return;
    }
    listEl.replaceChildren(...remaining.map((v) => {
      const b = makeButton(v, () => input(v));
      if (prefix && String(v).startsWith(prefix)) b.classList.add('match');
      return b;
    }));
  }

  function renderDigitDisplay() {
    const el = $('digit-display');
    if (state.solved) {
      el.textContent = '完成！';
    } else if (state.keyBuffer) {
      el.innerHTML = `輸入中：<strong>${state.keyBuffer}</strong><span class="caret">_</span>　（可再按一位數，或按「完成」）`;
    } else {
      el.textContent = `點選格子後輸入 1～${state.n * state.n}`;
    }
  }

  // ---------- render ----------
  const sumOf = (values) => values.reduce((s, v) => s + v, 0);

  function render() {
    const n = state.n;
    const counts = new Map();
    state.values.flat().forEach((v) => v && counts.set(v, (counts.get(v) || 0) + 1));
    const [sr, sc] = state.selected || [-1, -1];

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const el = cellEls[r][c];
        const v = state.values[r][c];
        const isSel = r === sr && c === sc;
        el.textContent = v || '';
        el.classList.toggle('given', state.given[r][c]);
        el.classList.toggle('hinted', state.hinted[r][c]);
        el.classList.toggle('selected', isSel);
        el.classList.toggle('peer', !isSel && (r === sr || c === sc));
        el.classList.toggle('dup', v > 0 && counts.get(v) > 1);
        el.classList.toggle('pending', isSel && Boolean(state.keyBuffer));
        const tag = state.given[r][c] ? '（題目）' : state.hinted[r][c] ? '（提示）' : '';
        const dup = v > 0 && counts.get(v) > 1 ? '，數字重複' : '';
        el.setAttribute('aria-label', `第 ${r + 1} 列第 ${c + 1} 行，${v || '空白'}${tag}${dup}`);
      }
    }

    state.values.forEach((row, r) => { rowSumEls[r].textContent = sumOf(row); });
    for (let c = 0; c < n; c++) colSumEls[c].textContent = sumOf(state.values.map((row) => row[c]));
    $('diag-sum').textContent = `↘ 對角線 ${sumOf(state.values.map((row, i) => row[i]))}`;
    $('anti-sum').textContent = `↙ 對角線 ${sumOf(state.values.map((row, i) => row[n - 1 - i]))}`;
    boardEl.closest('.play').classList.toggle('solved', state.solved);

    if (usesDigitPad()) {
      renderRemaining(counts);
      renderDigitDisplay();
    } else {
      padEl.querySelectorAll('button').forEach((b) => {
        const v = Number(b.dataset.value);
        b.classList.toggle('used', counts.has(v));
        b.classList.toggle('dup', counts.get(v) > 1);
      });
    }

    $('hint-count').textContent = state.hints;
    $('hint-btn').disabled = state.solved;
  }

  function setMessage(text, cls = '') {
    messageEl.textContent = text;
    messageEl.className = `message ${cls}`.trim();
  }

  // ---------- interaction ----------
  function select(r, c) {
    state.selected = [r, c];
    state.keyBuffer = '';
    render();
    cellEls[r][c].focus({ preventScroll: true });
  }

  function editableSelection() {
    if (state.solved) return null;
    if (!state.selected) {
      setMessage('請先點選一個空白格子', 'bad');
      return null;
    }
    const [r, c] = state.selected;
    if (state.given[r][c]) {
      setMessage('灰底格子是題目給的數字，無法修改', 'bad');
      return null;
    }
    if (state.hinted[r][c]) {
      setMessage('這格是提示給的正確答案，無法修改', 'bad');
      return null;
    }
    return [r, c];
  }

  function input(value, pending = '') {
    const pos = editableSelection();
    if (!pos) return;
    const [r, c] = pos;
    state.keyBuffer = pending;
    state.values[r][c] = value;
    const el = cellEls[r][c];
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
    afterChange();
  }

  // 逐位輸入：若接上前一位仍不超過 n²，就合成兩位數；當不可能再接下一位時自動結束輸入
  function typeDigit(d, fromKeyboard) {
    const max = state.n * state.n;
    const now = Date.now();
    const bufferAlive = state.keyBuffer
      && (!fromKeyboard || now - state.keyBufferAt < MULTI_DIGIT_WINDOW_MS);
    let value = d;
    if (bufferAlive && Number(state.keyBuffer + d) <= max) value = Number(state.keyBuffer + d);
    if (value < 1 || value > max) return;
    state.keyBufferAt = now;
    input(value, value * 10 <= max ? String(value) : '');
  }

  function finishEntry() {
    state.keyBuffer = '';
    render();
  }

  function erase() {
    const pos = editableSelection();
    if (!pos) return;
    state.values[pos[0]][pos[1]] = 0;
    state.keyBuffer = '';
    afterChange();
  }

  function hint() {
    if (state.solved) return;
    const n = state.n;
    const wrong = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!isLocked(r, c) && state.values[r][c] !== state.solution[r][c]) wrong.push([r, c]);
      }
    }
    if (!wrong.length) return;
    const sel = state.selected;
    const pick = sel && wrong.some(([r, c]) => r === sel[0] && c === sel[1])
      ? sel
      : wrong[Math.floor(Math.random() * wrong.length)];
    const [r, c] = pick;
    // 提示的答案若已填在別格，先移除避免重複
    const answer = state.solution[r][c];
    state.values.forEach((row, rr) => row.forEach((v, cc) => {
      if (v === answer && !isLocked(rr, cc)) state.values[rr][cc] = 0;
    }));
    state.values[r][c] = answer;
    state.hinted[r][c] = true;
    state.hints++;
    state.keyBuffer = '';
    state.selected = [r, c];
    afterChange();
    if (!state.solved) setMessage(`提示：第 ${r + 1} 列第 ${c + 1} 行是 ${answer}`);
  }

  function afterChange() {
    const flat = state.values.flat();
    const filled = flat.every(Boolean);
    if (filled && isSolved(state.values)) {
      state.solved = true;
      clearInterval(state.timerId);
      tick();
      render();
      setMessage('完成！每一列、每一行與對角線的和都相等 🎉', 'ok');
      $('win-detail').textContent =
        `${state.n} × ${state.n}・${LEVELS[state.level].label}，用時 ${formatTime(state.elapsed)}，使用提示 ${state.hints} 次。`;
      setTimeout(() => $('win-dialog').showModal(), 300);
      return;
    }
    render();
    const hasDup = new Set(flat.filter(Boolean)).size !== flat.filter(Boolean).length;
    if (hasDup) setMessage('有數字重複了！請修正紅色標示的格子', 'bad');
    else if (filled) setMessage('所有格子都填滿了，但各列、行或對角線的和還不相同', 'bad');
    else setMessage('');
  }

  function moveSelection(dr, dc) {
    const n = state.n;
    const [r, c] = state.selected || [0, 0];
    select((r + dr + n) % n, (c + dc + n) % n);
  }

  function onKeyDown(e) {
    if (document.querySelector('dialog[open]')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[e.key]) {
      e.preventDefault();
      moveSelection(...arrows[e.key]);
      return;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      erase();
      return;
    }
    if (e.key === 'Enter' && state.keyBuffer) {
      e.preventDefault();
      finishEntry();
      return;
    }
    if (!/^[0-9]$/.test(e.key)) return;
    e.preventDefault();
    typeDigit(Number(e.key), true);
  }

  // ---------- controls ----------
  function buildSizeButtons() {
    const group = $('size-group');
    group.replaceChildren(...SIZES.map((n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.dataset.size = n;
      b.textContent = `${n}×${n}`;
      b.addEventListener('click', () => {
        state.n = n;
        syncSegmented();
        savePrefs();
        newGame();
      });
      return b;
    }));
  }

  function syncSegmented() {
    document.querySelectorAll('#size-group button').forEach((b) =>
      b.setAttribute('aria-checked', String(Number(b.dataset.size) === state.n)));
    document.querySelectorAll('#level-group button').forEach((b) =>
      b.setAttribute('aria-checked', String(b.dataset.level === state.level)));
  }

  document.querySelectorAll('#level-group button').forEach((b) =>
    b.addEventListener('click', () => {
      state.level = b.dataset.level;
      syncSegmented();
      savePrefs();
      newGame();
    }));

  $('new-btn').addEventListener('click', newGame);
  $('reset-btn').addEventListener('click', resetGame);
  $('erase-btn').addEventListener('click', erase);
  $('hint-btn').addEventListener('click', hint);
  $('rules-btn').addEventListener('click', () => $('rules-dialog').showModal());
  $('win-dialog').addEventListener('close', () => {
    if ($('win-dialog').returnValue === 'new') newGame();
  });
  document.addEventListener('keydown', onKeyDown);

  loadPrefs();
  buildSizeButtons();
  syncSegmented();
  newGame();

  try {
    if (!localStorage.getItem('magic-square-seen-rules')) {
      $('rules-dialog').showModal();
      localStorage.setItem('magic-square-seen-rules', '1');
    }
  } catch { /* 無法存取 localStorage 時不自動顯示規則 */ }
})();
