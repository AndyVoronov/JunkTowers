// ── Game Constants ──

export const CELL_SIZE = 40;
export const BASE_GAME_WIDTH = 1280;
export const BASE_GAME_HEIGHT = 720;

/** Debris types that fall from the breach */
export enum DebrisType {
  ARMOR_PLATE = 'armor_plate',     // → Barricade (wall)
  LAS_CANNON = 'las_cannon',       // → Lasgun turret (single target)
  ROCKET_ENGINE = 'rocket_engine',  // → Rokkit launcher (AOE)
  SHIELD_GEN = 'shield_gen',        // → Force field (buff nearby)
  GROT_TRAP = 'grot_trap',          // → Trap (slow enemies)
}

/** Debris config */
export const DEBRIS_CONFIG: Record<DebrisType, {
  label: string;
  color: number;
  towerRange: number;
  towerDamage: number;
  towerFireRate: number; // shots per second
  special?: string;
}> = {
  [DebrisType.ARMOR_PLATE]: {
    label: 'Бронеплита',
    color: 0x667788,
    towerRange: 0,
    towerDamage: 0,
    towerFireRate: 0,
    special: 'wall',
  },
  [DebrisType.LAS_CANNON]: {
    label: 'Лазганнер',
    color: 0xff3333,
    towerRange: 200,
    towerDamage: 15,
    towerFireRate: 2,
  },
  [DebrisType.ROCKET_ENGINE]: {
    label: 'Роккит',
    color: 0xff8800,
    towerRange: 180,
    towerDamage: 40,
    towerFireRate: 0.5,
    special: 'aoe',
  },
  [DebrisType.SHIELD_GEN]: {
    label: 'Сила-поле',
    color: 0x3388ff,
    towerRange: 150,
    towerDamage: 0,
    towerFireRate: 0,
    special: 'buff',
  },
  [DebrisType.GROT_TRAP]: {
    label: 'Капкан',
    color: 0x88aa33,
    towerRange: 80,
    towerDamage: 0,
    towerFireRate: 0,
    special: 'slow',
  },
};

/** Tower types */
export enum TowerType {
  BARRICADE = 'barricade',
  LASGUNNER = 'lasgunner',
  ROKKIT = 'rokkitter',
  SHIELD = 'shield',
  TRAP = 'trap',
}

export const TOWER_DEBRIS_MAP: Record<DebrisType, TowerType> = {
  [DebrisType.ARMOR_PLATE]: TowerType.BARRICADE,
  [DebrisType.LAS_CANNON]: TowerType.LASGUNNER,
  [DebrisType.ROCKET_ENGINE]: TowerType.ROKKIT,
  [DebrisType.SHIELD_GEN]: TowerType.SHIELD,
  [DebrisType.GROT_TRAP]: TowerType.TRAP,
};

/** Enemy types by chapter */
export enum EnemyType {
  GUARDSMAN = 'guardsman',
  TYRANID = 'tyranid',
  ELDAR = 'eldar',
  CHAOS = 'chaos',
}

export const ENEMY_CONFIG: Record<EnemyType, {
  label: string;
  color: number;
  hp: number;
  speed: number;
  damage: number;
  attackTower: boolean; // whether they attack towers
  special?: string;
}> = {
  [EnemyType.GUARDSMAN]: {
    label: 'Гвардеец',
    color: 0xcc8833,
    hp: 80,
    speed: 40,
    damage: 5,
    attackTower: false,
  },
  [EnemyType.TYRANID]: {
    label: 'Тиранид',
    color: 0x8833cc,
    hp: 30,
    speed: 70,
    damage: 8,
    attackTower: true,
  },
  [EnemyType.ELDAR]: {
    label: 'Эльдар',
    color: 0x33cccc,
    hp: 50,
    speed: 55,
    damage: 12,
    attackTower: false,
    special: 'teleport',
  },
  [EnemyType.CHAOS]: {
    label: 'Хаосит',
    color: 0xcc33cc,
    hp: 100,
    speed: 35,
    damage: 10,
    attackTower: false,
    special: 'debuff',
  },
};

/** Game config */
export interface GameConfig {
  mapWidth: number;
  mapHeight: number;
  maxWave: number;
  enemyType: EnemyType;
  buildSlots: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  mapWidth: 20,
  mapHeight: 14,
  maxWave: 5,
  enemyType: EnemyType.GUARDSMAN,
  buildSlots: 12,
};
