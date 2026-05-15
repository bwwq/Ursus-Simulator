import {
  STAT_KEYS,
  type EventCondition,
  type ReviewEvent,
  type SoloChoice,
  type SoloEnding,
  type SoloEvent,
  type SoloState,
  type StatKey,
  type StatMods,
  type Stats,
} from "@/lib/types";
import {
  baseStats,
  coreEvents,
  endings,
  origins,
  statLabels,
  talents,
} from "@/data/soloData";

const maxStat = 100;
const minStat = 0;

export const allocatableStats = [
  "body",
  "ration",
  "will",
  "influence",
] as const;

export type AllocatableStat = (typeof allocatableStats)[number];

export const setupPointBudget = 18;

export const defaultAllocation: Pick<Stats, "body" | "ration" | "will" | "influence"> = {
  body: 5,
  ration: 4,
  will: 5,
  influence: 4,
};

export function clampValue(value: number) {
  return Math.max(minStat, Math.min(maxStat, Math.round(value)));
}

export function clampStats(stats: Stats): Stats {
  return {
    body: clampValue(stats.body),
    ration: clampValue(stats.ration),
    will: clampValue(stats.will),
    influence: clampValue(stats.influence),
    heat: clampValue(stats.heat),
    infection: clampValue(stats.infection),
  };
}

export function applyMods(stats: Stats, mods: StatMods): Stats {
  return clampStats({
    body: stats.body + (mods.body ?? 0),
    ration: stats.ration + (mods.ration ?? 0),
    will: stats.will + (mods.will ?? 0),
    influence: stats.influence + (mods.influence ?? 0),
    heat: stats.heat + (mods.heat ?? 0),
    infection: stats.infection + (mods.infection ?? 0),
  });
}

export function mergeStatMods(...modsList: StatMods[]): StatMods {
  const merged: StatMods = {};

  for (const key of STAT_KEYS) {
    const value = modsList.reduce((sum, mods) => sum + (mods[key] ?? 0), 0);
    if (value !== 0) {
      merged[key] = value;
    }
  }

  return merged;
}

export function agePressureMods(age: number): StatMods {
  if (age < 36) {
    return {};
  }

  const stage = Math.floor((age - 36) / 6) + 1;

  return {
    body: -Math.min(12, stage),
    ration: -Math.min(8, Math.floor(stage / 2)),
    will: -Math.min(6, Math.floor((stage - 1) / 2)),
  };
}

export function modText(mods: StatMods) {
  const entries = Object.entries(mods) as [StatKey, number][];

  if (entries.length === 0) {
    return "无变化";
  }

  return entries
    .filter(([, value]) => value !== 0)
    .map(([key, value]) => `${statLabels[key]}:${value > 0 ? "+" : ""}${value}`)
    .join("  ");
}

function unique(values: string[]) {
  return Array.from(new Set(values));
}

function hasTags(tags: string[], wanted?: string[]) {
  if (!wanted || wanted.length === 0) {
    return true;
  }

  return wanted.every((tag) => tags.includes(tag));
}

function hasAnyTag(tags: string[], wanted?: string[]) {
  if (!wanted || wanted.length === 0) {
    return true;
  }

  return wanted.some((tag) => tags.includes(tag));
}

function inRange(stats: Stats, min?: StatMods, max?: StatMods) {
  const statKeys = Object.keys(stats) as StatKey[];

  return statKeys.every((key) => {
    const minValue = min?.[key];
    const maxValue = max?.[key];

    if (typeof minValue === "number" && stats[key] < minValue) {
      return false;
    }

    if (typeof maxValue === "number" && stats[key] > maxValue) {
      return false;
    }

    return true;
  });
}

function meetsCondition(condition: EventCondition | undefined, state: SoloState) {
  if (!condition) {
    return true;
  }

  if (!inRange(state.stats, condition.min, condition.max)) {
    return false;
  }

  if (!hasTags(state.flags, condition.tagsAll)) {
    return false;
  }

  if (!hasAnyTag(state.flags, condition.tagsAny)) {
    return false;
  }

  if (condition.notTags?.some((tag) => state.flags.includes(tag))) {
    return false;
  }

  return true;
}

