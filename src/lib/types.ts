export const STAT_KEYS = [
  "body",
  "ration",
  "will",
  "influence",
  "heat",
  "infection",
] as const;

export type StatKey = (typeof STAT_KEYS)[number];

export type Stats = Record<StatKey, number>;

export type StatMods = Partial<Record<StatKey, number>>;

export type EventCondition = {
  min?: StatMods;
  max?: StatMods;
  tagsAny?: string[];
  tagsAll?: string[];
  notTags?: string[];
};

export type Origin = {
  id: string;
  name: string;
  caption: string;
  stats: StatMods;
  tags: string[];
};

export type Talent = {
  id: string;
  name: string;
  caption: string;
  stats: StatMods;
  tags: string[];
};

export type SoloChoice = {
  id: string;
  label: string;
  outcome: string;
  effects: StatMods;
  years?: number;
  addTags?: string[];
};

export type SoloEvent = {
  id: string;
  title: string;
  text: string;
  age: [number, number];
  weight: number;
  tags: string[];
  condition?: EventCondition;
  choices: SoloChoice[];
  source?: "core" | "review";
};

export type SoloEnding = {
  id: string;
  title: string;
  tone: "glory" | "ruin" | "exile" | "survival";
  text: string;
};

export type SoloHistoryItem = {
  age: number;
  title: string;
  choice: string;
  outcome: string;
  effects: StatMods;
};

export type SoloState = {
  age: number;
  stats: Stats;
  flags: string[];
  originId: string;
  talentIds: string[];
  history: SoloHistoryItem[];
  activeEvent?: SoloEvent;
  ending?: SoloEnding;
  visitedEventIds: string[];
};

export type ReviewOrigin = "ai" | "player" | "lore";

export type ReviewStatus = "pending" | "approved" | "rejected";

export type ReviewEvent = {
  id: string;
  title: string;
  text: string;
  choices: string[];
  origin: ReviewOrigin;
  up: number;
  down: number;
  tags: string[];
  createdAt: string;
  status?: ReviewStatus;
};

export type AiChoice = {
  id: string;
  label: string;
  result: string;
  effects: StatMods;
  addTags?: string[];
};

export type AiScene = {
  id: string;
  title: string;
  text: string;
  choices: AiChoice[];
};

export type AiLogItem = {
  turn: number;
  title: string;
  text: string;
  choice: string;
  result: string;
  effects: StatMods;
};

export type AiBackground = {
  id: string;
  name: string;
  caption: string;
  stats: Stats;
  tags: string[];
};

export type AiGeneratedOpening = {
  background: AiBackground & {
    age?: number;
  };
  scene: AiScene;
};

export type AiRun = {
  id: string;
  backgroundId: string;
  turn: number;
  age: number;
  stats: Stats;
  tags: string[];
  current?: AiScene;
  log: AiLogItem[];
  ending?: SoloEnding;
};

export type AiProviderConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
};

export type AiSceneResponse = {
  scene: AiScene;
  provider: "server" | "user" | "local-fallback";
  warning?: string;
};

export type AiOpeningResponse = {
  opening: AiGeneratedOpening;
  provider: "server" | "user" | "local-fallback";
  warning?: string;
};

export type AiHealth = {
  hasServerKey: boolean;
  defaultModel: string;
  allowClientModel: boolean;
};

export type AdminAiSettings = {
  baseUrl: string;
  model: string;
  allowClientModel: boolean;
  hasServerKey: boolean;
  secretSource: "file" | "env" | "none";
};

export type AdminState = {
  username: string;
  settings: AdminAiSettings;
  reviewEvents: ReviewEvent[];
  dataFile: string;
};

export type AdminBootstrap = {
  needsSetup: boolean;
  hiddenPath: string;
};
