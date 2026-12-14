import type { Frame, GestureLabel, Hand, ModeId } from '../types';
import { createHoldSign } from '../gesture/holdSign';

export const TRANSITION_MS = 900;
export const MODE_HOLD_MS = 700;

export type ModeState = { mode: ModeId; transition?: { from: ModeId; to: ModeId; t: number } };

export function createModeMachine(initial: ModeId = 'membrane') {
  let mode = initial;
  let tr: { from: ModeId; to: ModeId; start: number; t: number } | null = null;
  return {
    state(): ModeState {
      return tr ? { mode, transition: { from: tr.from, to: tr.to, t: tr.t } } : { mode };
    },
    request(to: ModeId, now: number): boolean {
      if (tr || to === mode) return false;
      tr = { from: mode, to, start: now, t: 0 };
      mode = to;
      return true;
    },
    tick(now: number) {
      if (!tr) return;
      tr.t = Math.min(1, (now - tr.start) / TRANSITION_MS);
      if (tr.t >= 1) tr = null;
    },
  };
}

export type ModeMachine = ReturnType<typeof createModeMachine>;

const SIGNS: [GestureLabel, ModeId][] = [
  ['Pointing_Up', 'membrane'],
  ['Victory', 'solar'],
  ['ILoveYou', 'galaxy'],
];

/** Routes held mode signs to the machine and reports hold progress for the ring. */
export function createSignRouter(machine: ModeMachine) {
  const holds = SIGNS.map(([label, mode]) => ({ mode, det: createHoldSign({ label, holdMs: MODE_HOLD_MS }) }));
  return {
    update(f: Frame): { progress: number; target?: ModeId; hand?: Hand; switched?: ModeId } {
      let best: { progress: number; target?: ModeId; hand?: Hand; switched?: ModeId } = { progress: 0 };
      const current = machine.state().mode;
      for (const { mode, det } of holds) {
        const r = det.update(f);
        if (mode === current) continue;
        if (r.fired && machine.request(mode, f.t)) best = { progress: 1, target: mode, hand: r.hand, switched: mode };
        else if (!best.switched && r.progress > best.progress && r.progress < 1)
          best = { progress: r.progress, target: mode, hand: r.hand };
      }
      return best;
    },
  };
}
