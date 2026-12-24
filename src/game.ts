export const FRUITS = ['strawberry', 'grape', 'watermelon', 'plum'] as const;
export type Fruit = typeof FRUITS[number];
export const FRUIT_NAMES: Record<Fruit, string> = { strawberry: '딸기', grape: '포도', watermelon: '수박', plum: '자두' };
export type BoardSize = 5 | 6;
export interface Rules { goal: number; fruit: Fruit; ice: number; moves: number }
export interface Run { id: string; level: number; size: BoardSize; board: Fruit[]; powers: boolean[]; ice: boolean[]; counts: Record<Fruit, number>; moves: number; status: 'playing' | 'won' | 'lost' }
export function rules(level: number, size: BoardSize = 6): Rules {
  const scale = size === 5 ? .78 : 1;
  return { goal: Math.ceil((level <= 3 ? 24 + level * 3 : Math.min(12 + Math.floor(level * .65), 32)) * scale), fruit: FRUITS[(level <= 3 ? level - 1 : level - 4) % 4], ice: level < 9 ? 0 : Math.min(size * size - 8, 6 + Math.floor((level - 9) / 3) * 2), moves: level <= 3 ? 18 : 22 };
}
export function neighbors(i: number, size: number): number[] { return [i % size ? i - 1 : -1, i % size < size - 1 ? i + 1 : -1, i - size, i + size].filter(n => n >= 0 && n < size * size); }
export function groupAt(board: Fruit[], index: number, size = Math.sqrt(board.length)): number[] {
  if (!Number.isInteger(index) || index < 0 || index >= board.length || !Number.isInteger(size)) return [];
  const found = new Set([index]), queue = [index];
  while (queue.length) for (const n of neighbors(queue.pop()!, size)) if (!found.has(n) && board[n] === board[index]) { found.add(n); queue.push(n); }
  return [...found];
}
export function hasMoves(board: Fruit[], size: number, powers: boolean[] = []): boolean { return powers.some(Boolean) || board.some((_, i) => groupAt(board, i, size).length >= 2); }
export function makeBoard(size: number, random = Math.random): Fruit[] {
  const board = Array.from({ length: size * size }, () => FRUITS[Math.floor(random() * 4)]);
  if (!hasMoves(board, size)) board[1] = board[0]; return board;
}
export function createRun(level: number, size: BoardSize, id: string, random = Math.random): Run {
  const ice = Array<boolean>(size * size).fill(false), count = rules(level, size).ice;
  const cells = Array.from({ length: size * size }, (_, i) => i);
  for (let n = cells.length - 1; n > 0; n--) { const k = Math.floor(random() * (n + 1)); [cells[n], cells[k]] = [cells[k], cells[n]]; }
  cells.slice(0, count).forEach(i => ice[i] = true);
  return { id, level, size, board: makeBoard(size, random), powers: Array(size * size).fill(false), ice, counts: { strawberry: 0, grape: 0, watermelon: 0, plum: 0 }, moves: rules(level, size).moves, status: 'playing' };
}
export function collected(run: Run): number { return run.counts[rules(run.level, run.size).fruit]; }
export function isWon(run: Run): boolean { return collected(run) >= rules(run.level, run.size).goal && !run.ice.some(Boolean); }
export function selectionAt(run: Run, index: number): { cells: number[]; splash: boolean; createsPower: boolean } {
  const empty = { cells: [], splash: false, createsPower: false };
  if (run.status !== 'playing' || !Number.isInteger(index) || index < 0 || index >= run.board.length) return empty;
  const group = groupAt(run.board, index, run.size);
  if (!run.powers[index]) return group.length < 2 ? empty : { cells: group, splash: false, createsPower: group.length >= 5 };
  // Area effects require a direct tap on a visibly marked water power.
  const gone = new Set([index]), pending = [index], exploded = new Set<number>();
  while (pending.length) {
    const i = pending.pop()!; if (!run.powers[i] || exploded.has(i)) continue; exploded.add(i);
    const x = i % run.size, y = Math.floor(i / run.size);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy, n = ny * run.size + nx;
      if (nx >= 0 && nx < run.size && ny >= 0 && ny < run.size && !gone.has(n)) { gone.add(n); pending.push(n); }
    }
  }
  return { cells: [...gone], splash: true, createsPower: false };
}
export function move(run: Run, index: number, cozy: boolean, random = Math.random): { run: Run; removed: number[]; special: boolean; iceBroken: number; splash: boolean } {
  const invalid = { run, removed: [], special: false, iceBroken: 0, splash: false };
  if (!cozy && run.moves <= 0) return invalid;
  const selection = selectionAt(run, index);
  if (!selection.cells.length) return invalid;
  const gone = new Set(selection.cells);
  const next: Run = { ...run, board: [...run.board], powers: [...run.powers], ice: [...run.ice], counts: { ...run.counts }, moves: Math.max(0, run.moves - 1) };
  let iceBroken = 0;
  const target = rules(run.level, run.size).fruit;
  for (const i of gone) { if (run.board[i] === target) next.counts[target]++; if (next.ice[i]) { next.ice[i] = false; iceBroken++; } }
  for (let x = 0; x < run.size; x++) {
    const column = Array.from({ length: run.size }, (_, y) => y * run.size + x).filter(i => !gone.has(i)).map(i => ({ fruit: run.board[i], power: run.powers[i] }));
    while (column.length < run.size) column.unshift({ fruit: FRUITS[Math.floor(random() * 4)], power: false });
    column.forEach((c, y) => { next.board[y * run.size + x] = c.fruit; next.powers[y * run.size + x] = c.power; });
  }
  const special = selection.createsPower;
  if (special) { next.board[index] = run.board[index]; next.powers[index] = true; }
  if (!hasMoves(next.board, next.size, next.powers)) next.board = makeBoard(next.size, random);
  next.status = isWon(next) ? 'won' : !cozy && next.moves <= 0 ? 'lost' : 'playing';
  return { run: next, removed: selection.cells, special, iceBroken, splash: selection.splash };
}
export function shuffle(run: Run, random = Math.random): Run { return run.status !== 'playing' ? run : { ...run, board: makeBoard(run.size, random) }; }
export function bestHint(run: Run): number[] {
  let best: number[] = [], score = -1;
  run.board.forEach((_, i) => {
    const candidate = move(run, i, true, () => .2); if (!candidate.removed.length) return;
    const value = collected(candidate.run) - collected(run) + candidate.iceBroken * 4 + candidate.removed.length * .1 + (candidate.special ? 3 : 0);
    if (value > score) { score = value; best = run.powers[i] ? [i] : groupAt(run.board, i, run.size); }
  }); return best;
}
