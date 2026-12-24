/** Chapter 2 Sahara passage layout. Distances are tuned for a 3–5 minute walk. */

export const CRASH_START = { x: -0.35, z: 2.15 };

export const MEETING = { x: 8.4, z: -66 };

export const HOLLOW = { x: -3.2, z: -108 };

export const WALK_LIMIT = 124;

export const SAHARA_WALK_SPEED = 2.28;

export const LIGHT_PATH: Array<[number, number]> = [
  [0.4, -1.4],
  [6.2, -7.6],
  [-4.8, -14.8],
  [7.1, -23.2],
  [-7.4, -32.1],
  [5.2, -41.0],
  [-6.1, -50.4],
  [4.8, -58.2],
  [8.4, -66.0],
];

export const TOGETHER_PATH: Array<[number, number]> = [
  [8.4, -66.0],
  [13.5, -74.2],
  [5.2, -83.4],
  [-7.8, -90.6],
  [-12.4, -99.2],
  [-3.2, -108.0],
];

export const CHAPTER2_BEATS = [
  'crash',
  'follow-light',
  'meet',
  'together',
  'draw-sheep-1',
  'react-sheep-1',
  'draw-sheep-2',
  'react-sheep-2',
  'draw-sheep-3',
  'react-sheep-3',
  'make-box',
  'farewell',
  'done',
] as const;

export type Chapter2Beat = (typeof CHAPTER2_BEATS)[number];

export function isChapter2Beat(beat: string): beat is Chapter2Beat {
  return (CHAPTER2_BEATS as readonly string[]).includes(beat);
}

export function migrateJourneyBeat(beat?: string): string {
  if (!beat) return 'crash';
  if (isChapter2Beat(beat)) return beat;
  if (beat === 'meet-surprise') return 'follow-light';
  if (beat === 'meet-prince') return 'meet';
  if (beat.startsWith('draw-sheep') || beat.startsWith('react-sheep')) return beat;
  if (beat === 'box-cheer' || beat === 'picture-book' || beat === 'star-fly') return 'farewell';
  if (beat === 'make-box') return 'make-box';
  if (beat === 'done') return 'done';
  return 'crash';
}

export function pathLength(path: Array<[number, number]>): number {
  let length = 0;
  for (let i = 1; i < path.length; i += 1) {
    length += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  }
  return length;
}
