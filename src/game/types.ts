export type DestinationId = 'fox' | 'lamplighter' | 'desert';

export type PostcardId = string;

export interface BaobabSave {
  id: string;
  lat: number;
  lon: number;
  bornAt: number;
}

export interface VolcanoSave {
  id: string;
  lat: number;
  lon: number;
  extinct: boolean;
  ash: number;
}

export interface TravelSave {
  destId: DestinationId | null;
  startedAt: number;
  endsAt: number;
}

export interface DailySave {
  date: string;
  offlineDouble: number;
  sunsetBoost: number;
  instantTravel: number;
  cleanPlanet: number;
}

export interface OfflineReport {
  seconds: number;
  earned: number;
  capped: boolean;
}

export interface Chapter1Drawings {
  boa?: string;
  boaXray?: string;
  sheep1?: string;
  sheep2?: string;
  sheep3?: string;
}

export interface GameSave {
  version: 1;
  starlight: number;
  roseLevel: number;
  sunsets: number;
  sunsetCelebrated: boolean;
  baobabs: BaobabSave[];
  nextBaobabAt: number;
  volcanoes: VolcanoSave[];
  travel: TravelSave;
  postcards: PostcardId[];
  completedDestinations: DestinationId[];
  lastTickAt: number;
  muted: boolean;
  onboardingDone: boolean;
  roseWaterAt: number;
  volcanoBoostUntil: number;
  sunsetBoostUntil: number;
  daily: DailySave;
  chapter1Complete: boolean;
  chapter2Complete: boolean;
  chapter1Beat: string;
  chapter2Beat?: string;
  chapter1Drawings: Chapter1Drawings;
  chapter1Dream: string;
  chapter1Prompt: string;
  sheepBoxOnPlanet: boolean;
  chapter1IntroSeen: boolean;
  homeGuideDone: boolean;
  speechEnabled: boolean;
}

export interface DestinationDef {
  id: DestinationId;
  name: string;
  unlockLevel: number;
  cost: number;
  durationMs: number;
  rewardText: string;
  propName: string;
}

export interface PostcardDef {
  id: PostcardId;
  destId: DestinationId;
  title: string;
  quote: string;
}

export interface RoseStage {
  level: number;
  name: string;
  output: number;
  offlineHours: number;
}

export type PickKind = 'rose' | 'baobab' | 'volcano' | 'prince' | 'prop' | 'sheepbox';

export interface PickHit {
  kind: PickKind;
  id: string;
}
