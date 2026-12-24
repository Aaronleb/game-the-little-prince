import type { DestinationDef, PostcardDef, RoseStage } from './types';

export const SAVE_KEY = 'b612-little-prince-v1';
export const PLANET_RADIUS = 2.18;
export const MAX_BAOBABS = 3;
export const BAOBAB_PENALTY = 0.15;
export const BAOBAB_REWARD_SECONDS = 600;
export const VOLCANO_BOOST_MS = 15 * 60 * 1000;
export const VOLCANO_BOOST = 0.3;
export const SUNSET_BOOST_MS = 30 * 60 * 1000;
export const ROSE_WATER_COOLDOWN_MS = 6000;
export const SUNSET_MILESTONE = 44;
export const SUN_ORBIT_SECONDS = 18;

export const ROSE_STAGES: RoseStage[] = [
  { level: 1, name: '种子芽', output: 2.6, offlineHours: 2 },
  { level: 2, name: '含苞待放', output: 4.6, offlineHours: 3 },
  { level: 3, name: '初绽红玫瑰', output: 7.8, offlineHours: 4 },
  { level: 4, name: '骄傲的四根刺', output: 12.4, offlineHours: 6 },
  { level: 5, name: '独一无二的玫瑰', output: 19.2, offlineHours: 8 },
];

export const DESTINATIONS: DestinationDef[] = [
  {
    id: 'fox',
    name: '狐狸的麦田',
    unlockLevel: 2,
    cost: 300,
    durationMs: 60_000,
    rewardText: '永久 +15% 玫瑰产出',
    propName: '金色麦田',
  },
  {
    id: 'lamplighter',
    name: '点灯人的星球',
    unlockLevel: 3,
    cost: 1200,
    durationMs: 150_000,
    rewardText: '永久 +2 小时离线时长上限',
    propName: '点灯人路灯',
  },
  {
    id: 'desert',
    name: '飞行员的沙漠',
    unlockLevel: 4,
    cost: 3600,
    durationMs: 240_000,
    rewardText: '永久 +25% 猴面包树奖励',
    propName: '沙漠水井',
  },
];

export const POSTCARDS: PostcardDef[] = [
  {
    id: 'fox-1',
    destId: 'fox',
    title: '麦浪来信',
    quote: '麦浪把风折成金色的信，寄给还没学会告别的人。',
  },
  {
    id: 'fox-2',
    destId: 'fox',
    title: '掌心约定',
    quote: '驯养不是占有，是把一颗心轻轻放在对方掌心。',
  },
  {
    id: 'fox-3',
    destId: 'fox',
    title: '田埂黄昏',
    quote: '田埂上的脚印会淡去，约定却会在黄昏里发亮。',
  },
  {
    id: 'fox-4',
    destId: 'fox',
    title: '远处的灯',
    quote: '若你听见麦穗低语，那是有人在远处为你留了一盏灯。',
  },
  {
    id: 'lamp-1',
    destId: 'lamplighter',
    title: '醒着的光',
    quote: '点灯不是为了驱散全部黑夜，而是让路过的人知道有人醒着。',
  },
  {
    id: 'lamp-2',
    destId: 'lamplighter',
    title: '一分钟的路',
    quote: '一分钟的光，也足够把孤独的轨道照成回家的路。',
  },
  {
    id: 'lamp-3',
    destId: 'lamplighter',
    title: '灯芯',
    quote: '责任像灯芯，剪短了会暗，守着它才会一直暖。',
  },
  {
    id: 'lamp-4',
    destId: 'lamplighter',
    title: '停靠之处',
    quote: '星球很小，认真点亮一次，宇宙就多了一处可以停靠的地方。',
  },
  {
    id: 'desert-1',
    destId: 'desert',
    title: '井底的水',
    quote: '沙漠把水藏进井底，也把温柔藏进肯等待的人手里。',
  },
  {
    id: 'desert-2',
    destId: 'desert',
    title: '看不见的珍贵',
    quote: '干渴教会我们：真正珍贵的，往往看不见。',
  },
  {
    id: 'desert-3',
    destId: 'desert',
    title: '记得清晨',
    quote: '沙丘会改道，井绳却记得每一次被拉起的清晨。',
  },
  {
    id: 'desert-4',
    destId: 'desert',
    title: '留给后来的人',
    quote: '若你在荒原里找到一口井，请先为后来的旅人留一瓢清凉。',
  },
];

export const DEFAULT_QUOTE = '今晚的日落，把整颗星球都染成了蜂蜜色。';

export const VOLCANO_LAYOUT = [
  { id: 'v-active-1', lat: 0.62, lon: 0.35, extinct: false },
  { id: 'v-active-2', lat: -0.48, lon: 2.45, extinct: false },
  { id: 'v-extinct', lat: 0.18, lon: -1.85, extinct: true },
] as const;

export const ROSE_SPOT = { lat: 0.38, lon: 1.22 };
export const PRINCE_START = { lat: -0.18, lon: 1.92 };

export const PROP_SPOTS = {
  fox: { lat: 0.12, lon: 1.55 },
  lamplighter: { lat: -0.22, lon: 0.55 },
  desert: { lat: -0.08, lon: -0.72 },
} as const;

export const SHEEP_BOX_SPOT = { lat: 0.52, lon: 0.78 };

export const DRAWINGS_KEY = 'b612-chapter1-drawings-v1';

export function upgradeCost(level: number): number {
  return Math.round(120 * Math.pow(1.65, level - 1));
}

export function roseStage(level: number): RoseStage {
  const idx = Math.min(ROSE_STAGES.length, Math.max(1, level)) - 1;
  return ROSE_STAGES[idx];
}

export function todayKey(now = Date.now()): string {
  const d = new Date(now);
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
