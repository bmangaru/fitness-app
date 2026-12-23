// Setup notes: the settings you'd otherwise have to remember ("Seat 4", "Bench angle 3"),
// saved per exercise and shown in its menu. Plain functions, tested in Node.
import type { Equipment, SetupNote } from './types';

/** Quick-add suggestions, by equipment. "Other…" is always offered too. */
export const NOTE_SUGGESTIONS: Partial<Record<Equipment, string[]>> & { default: string[] } = {
  machine: ['Seat', 'Back pad', 'Knee pad', 'Handle', 'Foot plate', 'Range'],
  cable: ['Pin height', 'Handle', 'Stance', 'Pulley'],
  dumbbell: ['Bench angle', 'Bench spot', 'Grip'],
  barbell: ['Rack height', 'Safeties', 'Grip', 'Bench angle'],
  ezbar: ['Grip', 'Bench angle'],
  bodyweight: ['Bar height', 'Band', 'Grip'],
  treadmill: ['Incline', 'Program'],
  bike: ['Seat', 'Handlebar', 'Program'],
  elliptical: ['Incline', 'Program'],
  stairs: ['Program'],
  rowing: ['Damper', 'Foot strap'],
  default: ['Seat', 'Grip', 'Position'],
};

export const suggestionsFor = (equipment: Equipment) => NOTE_SUGGESTIONS[equipment] ?? NOTE_SUGGESTIONS.default;

/** A value that's just a number gets − and + buttons. */
export const isNumberNote = (v: string) => /^-?\d+(\.\d+)?$/.test(v.trim());

/** "Seat 4 · Knee pad 3" for the menu, cut short if long. */
export function notesSummary(notes?: SetupNote[], max = 38) {
  const parts = (notes ?? []).filter((n) => n.label.trim() && n.value.trim()).map((n) => `${n.label.trim()} ${n.value.trim()}`);
  let out = '';
  for (const p of parts) {
    const next = out ? `${out} · ${p}` : p;
    if (next.length > max) return out ? `${out} …` : `${p.slice(0, max - 1)}…`;
    out = next;
  }
  return out;
}

/** − / + on a number note, never below 0. */
export function stepNote(v: string, by: number) {
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  const r = Math.max(0, Math.round((n + by) * 10) / 10);
  return String(r);
}
