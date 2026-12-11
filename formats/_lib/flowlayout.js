// Where every step box and arrow of a system diagram goes, on the 1440×960 stage. Pure: no DOM, so the validator
// (node) runs the same code the page does and can say "this does not fit" before anything is rendered.
//
// The rules, in order:
//  - A step's column (rank) is one more than the furthest step that leads into it. Only arrows that go forward in
//    the list count; an arrow to a step listed earlier is a loop and is drawn as a lane under (or between) the rows.
//  - Steps in the same column stack, in list order, centred on the row; a lone step gets a taller box.
//  - Up to 5 columns is one row; 6 to 10 columns wrap into a second row that reads left to right again.
//  - Arrows between neighbouring columns are straight (with one elbow for a fork). Anything else, a loop, a skip,
//    or the wrap from the end of row 1 to the start of row 2, runs along a lane in the free space and comes back in.
export const AREA = { x0: 108, x1: 1332, y0: 262, y1: 826 };
export const LIMITS = { steps: 10, columns: 10, oneRowColumns: 5, oneRowStack: 3, twoRowStack: 2 };
export const MIN_BOX = { w: 180, h: 100 };
const GAP_X = 46, GAP_X_LABELS = 96, GAP_Y = 34, GAP_ROWS = 66, LANE = 16;

// [{id, to}] -> { rank[], edges[] } (edges hold list indexes; back = a loop to a step listed at or before it)
export function graphOf(steps) {
  const idx = new Map(steps.map((s, i) => [s.id, i]));
  const rank = steps.map(() => 0), edges = [];
  steps.forEach((s, i) => (s.to || []).forEach((t) => {
    const e = typeof t === "string" ? { id: t } : t || {}, j = idx.get(e.id);
    if (j !== undefined) edges.push({ from: i, to: j, label: e.label || "", back: j <= i });
  }));
  // every forward arrow goes to a later step, so one pass in list order settles each rank
  for (let i = 0; i < steps.length; i++) edges.forEach((e) => { if (!e.back && e.from === i) rank[e.to] = Math.max(rank[e.to], rank[i] + 1); });
  return { rank, edges };
}

