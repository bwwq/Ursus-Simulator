import { endings } from "@/data/soloData";
import type {
  AiBackground,
  AiChoice,
  AiGeneratedOpening,
  AiRun,
  AiScene,
  SoloEnding,
  Stats,
} from "@/lib/types";
import { agePressureMods, applyMods, clampStats, mergeStatMods } from "@/lib/simulator";

const aiBaseStats: Stats = {
  body: 34,
  ration: 28,
  will: 36,
  influence: 18,
  heat: 8,
  infection: 8,
};

export const aiBackgrounds: AiBackground[] = [
  {
    id: "mine-child",
    name: "矿井逃童",
    caption: "从编号牌下逃出来，掌心还留着源石粉。",
    stats: clampStats({ ...aiBaseStats, body: 29, will: 44, heat: 16, infection: 22 }),
    tags: ["mine", "infected", "fugitive"],
  },
  {
    id: "cadet-scribe",
    name: "自治团书记",
    caption: "会写漂亮字，也会把漂亮字藏进煤灰里。",
    stats: clampStats({ ...aiBaseStats, ration: 22, influence: 28, will: 42, heat: 14 }),
    tags: ["student", "literate", "organizer"],
  },
  {
    id: "minor-heir",
    name: "破落贵族继承人",
    caption: "家徽仍能开几扇门，门后不一定有路。",
    stats: clampStats({ ...aiBaseStats, ration: 40, influence: 36, heat: 18, will: 28 }),
    tags: ["noble", "lettered"],
  },
  {
    id: "black-market-runner",
    name: "黑市跑腿",
    caption: "知道药剂卖给谁，也知道谁会为药剂杀人。",
    stats: clampStats({ ...aiBaseStats, ration: 36, influence: 24, heat: 12 }),
    tags: ["market", "smuggler"],
  },
];

export const aiGeneratedBackgroundId = "ai-generated-opening";

type EpisodeTemplate = {
  id: string;
  title: string;
  text: (run: AiRun) => string;
  choices: Omit<AiChoice, "id">[];
};