function eventScore(event: SoloEvent, state: SoloState) {
  const tagHits = event.tags.filter((tag) => state.flags.includes(tag)).length;
  const sourceBonus = event.source === "review" ? 2 : 0;
  return Math.max(1, event.weight + tagHits * 4 + sourceBonus);
}

function weightedPick(events: SoloEvent[], state: SoloState) {
  const total = events.reduce((sum, event) => sum + eventScore(event, state), 0);
  let roll = Math.random() * total;

  for (const event of events) {
    roll -= eventScore(event, state);
    if (roll <= 0) {
      return event;
    }
  }

  return events[0];
}

function matchesEventAge(event: SoloEvent, age: number, allowMatureOverflow = false) {
  if (age < event.age[0]) {
    return false;
  }

  if (age <= event.age[1]) {
    return true;
  }

  return allowMatureOverflow && event.age[1] >= 34;
}

function reviewChoiceEffects(index: number): StatMods {
  const patterns: StatMods[] = [
    { will: 4, influence: 3, heat: 5, ration: -2 },
    { ration: 5, body: -2, heat: 2 },
    { heat: -3, will: -1, influence: -1 },
    { influence: 5, heat: 7, infection: 2 },
  ];

  return patterns[index] ?? { will: 2, heat: 2 };
}

export function reviewEventToSoloEvent(event: ReviewEvent): SoloEvent {
  return {
    id: `review-${event.id}`,
    title: event.title,
    text: event.text,
    age: [10, 36],
    weight: event.origin === "ai" ? 6 : 5,
    tags: event.tags.length > 0 ? event.tags : ["city"],
    source: "review",
    choices: event.choices.slice(0, 4).map((choice, index) => ({
      id: `${event.id}-${index}`,
      label: choice,
      outcome:
        index === 0
          ? "你把这件事推向人群，风雪里多出几双愿意同行的脚。"
          : index === 1
            ? "你选择先保住自己，代价被记在某个人的眼睛里。"
            : index === 2
              ? "你绕开了危险，也绕开了一次改变命运的机会。"
              : "你赌了一把更锋利的办法，消息比你跑得更快。",
      effects: reviewChoiceEffects(index),
      addTags: index === 0 || index === 3 ? ["organizer"] : undefined,
    })),
  };
}

export function buildEventPool(reviewEvents: ReviewEvent[]) {
  return [
    ...coreEvents,
    ...reviewEvents
      .filter((event) => event.origin !== "lore")
      .map((event) => reviewEventToSoloEvent(event)),
  ];
}

export function chooseNextEvent(state: SoloState, reviewEvents: ReviewEvent[]) {
  const pool = buildEventPool(reviewEvents);
  const freshEvents = pool.filter(
    (event) =>
      matchesEventAge(event, state.age) &&
      meetsCondition(event.condition, state) &&
      !state.visitedEventIds.includes(event.id),
  );
  const matureFreshEvents = pool.filter(
    (event) =>
      matchesEventAge(event, state.age, true) &&
      meetsCondition(event.condition, state) &&
      !state.visitedEventIds.includes(event.id),
  );
  const currentAgeEvents = pool.filter(
    (event) =>
      matchesEventAge(event, state.age) &&
      meetsCondition(event.condition, state),
  );
  const matureEvents = pool.filter(
    (event) =>
      matchesEventAge(event, state.age, true) &&
      meetsCondition(event.condition, state),
  );
  const candidates =
    freshEvents.length > 0
      ? freshEvents
      : matureFreshEvents.length > 0
        ? matureFreshEvents
        : currentAgeEvents.length > 0
          ? currentAgeEvents
          : matureEvents;

  return weightedPick(candidates.length > 0 ? candidates : coreEvents, state);
}

