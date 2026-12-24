import {
  BAOBAB_PENALTY,
  BAOBAB_REWARD_SECONDS,
  DESTINATIONS,
  MAX_BAOBABS,
  POSTCARDS,
  ROSE_WATER_COOLDOWN_MS,
  SAVE_KEY,
  SUNSET_BOOST_MS,
  SUNSET_MILESTONE,
  VOLCANO_BOOST,
  VOLCANO_BOOST_MS,
  VOLCANO_LAYOUT,
  roseStage,
  todayKey,
  upgradeCost,
} from './constants';
import { randRange } from './math';
import { migrateJourneyBeat } from './journey';
import type {
  DestinationId,
  GameSave,
  OfflineReport,
  PostcardId,
  VolcanoSave,
} from './types';

export interface ActionResult {
  ok: boolean;
  message: string;
  starlightDelta?: number;
}

function defaultVolcanoes(): VolcanoSave[] {
  return VOLCANO_LAYOUT.map((v) => ({ ...v, ash: v.extinct ? 0 : 0.15 }));
}

function defaultDaily(now = Date.now()) {
  return {
    date: todayKey(now),
    offlineDouble: 0,
    sunsetBoost: 0,
    instantTravel: 0,
    cleanPlanet: 0,
  };
}

export function createNewSave(now = Date.now()): GameSave {
  return {
    version: 1,
    starlight: 36,
    roseLevel: 1,
    sunsets: 0,
    sunsetCelebrated: false,
    baobabs: [],
    nextBaobabAt: now + randRange(10_000, 16_000),
    volcanoes: defaultVolcanoes(),
    travel: { destId: null, startedAt: 0, endsAt: 0 },
    postcards: [],
    completedDestinations: [],
    lastTickAt: now,
    muted: false,
    onboardingDone: false,
    roseWaterAt: 0,
    volcanoBoostUntil: 0,
    sunsetBoostUntil: 0,
    daily: defaultDaily(now),
    chapter1Complete: false,
    chapter2Complete: false,
    chapter1Beat: 'book',
    chapter2Beat: 'crash',
    chapter1Drawings: {},
    chapter1Dream: '',
    chapter1Prompt: '',
    sheepBoxOnPlanet: false,
    chapter1IntroSeen: false,
    homeGuideDone: false,
    speechEnabled: false,
  };
}

const OLD_CHAPTER2_BEATS = new Set([
  'crash',
  'meet-surprise',
  'meet-prince',
  'make-box',
  'box-cheer',
  'picture-book',
  'star-fly',
  'done',
]);

function migrateChapter1Beat(beat?: string): string {
  if (!beat || beat === 'draw-boa') return 'book';
  if (beat === 'adult-reply') return 'adult-hat';
  if (OLD_CHAPTER2_BEATS.has(beat) || beat.startsWith('draw-sheep') || beat.startsWith('react-sheep')) {
    return 'chapter1-book';
  }
  return beat;
}

function migrateChapter2Beat(oldBeat?: string, chapter2Beat?: string): string {
  if (chapter2Beat) return migrateJourneyBeat(chapter2Beat);
  if (!oldBeat) return 'crash';
  if (OLD_CHAPTER2_BEATS.has(oldBeat) || oldBeat.startsWith('draw-sheep') || oldBeat.startsWith('react-sheep')) {
    return migrateJourneyBeat(oldBeat);
  }
  return 'crash';
}

export class GameState {
  save: GameSave;
  offline: OfflineReport | null = null;
  lastRate = 0;

  constructor(now = Date.now()) {
    this.save = this.load(now);
    this.refreshDaily(now);
    this.offline = this.applyOffline(now);
    this.lastRate = this.starlightPerSecond(now);
  }

  get rose() {
    return roseStage(this.save.roseLevel);
  }

  get traveling(): boolean {
    return this.save.travel.destId !== null;
  }

  destination(id: DestinationId) {
    return DESTINATIONS.find((d) => d.id === id)!;
  }

  postcardsFor(id: DestinationId) {
    return POSTCARDS.filter((p) => p.destId === id);
  }

  collectedCount(id: DestinationId): number {
    return this.postcardsFor(id).filter((p) => this.save.postcards.includes(p.id)).length;
  }