const episodes: EpisodeTemplate[] = [
  {
    id: "lamp-census",
    title: "蓝灯清查",
    text: (run) =>
      `第${run.turn + 1}夜，军警把蓝色检测灯挂上棚区门楣。灯光扫到你袖口时短暂闪烁，排队的人群像被冻结的河。`,
    choices: [
      {
        label: "把袖口伸进雪里",
        result: "寒意压住了灯的误报，也压住了你的指尖知觉。",
        effects: { body: -3, infection: 2, heat: -2 },
      },
      {
        label: "让人群一起咳嗽",
        result: "一阵混乱遮住了灯声，几名被点名的人从后门溜走。",
        effects: { influence: 6, will: 4, heat: 7 },
        addTags: ["organizer"],
      },
      {
        label: "交出一张假证",
        result: "假证被收走，真名暂时留在你的喉咙里。",
        effects: { ration: -4, heat: -4, influence: 2 },
      },
      {
        label: "盯住带队军官",
        result: "你记下他的口癖和巡逻路线，危险也记下了你。",
        effects: { will: 5, influence: 2, heat: 6 },
      },
    ],
  },
  {
    id: "frozen-ledger",
    title: "冻住的账本",
    text: () =>
      "粮商的账本被人丢进水槽，第二天冻成一块冰砖。账页里夹着军粮流向，也夹着几户穷人的欠条。",
    choices: [
      {
        label: "敲开冰砖公开账页",
        result: "数字像刀一样摆在街上，饥饿的人终于有了目标。",
        effects: { influence: 8, heat: 9, will: 4 },
        addTags: ["organizer"],
      },
      {
        label: "抽走欠条",
        result: "几户人家少了一根绞索，你少了一半手指温度。",
        effects: { influence: 5, body: -2, ration: -2 },
      },
      {
        label: "卖给工厂主",
        result: "你换来煤票，也换来被人低声咒骂的背影。",
        effects: { ration: 9, influence: -5, will: -3 },
      },
      {
        label: "伪造第二本账",
        result: "真假账本同时流传，城政厅开始互相怀疑。",
        effects: { heat: 5, influence: 7, will: 3 },
        addTags: ["forger"],
      },
    ],
  },
  {
    id: "noble-ball",
    title: "旧宅舞会",
    text: () =>
      "旧贵族宅邸今晚点起十二盏灯，灯外的雪地里排着讨汤的人。你被需要，因为你知道侧门的锁。",
    choices: [
      {
        label: "放讨汤人进厨房",
        result: "银盘撞翻，浓汤第一次流向该流去的地方。",
        effects: { ration: 7, influence: 8, heat: 10 },
        addTags: ["rebel"],
      },
      {
        label: "偷走请柬名单",
        result: "名字比珠宝更值钱，你把它们藏进鞋底。",
        effects: { influence: 9, heat: 5 },
      },
      {
        label: "替主人守门",
        result: "你站在温暖那一侧，直到发现自己的影子留在门外。",
        effects: { ration: 6, heat: -3, will: -5 },
      },
      {
        label: "在舞曲里换掉酒杯",
        result: "几名军官提前退席，第二天巡逻少了一半。",
        effects: { heat: -6, influence: 4, ration: -3 },
      },
    ],
  },
  {
    id: "ash-clinic",
    title: "灰烬诊票",
    text: () =>
      "一张地下诊所的诊票被风吹到你脚边，背面写着三个感染者名字和一个快要暴露的地窖地址。",
    choices: [
      {
        label: "把诊票送回地窖",
        result: "医生没有道谢，只把一卷干净绷带塞给你。",
        effects: { infection: -5, influence: 5, heat: 4 },
        addTags: ["clinic"],
      },
      {
        label: "转移那三个名字",
        result: "你们赶在清查前离开，留下三张空床。",
        effects: { heat: 6, influence: 7, body: -2 },
      },
      {
        label: "把地址烧掉",
        result: "灰烬盖住线索，也盖住求救。",
        effects: { heat: -4, will: -2 },
      },
      {
        label: "顺着名单找同伴",
        result: "名单尽头不是病人，而是一支正在成形的小队。",
        effects: { influence: 8, heat: 8, will: 5 },
        addTags: ["organizer"],
      },
    ],
  },
  {
    id: "barrack-song",
    title: "兵营旧歌",
    text: () =>
      "醉酒老兵在巷口唱起被禁的军歌，歌里有战败、有清洗、有一个被贵族吞掉的帝国。",
    choices: [
      {
        label: "记下歌词",
        result: "歌词在年轻工人之间传开，比传单更难搜身。",
        effects: { influence: 6, will: 6, heat: 5 },
      },
      {
        label: "把他拖进屋里",
        result: "你救了他一顿枪托，他醒来后给你画了军械库草图。",
        effects: { influence: 5, heat: 4, will: 3 },
        addTags: ["armed"],
      },
      {
        label: "向巡逻队举报",
        result: "巡逻队夸你清醒，巷子从此对你装睡。",
        effects: { ration: 5, heat: -6, influence: -5 },
      },
      {
        label: "让孩子们接着唱",
        result: "童声比醉话更难定罪，也更难被忘掉。",
        effects: { will: 7, influence: 7, heat: 7 },
      },
    ],
  },
  {
    id: "moving-wall",
    title: "履带墙下",
    text: () =>
      "移动城市开始低速转向，履带墙边挤满没拿到通行牌的人。有人把婴儿举过头顶，像举着一张不会被批准的证件。",
    choices: [
      {
        label: "抢一辆煤车",
        result: "煤车撞开栅栏，轮印后面跟出一串活人。",
        effects: { body: -4, influence: 7, heat: 10 },
      },
      {
        label: "组织排队换牌",
        result: "秩序没有变出足够的牌，却让踩踏停了下来。",
        effects: { influence: 8, will: 4, heat: 4 },
        addTags: ["organizer"],
      },
      {
        label: "只带自己上车",
        result: "你活着抵达新城区，梦里仍听见墙下的哭声。",
        effects: { ration: 3, heat: -3, will: -4 },
      },
      {
        label: "引爆废旧锅炉",
        result: "爆声让大门停摆三分钟，三分钟足够改写一条街。",
        effects: { heat: 15, influence: 10, body: -6 },
        addTags: ["rebel"],
      },
    ],
  },
];

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function pickEpisode(run: AiRun) {
  const offset = Math.floor(Math.random() * episodes.length);
  return episodes[(run.turn + offset) % episodes.length];
}

export function makeFallbackScene(run: AiRun): AiScene {
  const episode = pickEpisode(run);

  return {
    id: makeId(episode.id),
    title: episode.title,
    text: episode.text(run),
    choices: episode.choices.map((choice, index) => ({
      ...choice,
      id: `${episode.id}-${index}`,
    })),
  };
}

