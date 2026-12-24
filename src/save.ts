import { DECOR, DECOR_IDS, FRIENDS, LEGACY_STAGE_GIFTS, LEGACY_STAR_GIFTS, STAR_GIFTS, rewardCoins, type DecorId } from './catalog.ts';
import { FRUITS, createRun, isWon, rules, type Run, type Fruit } from './game.ts';
export interface Placement { uid: string; decor: DecorId; x: number; y: number; rotation: number; scale: number }
export interface Save { version: 3; completed: number[]; coins: number; sound: boolean; cozy: boolean; big: boolean; inventory: Record<DecorId, number>; placements: Placement[]; theme: 'day' | 'dusk'; run: Run | null }
export function freshSave(): Save { const inventory = Object.fromEntries(DECOR_IDS.map(id => [id, 0])) as Save['inventory']; inventory.flower = 1; return { version: 3, completed: [], coins: 0, sound: false, cozy: true, big: false, inventory, placements: [], theme: 'day', run: null }; }
export const stars = (save: Save) => save.completed.length * 3;
export function starGiftProgress(save: Save) {
  const total=stars(save),next=STAR_GIFTS.find(gift=>gift.at>total)??null;
  return {total,next,progress:next?total-(next.at-15):15,remaining:next?next.at-total:0,earned:STAR_GIFTS.filter(gift=>gift.at<=total).length};
}
export const unlockedLevel = (save: Save) => Math.min(30, save.completed.length + 1);
const integer = (n: unknown, min: number, max: number, fallback = 0) => Number.isSafeInteger(n) ? Math.max(min, Math.min(max, Number(n))) : fallback;
export function cleanPlacement(p: unknown): Placement | null {
  if (!p || typeof p !== 'object') return null;
  const v = p as Record<string, unknown>;
  if (typeof v.uid !== 'string' || !/^[\w-]{1,64}$/.test(v.uid) || !DECOR_IDS.includes(String(v.decor)) || typeof v.x !== 'number' || typeof v.y !== 'number' || !Number.isFinite(v.x) || !Number.isFinite(v.y)) return null;
  return { uid: v.uid, decor: v.decor as DecorId, x: Math.round(Math.max(0, Math.min(100, v.x)) * 10) / 10, y: Math.round(Math.max(0, Math.min(100, v.y)) * 10) / 10, rotation: integer(v.rotation, 0, 359), scale: typeof v.scale === 'number' && Number.isFinite(v.scale) ? Math.max(.75, Math.min(1.25, v.scale)) : 1 };
}
function readRun(value: unknown, save: Save): Run | null {
  if (!value || typeof value !== 'object') return null;
  const r = value as Run;
  if (!Number.isInteger(r.level) || r.level < 1 || r.level > unlockedLevel(save) || ![5, 6].includes(r.size) || !Array.isArray(r.board) || r.board.length !== r.size * r.size || r.board.some(f => !FRUITS.includes(f)) || !Array.isArray(r.powers) || !Array.isArray(r.ice) || r.powers.length !== r.board.length || r.ice.length !== r.board.length || !r.counts || typeof r.counts !== 'object') return null;
  const base = createRun(r.level, r.size, typeof r.id === 'string' && /^[\w-]{1,64}$/.test(r.id) ? r.id : 'restored');
  const run: Run = { ...base, board: r.board, powers: r.powers.map(n => n === true), ice: r.ice.map(n => n === true), counts: Object.fromEntries(FRUITS.map(f => [f, integer(r.counts[f], 0, 5000)])) as Record<Fruit, number>, moves: integer(r.moves, 0, rules(r.level, r.size).moves) };
  run.status = isWon(run) ? 'won' : run.moves === 0 && !save.cozy ? 'lost' : 'playing'; return run;
}
export function readSave(raw: string | null): Save {
  try {
    const v = JSON.parse(raw ?? 'null'); if (!v || ![1, 2, 3].includes(v.version) || !Array.isArray(v.completed)) return freshSave();
    const save = freshSave(); for (let n = 1; n <= 30 && v.completed.includes(n); n++) save.completed.push(n);
    save.coins = integer(v.coins, 0, 100000); save.sound = v.sound === true; save.cozy = v.cozy !== false; save.big = v.big === true;
    for (const id of DECOR_IDS as DecorId[]) save.inventory[id] = integer(v.inventory?.[id], 0, 99);
    const earned = freshSave().inventory;
    if(v.version<3){
      for(const level of save.completed)if(LEGACY_STAGE_GIFTS[level])earned[LEGACY_STAGE_GIFTS[level]]++;
      for(const gift of LEGACY_STAR_GIFTS)if(stars(save)>=gift.at)earned[gift.id]++;
    }
    for (const friend of FRIENDS) if (save.completed.includes(friend.level)) earned[friend.id] = 1;
    for (const gift of STAR_GIFTS) if (stars(save) >= gift.at) earned[gift.id]++;
    for (const id of DECOR_IDS as DecorId[]) save.inventory[id] = Math.max(save.inventory[id], earned[id]);
    if (Array.isArray(v.placements)) { const seen = new Set<string>(); for (const p of v.placements.slice(0, 40)) { const c = cleanPlacement(p); if (c && !seen.has(c.uid) && available(save, c.decor, save.placements) > 0) { seen.add(c.uid); save.placements.push(c); } } }
    save.theme = v.theme === 'dusk' && stars(save) >= 30 ? 'dusk' : 'day'; save.run = readRun(v.run, save); return save;
  } catch { return freshSave(); }
}
export function complete(save: Save, run: Run): { save: Save; gifts: DecorId[]; first: boolean } {
  if (run.status !== 'won' || !isWon(run) || run.level !== unlockedLevel(save) || save.completed.includes(run.level)) return { save: { ...save, run }, gifts: [], first: false };
  const next: Save = { ...save, run, completed: [...save.completed, run.level], coins: save.coins + rewardCoins(run.level), inventory: { ...save.inventory } };
  const gifts: DecorId[] = [];
  const friend = FRIENDS.find(f => f.level === run.level); if (friend) gifts.push(friend.id);
  for (const gift of STAR_GIFTS) if (stars(save) < gift.at && stars(next) >= gift.at) gifts.push(gift.id);
  for (const id of gifts) next.inventory[id]++; return { save: next, gifts, first: true };
}
export function available(save: Save, id: DecorId, layout = save.placements): number { return Math.max(0, save.inventory[id] - layout.filter(p => p.decor === id).length); }
export function purchase(save: Save, id: DecorId): Save {
  const item = DECOR.find(i => i.id === id);
  if (!item || item.cost <= 0 || save.coins < item.cost || (item.level > 0 && !save.completed.includes(item.level)) || save.inventory[id] >= 99) return save;
  return { ...save, coins: save.coins - item.cost, inventory: { ...save.inventory, [id]: save.inventory[id] + 1 } };
}
export function place(save: Save, layout: Placement[], id: DecorId, x: number, y: number, uid: string): Placement[] {
  if (layout.length >= 40 || layout.some(p => p.uid === uid) || available(save, id, layout) <= 0) return layout;
  const p = cleanPlacement({ uid, decor: id, x, y, rotation: 0, scale: 1 }); return p ? [...layout, p] : layout;
}
