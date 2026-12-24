import { createRun, move, shuffle, isWon, type BoardSize } from './game.ts';
import { DECOR, type DecorId } from './catalog.ts';
import { complete, cleanPlacement, stars, unlockedLevel, purchase, type Save, type Placement } from './save.ts';
export interface Envelope { state: Save; revision: number; award?: { first: boolean; gifts: DecorId[]; level: number } }
export type Command = { type: 'start'; level: number; size: BoardSize; fresh: boolean } | { type: 'move'; runId: string; index: number } | { type: 'shuffle'; runId: string } | { type: 'buy'; decor: DecorId } | { type: 'layout'; placements: Placement[]; theme: 'day' | 'dusk' } | { type: 'settings'; cozy: boolean; big: boolean; sound: boolean };
export class CommandError extends Error { status: number; constructor(message: string, status = 400) { super(message); this.status=status; } }
export function transition(state: Save, raw: unknown, newId: () => string, random = Math.random): { state: Save; award?: Envelope['award'] } {
  if (!raw || typeof raw !== 'object') throw new CommandError('요청을 확인해 주세요.');
  const c = raw as Command;
  switch(c.type) {
    case 'start': {
      if (!Number.isInteger(c.level) || c.level < 1 || c.level > unlockedLevel(state) || ![5,6].includes(c.size) || typeof c.fresh !== 'boolean') throw new CommandError('아직 열리지 않은 물길이에요.');
      if (!c.fresh && state.run?.level === c.level && state.run.status === 'playing') return { state };
      return { state: { ...state, run: createRun(c.level,c.size,newId(),random) } };
    }
    case 'move': {
      if (!state.run || c.runId !== state.run.id) throw new CommandError('진행 중인 판을 다시 확인해 주세요.',409);
      if (!Number.isInteger(c.index) || c.index < 0 || c.index >= state.run.board.length) throw new CommandError('과일 위치를 확인해 주세요.');
      const result = move(state.run,c.index,state.cozy,random);
      if (!result.removed.length) throw new CommandError('같은 과일 두 개 이상을 골라 주세요.');
      if (result.run.status === 'won') { const reward = complete(state,result.run); return { state: reward.save, award: { first: reward.first, gifts: reward.gifts, level: result.run.level } }; }
      return { state: { ...state, run: result.run } };
    }
    case 'shuffle': {
      if (!state.run || c.runId !== state.run.id || state.run.status !== 'playing') throw new CommandError('진행 중인 판이 없어요.',409);
      return { state: { ...state, run: shuffle(state.run,random) } };
    }
    case 'buy': {
      const item = DECOR.find(d=>d.id === c.decor);
      if (!item || item.cost <= 0) throw new CommandError('구매할 수 없는 상품이에요.');
      const next = purchase(state,c.decor);
      if (next === state) throw new CommandError('코인이나 레벨 조건을 확인해 주세요.');
      return { state: next };
    }
    case 'layout': {
      if (!Array.isArray(c.placements) || c.placements.length > 40 || !['day','dusk'].includes(c.theme) || (c.theme === 'dusk' && stars(state)<30)) throw new CommandError('정원 설정을 확인해 주세요.');
      const layout: Placement[] = [], ids = new Set<string>();
      for (const value of c.placements) {
        const p = cleanPlacement(value);
        if (!p || ids.has(p.uid) || layout.filter(v=>v.decor===p.decor).length >= state.inventory[p.decor]) throw new CommandError('보유한 친구와 장식만 놓을 수 있어요.');
        ids.add(p.uid);layout.push(p);
      }
      return { state: { ...state, placements: layout, theme: c.theme } };
    }
    case 'settings': {
      if ([c.cozy,c.big,c.sound].some(v=>typeof v !== 'boolean')) throw new CommandError('설정을 확인해 주세요.');
      let run = state.run;
      if (run && !isWon(run)) run = { ...run, status: c.cozy ? 'playing' : run.moves===0 ? 'lost' : 'playing' };
      return { state: { ...state, run, cozy:c.cozy,big:c.big,sound:c.sound } };
    }
    default: throw new CommandError('지원하지 않는 요청이에요.');
  }
}