  offlineHours(): number {
    const extra = this.save.completedDestinations.includes('lamplighter') ? 2 : 0;
    return this.rose.offlineHours + extra;
  }

  starlightPerSecond(now = Date.now()): number {
    let rate = this.rose.output;
    if (this.save.completedDestinations.includes('fox')) rate *= 1.15;
    if (now < this.save.volcanoBoostUntil) rate *= 1 + VOLCANO_BOOST;
    if (now < this.save.sunsetBoostUntil) rate *= 2;
    const penalty = Math.min(0.9, this.save.baobabs.length * BAOBAB_PENALTY);
    rate *= 1 - penalty;
    this.lastRate = rate;
    return rate;
  }

  tick(now = Date.now()): { gained: number; events: string[] } {
    this.refreshDaily(now);
    const dt = Math.max(0, (now - this.save.lastTickAt) / 1000);
    this.save.lastTickAt = now;
    const gained = this.starlightPerSecond(now) * dt;
    this.save.starlight += gained;
    const events: string[] = [];

    if (this.save.baobabs.length < MAX_BAOBABS && now >= this.save.nextBaobabAt) {
      this.spawnBaobab(now);
      events.push('baobab');
    }

    for (const volcano of this.save.volcanoes) {
      if (volcano.extinct) continue;
      volcano.ash = Math.min(1, volcano.ash + dt * 0.018);
    }

    if (this.traveling && now >= this.save.travel.endsAt) {
      const result = this.finishTravel(now);
      if (result.message) events.push(result.message);
    }

    return { gained, events };
  }

  waterRose(now = Date.now()): ActionResult {
    if (now - this.save.roseWaterAt < ROSE_WATER_COOLDOWN_MS) {
      return { ok: false, message: '玫瑰刚刚喝过水，稍后再来照料吧。' };
    }
    this.save.roseWaterAt = now;
    const bonus = 10 + this.save.roseLevel * 6;
    this.save.starlight += bonus;
    return { ok: true, message: '你轻轻浇了水，玫瑰把星光还给了你。', starlightDelta: bonus };
  }

  upgradeRose(): ActionResult {
    if (this.save.roseLevel >= 5) {
      return { ok: false, message: '玫瑰已经是独一无二的那一朵了。' };
    }
    const cost = upgradeCost(this.save.roseLevel);
    if (this.save.starlight < cost) {
      return { ok: false, message: '星光还不够，再等等日落吧。' };
    }
    this.save.starlight -= cost;
    this.save.roseLevel += 1;
    const stage = this.rose;
    return { ok: true, message: `玫瑰长成了 Lv.${stage.level} ${stage.name}` };
  }

  uprootBaobab(id: string, now = Date.now()): ActionResult {
    const idx = this.save.baobabs.findIndex((b) => b.id === id);
    if (idx < 0) return { ok: false, message: '这株幼苗已经不在了。' };
    this.save.baobabs.splice(idx, 1);
    let reward = this.starlightPerSecond(now) * BAOBAB_REWARD_SECONDS;
    if (this.save.completedDestinations.includes('desert')) reward *= 1.25;
    this.save.starlight += reward;
    if (this.save.baobabs.length < MAX_BAOBABS) {
      this.save.nextBaobabAt = Math.min(this.save.nextBaobabAt, now + randRange(45_000, 75_000));
    }
    return {
      ok: true,
      message: '你拔掉了猴面包树幼苗，星球重新透气了。',
      starlightDelta: reward,
    };
  }

  cleanVolcano(id: string, now = Date.now()): ActionResult {
    const volcano = this.save.volcanoes.find((v) => v.id === id);
    if (!volcano) return { ok: false, message: '找不到这座火山。' };
    if (volcano.extinct) return { ok: false, message: '这座火山已经沉睡，不必清扫。' };
    if (volcano.ash < 0.18) return { ok: false, message: '火山口还很干净。' };
    volcano.ash = 0;
    this.save.volcanoBoostUntil = now + VOLCANO_BOOST_MS;
    return { ok: true, message: '烟灰散去，暖风让玫瑰更亮了 15 分钟。' };
  }

