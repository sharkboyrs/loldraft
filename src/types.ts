export type Role = 'top' | 'jungle' | 'mid' | 'adc' | 'support';
export const ROLES: Role[] = ['top', 'jungle', 'mid', 'adc', 'support'];
export const ROLE_LABEL: Record<Role, string> = { top: 'TOP', jungle: 'JNG', mid: 'MID', adc: 'ADC', support: 'SUP' };

export interface Tags {
  classes: string[];
  apShare: number;
  frontline: number;
  engage: number;
  cc: number;
  mobility: number;
  waveclear: number;
  heal: number;
  peel: number;
  poke: number;
  tankShred: number;
  squishy: number;
}
export interface Champion { id: number; slug: string; name: string; img: string; tags: Tags }
export interface RoleStat { w: number; m: number; mu: [number, number, number][] }
export type Stats = Record<Role, Record<string, RoleStat>>;

export interface Build {
  runes: { primary: number; sub: number; perks: number[]; shards: number[] };
  spells: number[];
  start: number[];
  core: number[];
  skills: string[];
  skillPriority: string;
  options: [number, number, number][][];
}
export type Builds = Record<string, Partial<Record<Role, Build>>>;

export interface Item {
  name: string; gold: number; tags: string[]; stats: Record<string, number>;
  into: number; from: number; antiHeal: boolean; cleanse: boolean; boots: boolean;
}
export interface Runes {
  styles: Record<string, { name: string; icon: string }>;
  perks: Record<string, { name: string; icon: string; style: number; slot: number }>;
  shards: Record<string, string>;
  spells: Record<string, { name: string; img: string }>;
}
export interface Meta { ddragon: string; uggPatch: string; rank: string; region: string; fetchedAt: string }

export interface Data {
  champions: Champion[];
  byId: Map<number, Champion>;
  stats: Stats;
  builds: Builds;
  items: Record<string, Item>;
  runes: Runes;
  meta: Meta;
}

export interface Slot { champ: number | null; role: Role }
export interface Draft { allies: Slot[]; enemies: Slot[]; me: number }

export interface Player { mastery: Record<number, number>; recent: Record<number, number> }

export interface Scored { id: number; score: number }
