// ===================== Grid & Setup =====================
class Grid {
  constructor(rows, cols) {
    this.rows = rows;
    this.cols = cols;
    this.reset();
  }
  reset() {
    this.grid = Array.from({ length: this.rows }, () =>
      Array.from({ length: this.cols }, () => ({ type: "empty" }))
    );
    this.start = { row: 0, col: 0 };
    this.end = { row: this.rows - 1, col: this.cols - 1 };
    this.grid[0][0].type = "start";
    this.grid[this.rows - 1][this.cols - 1].type = "end";
  }
  setCell(r, c, type) { this.grid[r][c].type = type; }
  getCell(r, c) { return this.grid[r][c]; }
  isWall(r, c) { return this.grid[r][c].type === "wall"; }
  setStart(r, c) {
    this.grid[this.start.row][this.start.col].type = "empty";
    this.start = { row: r, col: c };
    this.grid[r][c].type = "start";
  }
  setEnd(r, c) {
    this.grid[this.end.row][this.end.col].type = "empty";
    this.end = { row: r, col: c };
    this.grid[r][c].type = "end";
  }
}

const ROWS = 15, COLS = 15;
const mapEl = document.getElementById("grid-map");
const statusEl = document.getElementById("status");
const matrixTable = document.getElementById("matrix-table");
const timelineBody = document.getElementById("timeline-body");
const speedInput = document.getElementById("speed");
const speedVal = document.getElementById("speed-val");
let mode = "wall";
let algo = "bfs";
const grid = new Grid(ROWS, COLS);

function sleep(ms) { return new Promise(res => setTimeout(res, ms)); }
function inside(r, c, rows, cols) { return r>=0 && r<rows && c>=0 && c<cols; }
const DIR4 = [[0,1],[1,0],[0,-1],[-1,0]];
function manhattan(a, b) { return Math.abs(a.row - b.row) + Math.abs(a.col - b.col); }

function clearClasses() { [...mapEl.children].forEach(el => el.classList.remove("visited", "path")); }
function cellIndex(r, c) { return r * COLS + c; }
function markVisited(r, c) { mapEl.children[cellIndex(r,c)].classList.add("visited"); }
function markPath(r, c) { mapEl.children[cellIndex(r,c)].classList.add("path"); }

function renderGrid() {
  mapEl.innerHTML = "";
  for (let r=0; r<ROWS; r++) {
    for (let c=0; c<COLS; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      const type = grid.getCell(r, c).type;
      if (type !== "empty") cell.classList.add(type);
      cell.dataset.r = r; cell.dataset.c = c;
      cell.addEventListener("click", onCellClick);
      mapEl.appendChild(cell);
    }
  }
  statusEl.textContent = "Chọn một hành động để bắt đầu.";
}