  startTravel(id: DestinationId, now = Date.now()): ActionResult {
    const dest = this.destination(id);
    if (this.save.roseLevel < dest.unlockLevel) {
      return { ok: false, message: `玫瑰升到 Lv.${dest.unlockLevel} 后才能出发。` };
    }
    if (this.traveling) return { ok: false, message: '小王子还在旅途中。' };
    if (this.collectedCount(id) >= 4) {
      return { ok: false, message: '这处风景的明信片已经集齐了。' };
    }
    if (this.save.starlight < dest.cost) {
      return { ok: false, message: '星光不够支付这次远行。' };
    }
    this.save.starlight -= dest.cost;
    this.save.travel = {
      destId: id,
      startedAt: now,
      endsAt: now + dest.durationMs,
    };
    return { ok: true, message: `小王子乘着候鸟飞向${dest.name}。` };
  }

  finishTravel(_now = Date.now()): ActionResult {
    const destId = this.save.travel.destId;
    if (!destId) return { ok: false, message: '' };
    this.save.travel = { destId: null, startedAt: 0, endsAt: 0 };
    const remaining = this.postcardsFor(destId).filter((p) => !this.save.postcards.includes(p.id));
    let drawn: PostcardId | null = null;
    if (remaining.length > 0) {
      drawn = remaining[Math.floor(Math.random() * remaining.length)].id;
      this.save.postcards.push(drawn);
    }
    const dest = this.destination(destId);
    if (this.collectedCount(destId) >= 4 && !this.save.completedDestinations.includes(destId)) {
      this.save.completedDestinations.push(destId);
      return {
        ok: true,
        message: `集齐了${dest.name}的明信片，B612 多了一处${dest.propName}。${dest.rewardText}。`,
      };
    }
    const card = POSTCARDS.find((p) => p.id === drawn);
    return {
      ok: true,
      message: card ? `候鸟带回一张明信片：${card.title}` : `小王子从${dest.name}回来了。`,
    };
  }

  noteSunset(): { counted: boolean; milestone: boolean } {
    this.save.sunsets += 1;
    const milestone = this.save.sunsets >= SUNSET_MILESTONE && !this.save.sunsetCelebrated;
    if (milestone) this.save.sunsetCelebrated = true;
    return { counted: true, milestone };
  }

  claimOffline(double: boolean, now = Date.now()): ActionResult {
    if (!this.offline) return { ok: false, message: '没有待领取的离线星光。' };
    if (double) {
      if (this.save.daily.offlineDouble >= 3) {
        return { ok: false, message: '今天的离线加倍次数已经用完。' };
      }
      this.save.daily.offlineDouble += 1;
      this.save.starlight += this.offline.earned;
    }
    this.offline = null;
    this.save.lastTickAt = now;
    return { ok: true, message: double ? '离线星光已经加倍收下。' : '欢迎回到 B612。' };
  }

  useSunsetBoost(now = Date.now()): ActionResult {
    if (this.save.daily.sunsetBoost >= 2) {
      return { ok: false, message: '今天的日落加速次数已经用完。' };
    }
    this.save.daily.sunsetBoost += 1;
    this.save.sunsetBoostUntil = Math.max(this.save.sunsetBoostUntil, now) + SUNSET_BOOST_MS;
    return { ok: true, message: '暖金色的光铺开了，30 分钟内产出加倍。' };
  }

  useInstantTravel(now = Date.now()): ActionResult {
    if (!this.traveling) return { ok: false, message: '现在没有进行中的远行。' };
    if (this.save.daily.instantTravel >= 3) {
      return { ok: false, message: '今天的顺风次数已经用完。' };
    }
    this.save.daily.instantTravel += 1;
    this.save.travel.endsAt = now;
    return this.finishTravel(now);
  }

