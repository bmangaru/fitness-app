import { parseTime } from './logic';

/**
 * Lift's own keypad: what each box accepts and what each key does to it.
 * Kept free of React so it can be tested.
 */

export type FieldKey = 'w' | 'r' | 'rest' | 'sec' | 'mi' | 'level' | 'cal';

export type FieldSpec = {
  /** Shown in the strip above the keys. */
  label: string;
  /** "time" boxes take digits the way you say them: 230 = 2:30. */
  kind: 'num' | 'time';
  decimal: boolean;
  max: number;
  /** What the − / + keys add, and how they're labelled. */
  step: number;
  stepLabel: string;
  stepUnit: string;
};

export const FIELDS: Record<FieldKey, FieldSpec> = {
  w: { label: 'LBS', kind: 'num', decimal: true, max: 2000, step: 5, stepLabel: '5', stepUnit: 'lb' },
  r: { label: 'REPS', kind: 'num', decimal: false, max: 999, step: 1, stepLabel: '1', stepUnit: 'rep' },
  rest: { label: 'REST', kind: 'time', decimal: false, max: 15 * 60, step: 30, stepLabel: '30', stepUnit: 'sec' },
  sec: { label: 'TIME', kind: 'time', decimal: false, max: 10 * 3600, step: 60, stepLabel: '1', stepUnit: 'min' },
  mi: { label: 'DISTANCE', kind: 'num', decimal: true, max: 200, step: 0.1, stepLabel: '0.1', stepUnit: 'mi' },
  level: { label: 'LEVEL', kind: 'num', decimal: true, max: 100, step: 1, stepLabel: '1', stepUnit: '' },
  cal: { label: 'CALORIES', kind: 'num', decimal: false, max: 5000, step: 10, stepLabel: '10', stepUnit: 'cal' },
};

/** What you've typed so far. `fresh` means the old number goes as soon as you type. */
export type Typing = { buf: string; fresh: boolean };

export type Key = { digit: string } | { back: true } | { dot: true } | { step: 1 | -1 };

const round = (n: number) => Math.round(n * 100) / 100;

function valueOf(buf: string, spec: FieldSpec) {
  const v = spec.kind === 'time' ? parseTime(buf) : parseFloat(buf) || 0;
  return Math.min(spec.max, v);
}

/** One key press. Returns the new typing state and the number to save. */
export function press(t: Typing, key: Key, current: number, spec: FieldSpec): { typing: Typing; value: number } {
  if ('step' in key) {
    const v = Math.max(0, Math.min(spec.max, round(current + key.step * spec.step)));
    return { typing: { buf: '', fresh: true }, value: v };
  }
  let buf = t.fresh ? '' : t.buf;
  if ('back' in key) {
    buf = t.fresh ? '' : buf.slice(0, -1);
  } else if ('dot' in key) {
    if (!spec.decimal || buf.includes('.')) return { typing: t, value: current };
    buf = (buf || '0') + '.';
  } else {
    const limit = spec.kind === 'time' ? 6 : spec.decimal ? 7 : 4;
    if (buf.replace('.', '').length >= limit) return { typing: t, value: current };
    if (buf.includes('.') && buf.split('.')[1].length >= 2) return { typing: t, value: current };
    buf = buf === '0' ? key.digit : buf + key.digit;
  }
  return { typing: { buf, fresh: false }, value: valueOf(buf, spec) };
}

/** The text a box shows while you type in it ("12." stays "12." on the way to 12.5). */
export function typedText(t: Typing, value: number, spec: FieldSpec, show: (v: number) => string) {
  if (t.fresh) return value ? show(value) : '';
  if (spec.kind === 'time') return t.buf ? show(valueOf(t.buf, spec)) : '';
  return t.buf;
}