export function makeFallbackOpening(): AiGeneratedOpening {
  const background: AiGeneratedOpening["background"] = {
    id: aiGeneratedBackgroundId,
    name: "雪线无名者",
    caption: "AI 未接通时生成的备用开局：你从一张被撕掉姓名的户籍纸开始。",
    age: 13,
    stats: clampStats({
      ...aiBaseStats,
      body: 31,
      ration: 24,
      will: 42,
      influence: 15,
      heat: 10,
      infection: 12,
    }),
    tags: ["city", "watched", "literate"],
  };
  const run = createAiRunShellFromBackground(background);

  return {
    background,
    scene: makeFallbackScene(run),
  };
}

export function checkAiEnding(run: AiRun): SoloEnding | undefined {
  if (run.stats.body <= 2 || run.stats.ration <= 2) {
    return run.age >= 45 ? endings.oldAge ?? endings.street : endings.street;
  }

  if (run.stats.heat >= 96 && run.stats.influence < 70) {
    return endings.execution;
  }

  if (run.stats.infection >= 95 && run.stats.influence < 65) {
    return endings.quarantine;
  }

  if (
    run.turn >= 7 &&
    run.stats.influence >= 70 &&
    run.stats.will >= 62 &&
    run.stats.heat >= 45 &&
    run.tags.some((tag) => ["rebel", "armed", "organizer"].includes(tag))
  ) {
    return endings.crown;
  }

  if (
    run.turn >= 8 &&
    run.stats.infection >= 62 &&
    run.tags.some((tag) => ["infected", "clinic"].includes(tag))
  ) {
    return endings.reunion;
  }

  if (run.turn >= 9 && run.stats.ration >= 62 && run.stats.influence >= 52) {
    return endings.broker;
  }

  return undefined;
}

export function createAiRun(backgroundId: string): AiRun {
  const background =
    aiBackgrounds.find((item) => item.id === backgroundId) ?? aiBackgrounds[0];
  const run: AiRun = {
    id: makeId("ai-run"),
    backgroundId: background.id,
    turn: 0,
    age: 14,
    stats: background.stats,
    tags: background.tags,
    log: [],
  };

  return {
    ...run,
    current: makeFallbackScene(run),
  };
}

export function createAiRunShell(backgroundId: string): AiRun {
  const background =
    aiBackgrounds.find((item) => item.id === backgroundId) ?? aiBackgrounds[0];

  return {
    id: makeId("ai-run"),
    backgroundId: background.id,
    turn: 0,
    age: 14,
    stats: background.stats,
    tags: background.tags,
    log: [],
  };
}

export function createAiRunShellFromBackground(
  background: AiBackground & { age?: number },
): AiRun {
  return {
    id: makeId("ai-run"),
    backgroundId: background.id,
    turn: 0,
    age: background.age ?? 14,
    stats: background.stats,
    tags: background.tags,
    log: [],
  };
}

export function attachAiScene(run: AiRun, scene: AiScene): AiRun {
  return {
    ...run,
    current: scene,
  };
}

export function applyAiChoice(run: AiRun, choiceId: string): AiRun {
  if (!run.current || run.ending) {
    return run;
  }

  const choice = run.current.choices.find((item) => item.id === choiceId) ?? run.current.choices[0];
  const nextAge = run.age + 1;
  const effects = mergeStatMods(choice.effects, agePressureMods(nextAge));
  const nextRun: AiRun = {
    ...run,
    current: undefined,
    turn: run.turn + 1,
    age: nextAge,
    stats: applyMods(run.stats, effects),
    tags: Array.from(new Set([...run.tags, ...(choice.addTags ?? [])])),
    log: [
      {
        turn: run.turn + 1,
        title: run.current.title,
        text: run.current.text,
        choice: choice.label,
        result: choice.result,
        effects,
      },
      ...run.log,
    ].slice(0, 30),
  };
  const ending = checkAiEnding(nextRun);

  return ending
    ? {
        ...nextRun,
        ending,
      }
    : nextRun;
}

export function resolveAiChoice(run: AiRun, choiceId: string): AiRun {
  const nextRun = applyAiChoice(run, choiceId);
  return nextRun.ending ? nextRun : attachAiScene(nextRun, makeFallbackScene(nextRun));
}

export function quickTagsFromScene(scene: AiScene) {
  const text = `${scene.title} ${scene.text}`;
  const tags = ["city"];

  if (text.includes("感染") || text.includes("诊")) {
    tags.push("infected");
  }

  if (text.includes("军") || text.includes("清查")) {
    tags.push("military", "watched");
  }

  if (text.includes("粮") || text.includes("面包")) {
    tags.push("hungry");
  }

  return Array.from(new Set(tags));
}
