import type { Group } from './types';

// Same palette as Commute, so the two apps look like one suite.
export const C = {
  bg: '#0E1116',
  card: '#1A1F27',
  line: '#262C36',
  text: '#F2F4F7',
  sub: '#9AA4B2',
  faint: '#C7CED8',
  blue: '#5AA9FF',
  blueDeep: '#16324F',
  blueChip: '#1F4570',
  blueSoft: '#BFDDFF',
  orange: '#FFB86B',
  orangeDeep: '#3A2A17',
  green: '#34C759',
  greenDeep: '#1E3A2A',
  purple: '#C59BFF',
  purpleDeep: '#2C2140',
  red: '#FF6B61',
  redDeep: '#3A1D1D',
};

// Muscle groups get a colour and icon, like Commute's place badges.
export const GROUPS: Record<Group, { label: string; icon: string; color: string; deep: string }> = {
  push: { label: 'Push', icon: 'arrow-up-circle-outline', color: C.blue, deep: C.blueDeep },
  pull: { label: 'Pull', icon: 'arrow-down-circle-outline', color: C.red, deep: C.redDeep },
  legs: { label: 'Legs', icon: 'walk-outline', color: C.orange, deep: C.orangeDeep },
  core: { label: 'Core', icon: 'body-outline', color: C.purple, deep: C.purpleDeep },
  cardio: { label: 'Cardio', icon: 'heart-outline', color: C.green, deep: C.greenDeep },
  other: { label: 'Other', icon: 'barbell-outline', color: C.faint, deep: C.line },
};