// ===================== Matrix & Timeline =====================
function buildMatrix(rows, cols, fill = -1) {
  return Array.from({ length: rows }, () => Array(cols).fill(fill));
}
function renderMatrix(mat) {
  const rows = mat.length, cols = mat[0].length;
  let html = "<thead><tr><th>#</th>";
  for (let c = 0; c < cols; c++) html += `<th>C${c}</th>`;
  html += "</tr></thead><tbody>";
  for (let r = 0; r < rows; r++) {
    html += `<tr><th>R${r}</th>`;
    for (let c = 0; c < cols; c++) {
      html += `<td>${mat[r][c]}</td>`;
    }
    html += "</tr>";
  }
  html += "</tbody>";
  matrixTable.innerHTML = html;
}
function renderTimeline(timeline) {
  timelineBody.innerHTML = "";
  for (const it of timeline) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${it.step}</td><td>(${it.r},${it.c})</td><td>${fmt(it.g)}</td><td>${fmt(it.h)}</td><td>${fmt(it.f)}</td>`;
    timelineBody.appendChild(tr);
  }
}
function fmt(x) { return x===undefined || x===null ? "-" : (typeof x === "number" ? x.toFixed(0) : x); }

// ===================== Algorithms =====================
async function bfs(grid, onVisit, onPath, opts) {
  const { rows, cols, start, end } = grid;
  const queue = [];
  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  const prev = Array.from({ length: rows }, () => Array(cols).fill(null));
  const visitOrder = buildMatrix(rows, cols, -1);
  const timeline = [];

  queue.push([start.row, start.col]);
  visited[start.row][start.col] = true;
  visitOrder[start.row][start.col] = 0;
  timeline.push({ step: 0, r: start.row, c: start.col });

  let step = 1;
  while (queue.length) {
    const [r, c] = queue.shift();
    if (r === end.row && c === end.col) break;

    for (const [dr, dc] of DIR4) {
      const nr = r + dr, nc = c + dc;
      if (inside(nr,nc,rows,cols) && !visited[nr][nc] && !grid.isWall(nr,nc)) {
        queue.push([nr, nc]);
        visited[nr][nc] = true;
        prev[nr][nc] = [r, c];
        visitOrder[nr][nc] = step;
        timeline.push({ step, r: nr, c: nc });
        if (onVisit) { onVisit(nr, nc); }
        if (opts && opts.speed) await sleep(opts.speed);
        step++;
      }
    }
  }

  const path = [];
  let cur = [end.row, end.col];
  while (cur && prev[cur[0]][cur[1]]) {
    path.push(cur);
    cur = prev[cur[0]][cur[1]];
  }
  path.reverse();
  if (onPath) {
    for (const [r, c] of path) {
      onPath(r, c);
      if (opts && opts.speed) await sleep(Math.max(10, opts.speed));
    }
  }
  return { path: path.length ? path : null, visitOrder, timeline };
}

async function astar(grid, onVisit, onPath, opts) {
  const { rows, cols, start, end } = grid;

  const gScore = Array.from({ length: rows }, () => Array(cols).fill(Infinity));
  const fScore = Array.from({ length: rows }, () => Array(cols).fill(Infinity));
  const cameFrom = Array.from({ length: rows }, () => Array(cols).fill(null));
  const inOpen = Array.from({ length: rows }, () => Array(cols).fill(false));
  const closed = Array.from({ length: rows }, () => Array(cols).fill(false));

  const visitOrder = buildMatrix(rows, cols, -1);
  const timeline = [];

  const open = []; // {r,c,f,g,h}
  const h0 = manhattan(start, end);
  gScore[start.row][start.col] = 0;
  fScore[start.row][start.col] = h0;
  open.push({ r: start.row, c: start.col, f: h0, g: 0, h: h0 });
  inOpen[start.row][start.col] = true;

  let step = 0;
  visitOrder[start.row][start.col] = step;
  timeline.push({ step, r: start.row, c: start.col, g: 0, h: h0, f: h0 });

  while (open.length) {
    open.sort((a,b)=> a.f - b.f || a.h - b.h);
    const cur = open.shift();
    inOpen[cur.r][cur.c] = false;

    if (closed[cur.r][cur.c]) continue;
    closed[cur.r][cur.c] = true;

    if (cur.r === end.row && cur.c === end.col) {
      const path = [];
      let p = [end.row, end.col];
      while (p && cameFrom[p[0]][p[1]]) {
        path.push(p);
        p = cameFrom[p[0]][p[1]];
      }
      path.reverse();
      if (onPath) {
        for (const [r, c] of path) {
          onPath(r, c);
          if (opts && opts.speed) await sleep(Math.max(10, opts.speed));
        }
      }
      return { path, visitOrder, timeline };
    }

    for (const [dr, dc] of DIR4) {
      const nr = cur.r + dr, nc = cur.c + dc;
      if (!inside(nr,nc,rows,cols) || grid.isWall(nr,nc) || closed[nr][nc]) continue;

      const tentativeG = gScore[cur.r][cur.c] + 1;
      if (tentativeG < gScore[nr][nc]) {
        cameFrom[nr][nc] = [cur.r, cur.c];
        gScore[nr][nc] = tentativeG;
        const h = manhattan({row: nr, col: nc}, end);
        const f = tentativeG + h;
        fScore[nr][nr] = f; // harmless typo guard, but not used

        if (!inOpen[nr][nc]) {
          open.push({ r: nr, c: nc, f, g: tentativeG, h });
          inOpen[nr][nc] = true;

          step++;
          if (visitOrder[nr][nc] === -1) visitOrder[nr][nc] = step;
          timeline.push({ step, r: nr, c: nc, g: tentativeG, h, f });

          if (onVisit) { onVisit(nr, nc); }
          if (opts && opts.speed) await sleep(opts.speed);
        }
      }
    }
  }
  return { path: null, visitOrder, timeline };
}

// ===================== UI wiring =====================
function onCellClick(e) {
  const r = +e.currentTarget.dataset.r;
  const c = +e.currentTarget.dataset.c;
  if (mode === "start") grid.setStart(r, c);
  else if (mode === "end") grid.setEnd(r, c);
  else if (mode === "wall") {
    const cur = grid.getCell(r, c).type;
    grid.setCell(r, c, cur === "wall" ? "empty" : "wall");
  }
  renderGrid();
}
document.getElementById("set-start").onclick = () => { mode = "start"; statusEl.textContent = "Chạm ô để đặt Start."; };
document.getElementById("set-end").onclick   = () => { mode = "end";   statusEl.textContent = "Chạm ô để đặt End."; };
document.getElementById("set-wall").onclick  = () => { mode = "wall";  statusEl.textContent = "Chạm ô để vẽ/xóa tường."; };
document.getElementById("reset-map").onclick = () => { grid.reset(); renderGrid(); renderMatrix(buildMatrix(ROWS,COLS)); timelineBody.innerHTML=""; };

document.querySelectorAll('input[name="algo"]').forEach(r=>{
  r.addEventListener("change", (e)=> { algo = e.target.value; });
});

if (speedInput && speedVal) {
  speedInput.addEventListener("input", ()=>{
    speedVal.textContent = speedInput.value;
  });
}

document.getElementById("start-visualize").onclick = async () => {
  clearClasses();
  const onVisit = (r,c) => { if (!(r === grid.end.row && c === grid.end.col)) markVisited(r,c); };
  const onPath  = (r,c) => { if (!(r === grid.end.row && c === grid.end.col)) markPath(r,c); };
  const opts = { speed: +speedInput.value };

  statusEl.textContent = `Đang chạy ${algo.toUpperCase()}…`;

  let result;
  if (algo === "astar") {
    result = await astar(grid, onVisit, onPath, opts);
  } else {
    result = await bfs(grid, onVisit, onPath, opts);
  }

  renderMatrix(result.visitOrder);
  renderTimeline(result.timeline);

  if (result.path && result.path.length) {
    statusEl.textContent = `OK: Tìm thấy đường đi dài ${result.path.length} ô bằng ${algo.toUpperCase()}.`;
  } else {
    statusEl.textContent = `Không có đường đi :(`;
  }
};

document.getElementById("compare").onclick = async () => {
  const opts = { speed: 0 };
  const t0 = performance.now();
  const bfsRes = await bfs(grid, null, null, opts);
  const t1 = performance.now();
  const astarRes = await astar(grid, null, null, opts);
  const t2 = performance.now();

  const bfsMs = t1 - t0;
  const astarMs = t2 - t1;

  const bExpanded = bfsRes.timeline?.length ?? 0;
  const aExpanded = astarRes.timeline?.length ?? 0;
  const bPathLen = bfsRes.path?.length ?? 0;
  const aPathLen = astarRes.path?.length ?? 0;

  document.getElementById("bfs-ms").textContent = bfsMs.toFixed(2);
  document.getElementById("bfs-expanded").textContent = bExpanded;
  document.getElementById("bfs-pathlen").textContent = bPathLen || "-";

  document.getElementById("astar-ms").textContent = astarMs.toFixed(2);
  document.getElementById("astar-expanded").textContent = aExpanded;
  document.getElementById("astar-pathlen").textContent = aPathLen || "-";

  statusEl.textContent = "Đã so sánh xong (không animation).";
};

// Init
renderGrid();
renderMatrix(buildMatrix(ROWS, COLS));