// -> { ok, why?, boxes: [{x, y, w, h, row, rank, slot}], edges: [{from, to, label, back, points, labelAt, onLine}] }
// (onLine: the label sits on its lane, over the line, rather than above a short arrow)
export function layout(steps) {
  if (!steps.length) return { ok: false, why: "there are no steps", boxes: [], edges: [] };
  if (steps.length > LIMITS.steps) return { ok: false, why: `${steps.length} steps; one screen fits ${LIMITS.steps}`, boxes: [], edges: [] };
  const { rank, edges } = graphOf(steps);
  const R = Math.max(...rank) + 1;
  if (R > LIMITS.columns) return { ok: false, why: `the longest path is ${R} steps; one screen fits ${LIMITS.columns}`, boxes: [], edges: [] };
  const rows = R <= LIMITS.oneRowColumns ? 1 : 2, per = Math.ceil(R / rows);
  const stacks = Array.from({ length: R }, () => []);
  steps.forEach((s, i) => stacks[rank[i]].push(i));
  const M = Math.max(...stacks.map((c) => c.length)), maxStack = rows === 1 ? LIMITS.oneRowStack : LIMITS.twoRowStack;
  if (M > maxStack) {
    return { ok: false, why: `${M} steps share one column; ${rows === 1 ? "a diagram this short" : "a diagram this long (two rows)"} fits ${maxStack}`, boxes: [], edges: [] };
  }
  const gapX = edges.some((e) => e.label && !e.back) ? GAP_X_LABELS : GAP_X;
  const W = Math.min(300, (AREA.x1 - AREA.x0 - (per - 1) * gapX) / per);
  const rowH = (AREA.y1 - AREA.y0 - (rows - 1) * GAP_ROWS) / rows;
  // a column of one step gets a taller box than a column of three; the row stays centred either way
  const heightFor = (n) => Math.min(rows === 1 ? 220 : 200, (rowH - (n - 1) * GAP_Y) / n);
  // one row of up to 5 columns is centred across the page; two rows start at the left edge, like lines of text
  // boxes smaller than this cannot hold a label and a note at the 25 px floor: say so before anything renders
  const minH = Math.min(...stacks.map((c) => heightFor(c.length)));
  if (W < MIN_BOX.w || minH < MIN_BOX.h) {
    return { ok: false, why: `boxes would be ${Math.round(W)}×${Math.round(minH)} px; the smallest that holds text is ${MIN_BOX.w}×${MIN_BOX.h}` +
      (gapX > GAP_X ? ". Words on arrows between neighbouring columns widen every gap; drop them, or use fewer columns" : ""), boxes: [], edges: [] };
  }
  const used = per * W + (per - 1) * gapX, left = AREA.x0 + (AREA.x1 - AREA.x0 - used) / 2;
  const rowTop = (r) => AREA.y0 + r * (rowH + GAP_ROWS);
  const boxes = steps.map(() => null);
  stacks.forEach((col, k) => {
    const row = Math.floor(k / per), c = k % per, H = heightFor(col.length), stackH = col.length * H + (col.length - 1) * GAP_Y;
    col.forEach((i, slot) => {
      boxes[i] = { x: left + c * (W + gapX), y: rowTop(row) + (rowH - stackH) / 2 + slot * (H + GAP_Y), w: W, h: H, row, rank: k, slot, stack: col.length };
    });
  });
  // Lanes run through free space: above row 0, in the gap between the rows, under the last row. Every edge that
  // needs one asks for it first; then the lanes of each strip are spread evenly across it.
  const mid = (b) => [b.x + b.w / 2, b.y + b.h / 2];
  // arrows that leave or enter through a box's top do it left of centre (the centre of the top edge holds the tab
  // that says who runs the step); a loop going back up uses the right side, so it never shares a line with them
  const topX = (b) => b.x + b.w * 0.24, backX = (b) => b.x + b.w * 0.78;
  const rowBoxes = (r) => boxes.filter((b) => b.row === r);
  const strip = (key) => {
    if (key === "over") { const t = Math.min(...rowBoxes(0).map((b) => b.y)); return [t - 26, t - 26 - 3 * LANE]; }
    if (key === "under") { const t = Math.max(...rowBoxes(rows - 1).map((b) => b.y + b.h)) + 22; return [t, Math.min(t + 3 * LANE, 850)]; }
    const r = Number(key.slice(3)), top = Math.max(...rowBoxes(r).map((b) => b.y + b.h)) + 12, bot = Math.min(...rowBoxes(r + 1).map((b) => b.y)) - 24;
    return [top, bot];
  };
  const below = (r) => (r < rows - 1 ? "gap" + r : "under"), above = (r) => (r > 0 ? "gap" + (r - 1) : "over");
  // How a lane meets a box. Through the top only for the top box of a stack (through the bottom only for the
  // bottom one); a box in the middle or the far end of a stack is met from the side, so no line crosses a
  // neighbour. Lines arrive on the left side and leave from the right.
  const enter = (b, x, fromAbove) => (fromAbove ? b.slot === 0 : b.slot === b.stack - 1)
    ? (y) => [[x, y], [x, fromAbove ? b.y - 6 : b.y + b.h + 6]]
    : (y) => [[b.x - 20, y], [b.x - 20, b.y + b.h / 2], [b.x - 6, b.y + b.h / 2]];
  const leave = (a, x, goingDown) => (goingDown ? a.slot === a.stack - 1 : a.slot === 0)
    ? (y) => [[x, goingDown ? a.y + a.h + 6 : a.y - 6], [x, y]]
    : (y) => [[a.x + a.w + 6, a.y + a.h / 2], [a.x + a.w + 20, a.y + a.h / 2], [a.x + a.w + 20, y]];
  const plans = edges.map((e) => {
    const a = boxes[e.from], b = boxes[e.to], [ax, ay] = mid(a), [bx, by] = mid(b);
    if (!e.back && a.row === b.row && b.rank === a.rank + 1) {
      // neighbours: straight across, or an elbow in the gap when the two sit at different heights (a fork)
      const x1 = a.x + a.w + 6, x2 = b.x - 6, xm = (x1 + x2) / 2;
      const points = Math.abs(ay - by) < 1 ? [[x1, ay], [x2, by]] : [[x1, ay], [xm, ay], [xm, by], [x2, by]];
      return { e, points, labelAt: [Math.abs(ay - by) < 1 ? xm : (xm + x2) / 2, by - 14] };
    }
    if (a.row === b.row) {
      // a loop or a skip in one row: out of the bottom (or the top, for steps high in their stacks), along a lane
      const top = a.slot < (a.stack - 1) / 2 && b.slot < (b.stack - 1) / 2;
      const sx = top ? (e.back ? backX(a) : topX(a)) : ax + (e.back ? 18 : 0), tx = top ? (e.back ? backX(b) : topX(b)) : bx - (e.back ? 18 : 0);
      return { e, key: top ? above(a.row) : below(a.row), src: leave(a, sx, !top), dst: enter(b, tx, top), mx: (sx + tx) / 2 };
    }
    // between the two rows: through the gap that separates them
    const down = b.row > a.row, sx = down ? ax : backX(a), tx = down ? topX(b) : backX(b);
    return { e, key: down ? below(a.row) : above(a.row), src: leave(a, sx, down), dst: enter(b, tx, down), mx: (sx + tx) / 2 };
  });
  const byKey = new Map();
  plans.forEach((p) => { if (p.key) { if (!byKey.has(p.key)) byKey.set(p.key, []); byKey.get(p.key).push(p); } });
  byKey.forEach((list, key) => {
    const [y0, y1] = strip(key);
    // forward arrows take the lanes nearest the row they leave; loops take the far ones
    list.sort((p, q) => p.e.back - q.e.back);
    list.forEach((p, k) => { p.y = list.length === 1 ? (y0 + y1) / 2 : y0 + ((y1 - y0) * k) / (list.length - 1); });
  });
  const out = plans.map((p) => {
    if (!p.key) return { ...p.e, points: p.points, labelAt: p.labelAt, onLine: false };
    return { ...p.e, points: p.src(p.y).concat(p.dst(p.y)), labelAt: [p.mx, p.y], onLine: true };
  });
  // the caption moves down when a lane runs under the last row, so the two never share a line
  return { ok: true, rows, columns: R, boxes, edges: out, captionY: byKey.has("under") ? 898 : 878 };
}