function findEnding(state: SoloState): SoloEnding | undefined {
  if (state.stats.body <= 1 || state.stats.ration <= 1) {
    return state.age >= 45 ? endings.oldAge ?? endings.street : endings.street;
  }

  if (state.stats.heat >= 100 && state.stats.influence < 72) {
    return endings.execution;
  }

  if (state.stats.infection >= 100 && state.stats.influence < 68) {
    return endings.quarantine;
  }

  if (
    state.age >= 18 &&
    state.stats.will >= 62 &&
    state.stats.influence >= 72 &&
    state.stats.heat >= 48 &&
    state.flags.some((tag) => ["uprising", "armed", "rebel"].includes(tag))
  ) {
    return endings.crown;
  }

  if (
    state.age >= 22 &&
    state.stats.influence >= 78 &&
    state.stats.heat <= 42 &&
    state.flags.includes("bureaucrat")
  ) {
    return endings.reformer;
  }

  if (
    state.age >= 20 &&
    state.stats.infection >= 68 &&
    state.stats.will >= 58 &&
    state.flags.some((tag) => ["fugitive", "rebel", "sympathizer"].includes(tag))
  ) {
    return endings.reunion;
  }

  if (state.age >= 30 && state.stats.ration >= 70 && state.stats.influence >= 50) {
    return endings.broker;
  }

  return undefined;
}

export function createSoloState(
  originId: string,
  talentIds: string[],
  allocation: Pick<Stats, "body" | "ration" | "will" | "influence">,
  reviewEvents: ReviewEvent[],
): SoloState {
  const origin = origins.find((item) => item.id === originId) ?? origins[0];
  const pickedTalents = talents.filter((talent) => talentIds.includes(talent.id));
  const allocatedStats: StatMods = {
    body: allocation.body,
    ration: allocation.ration,
    will: allocation.will,
    influence: allocation.influence,
  };

  const mods: StatMods[] = [
    origin.stats,
    allocatedStats,
    ...pickedTalents.map((talent) => talent.stats),
  ];
  const stats = mods.reduce<Stats>(
    (current, statMods) => applyMods(current, statMods),
    baseStats,
  );

  const flags = unique([
    ...origin.tags,
    ...pickedTalents.flatMap((talent) => talent.tags),
  ]);

  const state: SoloState = {
    age: 8,
    stats,
    flags,
    originId: origin.id,
    talentIds: pickedTalents.map((talent) => talent.id),
    history: [],
    visitedEventIds: [],
  };

  const activeEvent = chooseNextEvent(state, reviewEvents);

  return {
    ...state,
    activeEvent,
    visitedEventIds: [activeEvent.id],
  };
}

export function resolveSoloChoice(
  state: SoloState,
  choiceId: string,
  reviewEvents: ReviewEvent[],
): SoloState {
  if (!state.activeEvent || state.ending) {
    return state;
  }

  const choice =
    state.activeEvent.choices.find((item) => item.id === choiceId) ??
    state.activeEvent.choices[0];
  const nextAge = state.age + (choice.years ?? 1);
  const effects = mergeStatMods(choice.effects, agePressureMods(nextAge));
  const nextState: SoloState = {
    ...state,
    age: nextAge,
    stats: applyMods(state.stats, effects),
    flags: unique([...state.flags, ...(choice.addTags ?? [])]),
    history: [
      {
        age: state.age,
        title: state.activeEvent.title,
        choice: choice.label,
        outcome: choice.outcome,
        effects,
      },
      ...state.history,
    ].slice(0, 40),
  };
  const ending = findEnding(nextState);

  if (ending) {
    return {
      ...nextState,
      activeEvent: undefined,
      ending,
    };
  }

  const activeEvent = chooseNextEvent(nextState, reviewEvents);

  return {
    ...nextState,
    activeEvent,
    visitedEventIds: unique([...nextState.visitedEventIds, activeEvent.id]),
  };
}

export function choicePreview(choice: SoloChoice) {
  const visible = Object.entries(choice.effects)
    .filter(([, value]) => value !== 0)
    .map(
      ([key, value]) =>
        `${statLabels[key as StatKey]} ${Number(value) > 0 ? "+" : ""}${value}`,
    );

  return visible.length > 0 ? visible.join(" / ") : "无显著变化";
}
