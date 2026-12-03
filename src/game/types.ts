export type GameScreen =
  | 'menu'
  | 'playing'
  | 'paused'
  | 'puzzle'
  | 'gameover'
  | 'escaped';

export type KeyId = 'brass_key' | 'iron_key' | 'skeleton_key';

export interface InventoryKey {
  id: KeyId;
  name: string;
  locationHint: string;
  collected: boolean;
}

export interface ClueRecord {
  id: string;
  title: string;
  digit: string;
  room: string;
  description: string;
  found: boolean;
}

export interface GameSettings {
  masterVolume: number; // 0 to 1
  mouseSensitivity: number; // 0.2 to 2.5
  shadowsEnabled: boolean;
}

export type PlayerStance = 'standing' | 'crouching' | 'sprinting';

export interface HudSnapshot {
  battery: number; // 0..100
  stamina: number; // 0..100
  flashlightOn: boolean;
  stance: PlayerStance;
  keys: InventoryKey[];
  clues: ClueRecord[];
  puzzleSolved: boolean;
  batteriesCollected: number;
  elapsedSeconds: number;
  promptText: string | null;
  promptSubtext: string | null;
  toastText: string | null;
  dangerLevel: number; // 0..1 based on monster distance & chase state
  monsterState: 'dormant' | 'patrol' | 'investigate' | 'chase';
  pointerLocked: boolean;
  isSoftwareGl: boolean;
}

export interface SavedGameState {
  playerPos: [number, number, number];
  playerYaw: number;
  playerPitch: number;
  battery: number;
  flashlightOn: boolean;
  collectedKeys: KeyId[];
  collectedBatteries: string[];
  foundClues: string[];
  puzzleSolved: boolean;
  openDoors: string[];
  elapsedSeconds: number;
  monsterPos: [number, number, number];
  monsterState: 'dormant' | 'patrol' | 'investigate' | 'chase';
}

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
  enabled: boolean;
  isDoor?: boolean;
}

export type InteractableType =
  | 'key'
  | 'battery'
  | 'door'
  | 'puzzle_box'
  | 'clue'
  | 'exit_door';

export interface InteractableMeta {
  id: string;
  type: InteractableType;
  label: string;
  sublabel?: string;
  keyId?: KeyId;
  clueId?: string;
}

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.75,
  mouseSensitivity: 1.0,
  shadowsEnabled: true,
};

export const INITIAL_KEYS: InventoryKey[] = [
  {
    id: 'brass_key',
    name: 'Kunci Kuningan',
    locationHint: 'Ruang Keluarga (Sayap Barat)',
    collected: false,
  },
  {
    id: 'iron_key',
    name: 'Kunci Besi Tua',
    locationHint: 'Peti Teka-Teki (Ruang Studi)',
    collected: false,
  },
  {
    id: 'skeleton_key',
    name: 'Kunci Tengkorak',
    locationHint: 'Kamar Tidur Utama (Sayap Timur)',
    collected: false,
  },
];

export const PUZZLE_CODE = '3749';

export const INITIAL_CLUES: ClueRecord[] = [
  {
    id: 'clue_clock',
    title: 'Jam Tua Foyer',
    digit: '3',
    room: 'Foyer Utama',
    description: 'Jarum jam tua berhenti tepat di angka III (3).',
    found: false,
  },
  {
    id: 'clue_mirror',
    title: 'Cermin Retak',
    digit: '7',
    room: 'Kamar Tidur',
    description: 'Coretan darah di cermin membentuk angka 7.',
    found: false,
  },
  {
    id: 'clue_candles',
    title: 'Meja Makan Tua',
    digit: '4',
    room: 'Ruang Makan',
    description: 'Empat (4) lilin hitam tersusun di atas meja makan.',
    found: false,
  },
  {
    id: 'clue_tally',
    title: 'Goresan Dinding Studi',
    digit: '9',
    room: 'Ruang Studi',
    description: 'Sembilan (9) goresan kuku terukir di samping lukisan.',
    found: false,
  },
];
