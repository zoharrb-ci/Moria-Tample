export type Gender = 'female' | 'male';

export type CameraMode = 0 | 1 | 2; // 0: third-person, 1: first-person, 2: top-down

export type LightingMode = 0 | 1 | 2 | 3; // 0: day, 1: sunset, 2: night, 3: dawn

export type ReflectionTag =
  | '#פנינו_אל_המרכז'
  | '#שלב_1_עיגון'
  | '#שלב_2_אי_ודאות'
  | '#שלב_3_איזון'
  | '#שלב_4_מיזוג'
  | '#שער_אינטגרציה';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface HistoricalSource {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  description: string;
  clueNote: string;
  stationTag: string;
}

export interface RiddleItem {
  number: number; // 1..8
  title: string;
  bloomLevel: string;
  difficulty: 'קלה' | 'בינונית' | 'קשה';
  stationId: number | 'entrance' | 'gate';
  tag: ReflectionTag;
  prompt: string;
  question: string;
  options: string[];
  correctIdx: number;
  hint: string;
  insight: string;
}

export interface StationConfig {
  id: number; // 0..3
  codeChar: string;
  color: number;
  hex: string;
  ringName: string;
  name: string;
  subtitle: string;
  tag: ReflectionTag;
  pos: { x: number; z: number };
  somaticTitle: string;
  somaticDurationSec: number;
  exercise: string;
  breathPattern: { inhale: number; hold: number; exhale: number };
  arcadeTitle: string;
  arcadeInstruction: string;
  reflectPrompt: string;
  riddleNumbers: number[];
  sourceIds: string[];
}

export interface DialogueCard {
  id: string;
  tag: string;
  title: string;
  sourceCite: string;
  story: string;
  question: string;
  sourceId: string;
}

export interface LightingPreset {
  id: LightingMode;
  name: string;
  skyHex: number;
  horizonHex: number;
  fogHex: number;
  fogNear: number;
  fogFar: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  keyHex: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  rimHex: number;
  rimIntensity: number;
  exposure: number;
}

export interface ReflectionEntry {
  id: string;
  ownerId: string;
  tag: ReflectionTag;
  title: string;
  text: string;
  riddleNumber: number;
  createdAtMs: number;
  synced: boolean;
}

export interface UserProgressData {
  ownerId: string;
  displayName: string;
  gender: Gender;
  lightingMode: LightingMode;
  completedStations: [boolean, boolean, boolean, boolean];
  riddlesSolved: [boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean];
  gateUnlocked: boolean;
}

export interface SubmissionSummary {
  ownerId: string;
  displayName: string;
  completedStationsCount: number;
  riddlesSolvedCount: number;
  gateUnlocked: boolean;
  reflectionCount: number;
  latestTag: string;
  latestReflection: string;
  updatedAtMs: number;
}

export type ActiveModal =
  | null
  | 'entrance'
  | 'station'
  | 'gate'
  | 'journal'
  | 'dialogue'
  | 'gallery'
  | 'admin'
  | 'riddles';
