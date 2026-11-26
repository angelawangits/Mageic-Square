(function (root) {
  const magicConstant = (n) => (n * (n * n + 1)) / 2;

  function siamese(n) {
    const m = Array.from({ length: n }, () => Array(n).fill(0));
    let i = 0;
    let j = (n - 1) / 2;
    for (let k = 1; k <= n * n; k++) {
      m[i][j] = k;
      const ni = (i - 1 + n) % n;
      const nj = (j + 1) % n;
      if (m[ni][nj]) {
        i = (i + 1) % n;
      } else {
        i = ni;
        j = nj;
      }
    }
    return m;
  }

  function doublyEven(n) {
    return Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => {
        const v = i * n + j + 1;
        const onBlockDiagonal = i % 4 === j % 4 || (i % 4) + (j % 4) === 3;
        return onBlockDiagonal ? n * n + 1 - v : v;
      })
    );
  }

  // Strachey 法：n = 4k + 2
  function singlyEven(n) {
    const m = n / 2;
    const k = (n - 2) / 4;
    const a = siamese(m);
    const out = Array.from({ length: n }, () => Array(n).fill(0));
    const offsets = [[0, 0, 0], [m, m, 1], [0, m, 2], [m, 0, 3]];
    for (const [ro, co, q] of offsets) {
      for (let i = 0; i < m; i++) {
        for (let j = 0; j < m; j++) out[i + ro][j + co] = a[i][j] + q * m * m;
      }
    }
    const swap = (i, j) => {
      [out[i][j], out[i + m][j]] = [out[i + m][j], out[i][j]];
    };
    const mid = (m - 1) / 2;
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < k; j++) swap(i, i === mid ? j + 1 : j);
      for (let j = n - k + 1; j < n; j++) swap(i, j);
    }
    return out;
  }

  function base(n) {
    if (n % 2 === 1) return siamese(n);
    if (n % 4 === 0) return doublyEven(n);
    return singlyEven(n);
  }

  const randInt = (max) => Math.floor(Math.random() * max);

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const rotate = (m) => m.map((row, i) => row.map((_, j) => m[m.length - 1 - j][i]));
  const transpose = (m) => m.map((row, i) => row.map((_, j) => m[j][i]));
  const complement = (m) => {
    const max = m.length * m.length + 1;
    return m.map((row) => row.map((v) => max - v));
  };

  // 對行與列套用同一個「與鏡射可交換」的排列，可保持所有行、列與兩條對角線的和不變
  function symmetricPermute(m) {
    const n = m.length;
    const half = Math.floor(n / 2);
    const order = shuffle([...Array(half).keys()]);
    const p = Array(n);
    for (let k = 0; k < half; k++) {
      const target = Math.random() < 0.5 ? order[k] : n - 1 - order[k];
      p[k] = target;
      p[n - 1 - k] = n - 1 - target;
    }
    if (n % 2 === 1) p[half] = half;
    const out = Array.from({ length: n }, () => Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) out[p[i]][p[j]] = m[i][j];
    }
    return out;
  }

  function generate(n) {
    let m = base(n);
    m = symmetricPermute(m);
    for (let r = randInt(4); r > 0; r--) m = rotate(m);
    if (Math.random() < 0.5) m = transpose(m);
    if (Math.random() < 0.5) m = complement(m);
    return m;
  }

  function lines(grid) {
    const n = grid.length;
    const rows = grid.map((row) => row);
    const cols = grid.map((_, j) => grid.map((row) => row[j]));
    const diag = grid.map((row, i) => row[i]);
    const anti = grid.map((row, i) => row[n - 1 - i]);
    return { rows, cols, diag, anti };
  }

  function isSolved(grid) {
    const n = grid.length;
    const flat = grid.flat();
    if (flat.some((v) => !v)) return false;
    if (new Set(flat).size !== n * n) return false;
    if (flat.some((v) => v < 1 || v > n * n)) return false;
    const target = magicConstant(n);
    const { rows, cols, diag, anti } = lines(grid);
    const sum = (a) => a.reduce((s, v) => s + v, 0);
    return [...rows, ...cols, diag, anti].every((line) => sum(line) === target);
  }

  const api = { magicConstant, generate, isSolved, lines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MagicSquare = api;
})(this);