  useCleanPlanet(now = Date.now()): ActionResult {
    if (this.save.daily.cleanPlanet >= 2) {
      return { ok: false, message: '今天的一键清扫次数已经用完。' };
    }
    const dirtyVolcanoes = this.save.volcanoes.filter((v) => !v.extinct && v.ash >= 0.18);
    if (this.save.baobabs.length === 0 && dirtyVolcanoes.length === 0) {
      return { ok: false, message: '星球现在很干净。' };
    }
    this.save.daily.cleanPlanet += 1;
    let gained = 0;
    const ids = this.save.baobabs.map((b) => b.id);
    for (const id of ids) {
      const result = this.uprootBaobab(id, now);
      gained += result.starlightDelta ?? 0;
    }
    for (const volcano of dirtyVolcanoes) {
      volcano.ash = 0;
    }
    if (dirtyVolcanoes.length > 0) {
      this.save.volcanoBoostUntil = now + VOLCANO_BOOST_MS;
    }
    return {
      ok: true,
      message: '星球被轻轻扫干净了。',
      starlightDelta: gained,
    };
  }

  persist(now = Date.now()): void {
    this.save.lastTickAt = now;
    localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
  }

  private spawnBaobab(now: number): void {
    for (let i = 0; i < 18; i += 1) {
      const lat = randRange(-0.95, 0.95);
      const lon = randRange(-Math.PI, Math.PI);
      const tooClose =
        Math.hypot(lat - 0.38, lon - 1.22) < 0.38 ||
        this.save.volcanoes.some((v) => Math.hypot(lat - v.lat, lon - v.lon) < 0.32) ||
        this.save.baobabs.some((b) => Math.hypot(lat - b.lat, lon - b.lon) < 0.28);
      if (tooClose) continue;
      this.save.baobabs.push({
        id: `bao-${now}-${Math.floor(Math.random() * 9999)}`,
        lat,
        lon,
        bornAt: now,
      });
      this.save.nextBaobabAt = now + randRange(45_000, 75_000);
      return;
    }
    this.save.nextBaobabAt = now + 12_000;
  }

  private load(now: number): GameSave {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return createNewSave(now);
      const parsed = JSON.parse(raw) as GameSave;
      if (parsed.version !== 1) return createNewSave(now);
      const fresh = createNewSave(now);
      return {
        ...fresh,
        ...parsed,
        volcanoes: parsed.volcanoes?.length ? parsed.volcanoes : defaultVolcanoes(),
        daily: parsed.daily ?? defaultDaily(now),
        travel: parsed.travel ?? fresh.travel,
        baobabs: parsed.baobabs ?? [],
        postcards: parsed.postcards ?? [],
        completedDestinations: parsed.completedDestinations ?? [],
        chapter1Complete: Boolean(
          parsed.chapter1Complete ||
            parsed.chapter2Complete ||
            migrateChapter2Beat(parsed.chapter1Beat, parsed.chapter2Beat) !== 'crash' ||
            parsed.chapter1Beat === 'crash',
        ),
        chapter2Complete: Boolean(parsed.chapter2Complete || parsed.chapter1Complete),
        chapter1Beat: migrateChapter1Beat(parsed.chapter1Beat),
        chapter2Beat: migrateChapter2Beat(parsed.chapter1Beat, parsed.chapter2Beat),
        chapter1Drawings: parsed.chapter1Drawings ?? {},
        chapter1Dream: parsed.chapter1Dream ?? '',
        chapter1Prompt: parsed.chapter1Prompt ?? '',
        sheepBoxOnPlanet: Boolean(parsed.sheepBoxOnPlanet || parsed.chapter2Complete || parsed.chapter1Complete),
        chapter1IntroSeen: Boolean(parsed.chapter1IntroSeen),
        homeGuideDone: Boolean(parsed.homeGuideDone),
        speechEnabled: Boolean(parsed.speechEnabled),
      };
    } catch {
      return createNewSave(now);
    }
  }

  private applyOffline(now: number): OfflineReport | null {
    const elapsedMs = now - this.save.lastTickAt;
    if (elapsedMs < 45_000) {
      this.save.lastTickAt = now;
      return null;
    }
    const capSeconds = this.offlineHours() * 3600;
    const seconds = Math.min(elapsedMs / 1000, capSeconds);
    const earned = this.starlightPerSecond(now) * seconds;
    this.save.starlight += earned;
    this.save.lastTickAt = now;
    return {
      seconds,
      earned,
      capped: elapsedMs / 1000 > capSeconds,
    };
  }

  private refreshDaily(now: number): void {
    const key = todayKey(now);
    if (this.save.daily.date !== key) {
      this.save.daily = defaultDaily(now);
    }
  }
}
