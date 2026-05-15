import {
  Bot,
  BookOpen,
  Crown,
  Dice5,
  Gavel,
  History,
  KeyRound,
  Loader2,
  Library,
  Map,
  Moon,
  RefreshCcw,
  Send,
  Server,
  ShieldAlert,
  Skull,
  Snowflake,
  Sparkles,
  Sun,
  ThumbsDown,
  ThumbsUp,
  Wand2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import panoramaUrl from "@/assets/ursus-panorama.svg";
import { AdminPanel } from "@/components/AdminPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { baseStats, origins, statHints, statLabels, talents } from "@/data/soloData";
import { loreNotes } from "@/data/lore";
import { readAiHealth, requestAiOpening, requestAiScene } from "@/lib/aiClient";
import {
  aiGeneratedBackgroundId,
  aiBackgrounds,
  applyAiChoice,
  attachAiScene,
  createAiRunShell,
  createAiRunShellFromBackground,
  makeFallbackOpening,
  makeFallbackScene,
  quickTagsFromScene,
} from "@/lib/aiStory";
import {
  allocatableStats,
  applyMods,
  choicePreview,
  createSoloState,
  defaultAllocation,
  resolveSoloChoice,
  setupPointBudget,
} from "@/lib/simulator";
import {
  approvalMinUp,
  approvalNeed,
  approvalRatio,
  createReviewEvent,
  isApproved,
  readReviewEvents,
  voteReviewEvent,
  writeReviewEvents,
} from "@/lib/reviewStore";
import {
  readServerReviewEvents,
  submitServerReviewEvent,
  voteServerReviewEvent,
} from "@/lib/serverApi";
import type {
  AiHealth,
  AiBackground,
  AiLogItem,
  AiProviderConfig,
  AiRun,
  ReviewOrigin,
  ReviewEvent,
  SoloHistoryItem,
  SoloState,
  StatKey,
  StatMods,
  Stats,
} from "@/lib/types";

type Allocation = Pick<Stats, "body" | "ration" | "will" | "influence">;

const reviewTags = ["city", "rural", "infected", "military", "student", "market", "hungry"];

const emptyForm = {
  title: "",
  text: "",
  choices: ["", "", "", ""],
  tag: "city",
};

const emptyLoreForm = {
  title: "",
  text: "",
  tags: "乌萨斯, 设定",
};

const defaultAiConfig: AiProviderConfig = {
  apiKey: "",
  baseUrl: "",
  model: "gpt-5.1",
};

const aiOpeningHintMaxChars = 9;

type SetupRarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

const rarityLabels: Record<SetupRarity, string> = {
  common: "普通",
  uncommon: "优秀",
  rare: "稀有",
  epic: "史诗",
  legendary: "传说",
};

const rarityWeights: Record<SetupRarity, number> = {
  common: 12,
  uncommon: 7,
  rare: 3,
  epic: 1.2,
  legendary: 0.35,
};

const originRarity: Record<string, SetupRarity> = {
  serf: "common",
  barrack: "uncommon",
  mine: "rare",
  cadet: "rare",
  "minor-noble": "legendary",
  "market-rat": "common",
};

const talentRarity: Record<string, SetupRarity> = {
  "bear-blood": "rare",
  "secret-reader": "common",
  "rust-medal": "epic",
  "originium-sense": "rare",
  "coal-ledger": "common",
  "soft-voice": "uncommon",
  "snow-instinct": "common",
  "hidden-clinic": "epic",
};

function weightedSample<T extends { id: string }>(
  items: T[],
  count: number,
  rarityMap: Record<string, SetupRarity>,
) {
  const pool = [...items];
  const picked: T[] = [];

  while (pool.length > 0 && picked.length < count) {
    const total = pool.reduce(
      (sum, item) => sum + rarityWeights[rarityMap[item.id] ?? "common"],
      0,
    );
    let roll = Math.random() * total;
    const index = pool.findIndex((item) => {
      roll -= rarityWeights[rarityMap[item.id] ?? "common"];
      return roll <= 0;
    });
    const [item] = pool.splice(index >= 0 ? index : 0, 1);

    picked.push(item);
  }

  return picked;
}

function rollOriginChoices() {
  return weightedSample(origins, 3, originRarity);
}

function rollTalentChoices() {
  return weightedSample(talents, 3, talentRarity);
}

function sanitizeAiOpeningHint(value: string) {
  return Array.from(
    value
      .replace(/[{}[\]<>`"'\\]/g, "")
      .trim(),
  )
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code >= 32 && code !== 127;
    })
    .slice(0, aiOpeningHintMaxChars)
    .join("");
}

function RarityBadge({ rarity }: { rarity: SetupRarity }) {
  if (rarity !== "epic" && rarity !== "legendary") {
    return null;
  }

  if (rarity === "epic") {
    return <Badge variant="amber">{rarityLabels[rarity]}</Badge>;
  }

  return <Badge variant="frost">{rarityLabels[rarity]}</Badge>;
}

function reviewOriginLabel(origin: ReviewOrigin) {
  if (origin === "ai") {
    return "AI";
  }

  if (origin === "lore") {
    return "设定";
  }

  return "玩家";
}

function reviewOriginVariant(origin: ReviewOrigin) {
  if (origin === "ai") {
    return "frost" as const;
  }

  if (origin === "lore") {
    return "secondary" as const;
  }

  return "amber" as const;
}

function sumAllocation(allocation: Allocation) {
  return allocatableStats.reduce((sum, key) => sum + allocation[key], 0);
}

function formatMods(mods: StatMods) {
  const entries = Object.entries(mods) as [StatKey, number][];
  const visible = entries.filter(([, value]) => value !== 0);

  if (visible.length === 0) {
    return "无显著变化";
  }

  return visible
    .map(([key, value]) => `${statLabels[key]} ${value > 0 ? "+" : ""}${value}`)
    .join(" / ");
}

function statTone(key: StatKey) {
  if (key === "heat" || key === "infection") {
    return "danger";
  }

  if (key === "influence" || key === "will") {
    return "amber";
  }

  return "default";
}

function StatGrid({ stats }: { stats: Stats }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {Object.entries(stats).map(([rawKey, value]) => {
        const key = rawKey as StatKey;
        const tone = statTone(key);

        return (
          <div key={key} className={`stat-cell stat-cell-${tone}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{statLabels[key]}</span>
              <span className="tabular-nums text-sm font-semibold">{value}</span>
            </div>
            <Progress value={value} className="mt-2 h-1.5" />
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{statHints[key]}</p>
          </div>
        );
      })}
    </div>
  );
}

function EndingIcon({ tone }: { tone: "glory" | "ruin" | "exile" | "survival" }) {
  if (tone === "glory") {
    return <Crown className="size-5" />;
  }

  if (tone === "ruin") {
    return <Skull className="size-5" />;
  }

  if (tone === "exile") {
    return <ShieldAlert className="size-5" />;
  }

  return <Snowflake className="size-5" />;
}

function HistoryList({ state }: { state?: SoloState | AiRun }) {
  const items: (SoloHistoryItem | AiLogItem)[] = state
    ? "log" in state
      ? state.log
      : state.history
    : [];

  if (items.length === 0) {
    return (
      <div className="empty-panel">
        <History className="size-5" />
        <span>炉火还没记下你的名字。</span>
      </div>
    );
  }

  return (
    <ScrollArea className="h-[360px] pr-3">
      <div className="space-y-3">
        {items.map((item, index) => {
          const aiItem = "turn" in item;

          return (
          <div key={`${item.title}-${index}`} className="timeline-item">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{aiItem ? `第${item.turn}幕` : `${item.age}岁`}</Badge>
              <span className="font-medium">{item.title}</span>
            </div>
            {aiItem ? <p className="mt-2 text-sm text-muted-foreground">{item.text}</p> : null}
            <p className="mt-2 text-sm">
              <span className="text-muted-foreground">选择：</span>
              {item.choice}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{aiItem ? item.result : item.outcome}</p>
            <p className="mt-2 text-xs text-amber-foreground">{formatMods(item.effects)}</p>
          </div>
          );
        })}
      </div>
    </ScrollArea>
  );
}

function App() {
  const isAdminRoute = window.location.pathname.startsWith("/admin-ursus");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("ursus-theme");
    return saved === "light" ? "light" : "dark";
  });
  const [reviewEvents, setReviewEvents] = useState<ReviewEvent[]>(() => readReviewEvents());
  const approvedEvents = useMemo(
    () => reviewEvents.filter((event) => event.origin !== "lore" && isApproved(event)),
    [reviewEvents],
  );
  const approvedLoreEvents = useMemo(
    () => reviewEvents.filter((event) => event.origin === "lore" && isApproved(event)),
    [reviewEvents],
  );
  const approvedReviewEvents = useMemo(
    () => reviewEvents.filter((event) => isApproved(event)),
    [reviewEvents],
  );
  const [originChoices, setOriginChoices] = useState(() => rollOriginChoices());
  const [talentChoices, setTalentChoices] = useState(() => rollTalentChoices());
  const [originId, setOriginId] = useState(() => originChoices[0]?.id ?? origins[0].id);
  const [talentIds, setTalentIds] = useState<string[]>(() =>
    talentChoices[0] ? [talentChoices[0].id] : [],
  );
  const [allocation, setAllocation] = useState<Allocation>(defaultAllocation);
  const [soloState, setSoloState] = useState<SoloState>();
  const [aiBackgroundId, setAiBackgroundId] = useState(aiBackgrounds[0].id);
  const [generatedBackground, setGeneratedBackground] = useState<AiBackground>();
  const [aiRun, setAiRun] = useState<AiRun>(() => createAiRunShell(aiBackgrounds[0].id));
  const [aiConfig, setAiConfig] = useState<AiProviderConfig>(defaultAiConfig);
  const [aiSourceMode, setAiSourceMode] = useState<"local" | "server">("server");
  const [aiOpeningHint, setAiOpeningHint] = useState("");
  const [aiHealth, setAiHealth] = useState<AiHealth>();
  const [aiLoading, setAiLoading] = useState(false);
  const [aiWarning, setAiWarning] = useState("");
  const [submittedSceneIds, setSubmittedSceneIds] = useState<string[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [loreForm, setLoreForm] = useState(emptyLoreForm);
  const initialAiLoaded = useRef(false);
  const aiRequestId = useRef(0);

  const applyAiHealth = useCallback((health: AiHealth) => {
    setAiHealth(health);
    setAiConfig((current) => ({
      ...current,
      model: current.model || health.defaultModel,
    }));
  }, []);

  const refreshAiHealth = useCallback(async () => {
    const health = await readAiHealth();
    applyAiHealth(health);
  }, [applyAiHealth]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("ursus-theme", theme);
  }, [theme]);

  useEffect(() => {
    writeReviewEvents(reviewEvents);
  }, [reviewEvents]);

  useEffect(() => {
    void readAiHealth()
      .then(applyAiHealth)
      .catch((error: unknown) => {
        setAiWarning(error instanceof Error ? error.message : "AI 服务状态读取失败。");
      });
  }, [applyAiHealth]);

  useEffect(() => {
    void readServerReviewEvents()
      .then((events) => {
        setReviewEvents(events);
      })
      .catch(() => undefined);
  }, []);

  const allocationUsed = sumAllocation(allocation);
  const remainingPoints = setupPointBudget - allocationUsed;
  const activeAiConfig = useMemo<AiProviderConfig>(
    () =>
      aiSourceMode === "local"
        ? aiConfig
        : {
            apiKey: "",
            baseUrl: "",
            model: "",
          },
    [aiConfig, aiSourceMode],
  );
  const currentOrigin = origins.find((origin) => origin.id === originId) ?? origins[0];
  const pickedTalents = useMemo(
    () => talents.filter((talent) => talentIds.includes(talent.id)),
    [talentIds],
  );
  const setupPreviewStats = useMemo(
    () => {
      const mods: StatMods[] = [
        currentOrigin.stats,
        allocation,
        ...pickedTalents.map((talent) => talent.stats),
      ];

      return mods.reduce<Stats>((stats, statMods) => applyMods(stats, statMods), baseStats);
    },
    [allocation, currentOrigin.stats, pickedTalents],
  );

  function updateAllocation(key: keyof Allocation, nextValue: number) {
    const otherUsed = allocationUsed - allocation[key];
    const capped = Math.max(0, Math.min(12, nextValue, setupPointBudget - otherUsed));
    setAllocation({ ...allocation, [key]: capped });
  }

  function toggleTalent(id: string) {
    setTalentIds((current) => {
      if (current.includes(id)) {
        return current.filter((talentId) => talentId !== id);
      }

      if (current.length >= 2) {
        return current;
      }

      return [...current, id];
    });
  }

  function rerollOrigins() {
    const nextChoices = rollOriginChoices();
    setOriginChoices(nextChoices);
    setOriginId(nextChoices[0]?.id ?? origins[0].id);
  }

  function rerollTalents() {
    const nextChoices = rollTalentChoices();
    setTalentChoices(nextChoices);
    setTalentIds([]);
  }

  function startSolo() {
    setSoloState(createSoloState(originId, talentIds, allocation, approvedEvents));
  }

  function restartSolo() {
    setSoloState(undefined);
  }

  function autoRunSolo() {
    let nextState = soloState ?? createSoloState(originId, talentIds, allocation, approvedEvents);
    let guard = 0;

    while (!nextState.ending && guard < 60) {
      const choices = nextState.activeEvent?.choices ?? [];
      const choice = choices[Math.floor(Math.random() * choices.length)];
      if (!choice) {
        break;
      }
      nextState = resolveSoloChoice(nextState, choice.id, approvedEvents);
      guard += 1;
    }

    setSoloState(nextState);
  }

  function chooseSolo(choiceId: string) {
    setSoloState((current) =>
      current ? resolveSoloChoice(current, choiceId, approvedEvents) : current,
    );
  }

  const loadAiScene = useCallback(
    async (run: AiRun, previousChoice?: string) => {
      const requestId = aiRequestId.current + 1;
      aiRequestId.current = requestId;
      setAiLoading(true);
      setAiWarning("");

      if (aiSourceMode === "local" && !aiConfig.apiKey.trim()) {
        setAiWarning("本地密钥模式需要先填写你自己的 API key。");
        setAiLoading(false);
        return;
      }

      try {
        const response = await requestAiScene({
          run,
          previousChoice,
          api: activeAiConfig,
        });
        setAiRun((current) =>
          aiRequestId.current === requestId && current.id === run.id && current.turn === run.turn
            ? attachAiScene(current, response.scene)
            : current,
        );
        if (aiRequestId.current === requestId) {
          setAiWarning(
            response.warning ??
              (response.provider === "local-fallback" ? "服务端未返回可用 AI 事件，已使用本地备用事件。" : ""),
          );
        }
      } catch (error) {
        if (aiSourceMode === "local") {
          if (aiRequestId.current === requestId) {
            setAiWarning(error instanceof Error ? error.message : "本地密钥请求失败。");
          }
          return;
        }

        const fallback = makeFallbackScene(run);
        setAiRun((current) =>
          aiRequestId.current === requestId && current.id === run.id && current.turn === run.turn
            ? attachAiScene(current, fallback)
            : current,
        );
        if (aiRequestId.current === requestId) {
          setAiWarning(error instanceof Error ? error.message : "AI 事件生成失败，已使用本地备用事件。");
        }
      } finally {
        if (aiRequestId.current === requestId) {
          setAiLoading(false);
        }
      }
    },
    [activeAiConfig, aiConfig.apiKey, aiSourceMode],
  );

  useEffect(() => {
    if (isAdminRoute) {
      return;
    }

    if (initialAiLoaded.current) {
      return;
    }

    initialAiLoaded.current = true;
    void loadAiScene(aiRun);
  }, [aiRun, isAdminRoute, loadAiScene]);

  function restartAi(backgroundId = aiBackgroundId) {
    if (
      backgroundId === aiGeneratedBackgroundId ||
      !aiBackgrounds.some((background) => background.id === backgroundId)
    ) {
      void startGeneratedOpening();
      return;
    }

    setAiBackgroundId(backgroundId);
    setGeneratedBackground(undefined);
    const nextRun = createAiRunShell(backgroundId);
    setAiRun(nextRun);
    setSubmittedSceneIds([]);
    void loadAiScene(nextRun);
  }

  async function startGeneratedOpening() {
    const requestId = aiRequestId.current + 1;
    aiRequestId.current = requestId;
    setAiLoading(true);
    setAiWarning("");

    if (aiSourceMode === "local" && !aiConfig.apiKey.trim()) {
      setAiWarning("本地密钥模式需要先填写你自己的 API key。");
      setAiLoading(false);
      return;
    }

    try {
      const response = await requestAiOpening({
        api: activeAiConfig,
        hint: sanitizeAiOpeningHint(aiOpeningHint),
      });
      const nextRun = attachAiScene(
        createAiRunShellFromBackground(response.opening.background),
        response.opening.scene,
      );
      if (aiRequestId.current !== requestId) {
        return;
      }
      setAiBackgroundId(response.opening.background.id);
      setGeneratedBackground(response.opening.background);
      setAiRun(nextRun);
      setSubmittedSceneIds([]);
      setAiWarning(
        response.warning ??
          (response.provider === "local-fallback"
            ? "服务端未返回可用 AI 开局，已使用本地备用开局。"
            : ""),
      );
    } catch (error) {
      if (aiSourceMode === "local") {
        if (aiRequestId.current === requestId) {
          setAiWarning(error instanceof Error ? error.message : "本地密钥开局生成失败。");
        }
        return;
      }

      const fallback = makeFallbackOpening();
      if (aiRequestId.current !== requestId) {
        return;
      }
      setAiBackgroundId(fallback.background.id);
      setGeneratedBackground(fallback.background);
      setAiRun(attachAiScene(createAiRunShellFromBackground(fallback.background), fallback.scene));
      setSubmittedSceneIds([]);
      setAiWarning(error instanceof Error ? error.message : "AI 开局生成失败，已使用本地备用开局。");
    } finally {
      if (aiRequestId.current === requestId) {
        setAiLoading(false);
      }
    }
  }

  function chooseAi(choiceId: string) {
    if (!aiRun.current || aiRun.ending || aiLoading) {
      return;
    }

    const previousChoice = aiRun.current.choices.find((choice) => choice.id === choiceId)?.label;
    const nextRun = applyAiChoice(aiRun, choiceId);
    setAiRun(nextRun);

    if (!nextRun.ending) {
      void loadAiScene(nextRun, previousChoice);
    }
  }

  async function submitAiScene() {
    if (!aiRun.current || submittedSceneIds.includes(aiRun.current.id)) {
      return;
    }

    const sceneId = aiRun.current.id;
    const event = createReviewEvent({
      title: aiRun.current.title,
      text: aiRun.current.text,
      choices: aiRun.current.choices.map((choice) => choice.label),
      origin: "ai",
      tags: quickTagsFromScene(aiRun.current),
    });

    try {
      const result = await submitServerReviewEvent(event);
      setReviewEvents(result.events);
    } catch {
      setReviewEvents((current) => [event, ...current]);
    } finally {
      setSubmittedSceneIds((current) => [...current, sceneId]);
    }
  }

  async function submitPlayerEvent() {
    if (!form.text.trim() || !form.title.trim()) {
      return;
    }

    const event = createReviewEvent({
      title: form.title,
      text: form.text,
      choices: form.choices,
      origin: "player",
      tags: [form.tag],
    });

    try {
      const result = await submitServerReviewEvent(event);
      setReviewEvents(result.events);
    } catch {
      setReviewEvents((current) => [event, ...current]);
    } finally {
      setForm(emptyForm);
    }
  }

  async function submitLoreEvent() {
    if (!loreForm.text.trim() || !loreForm.title.trim()) {
      return;
    }

    const event = createReviewEvent({
      title: loreForm.title,
      text: loreForm.text,
      choices: ["收入设定库", "要求修订", "暂缓采用", "驳回"],
      origin: "lore",
      tags: loreForm.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    });

    try {
      const result = await submitServerReviewEvent(event);
      setReviewEvents(result.events);
    } catch {
      setReviewEvents((current) => [event, ...current]);
    } finally {
      setLoreForm(emptyLoreForm);
    }
  }

  async function vote(id: string, direction: "up" | "down") {
    try {
      const events = await voteServerReviewEvent(id, direction);
      setReviewEvents(events);
    } catch {
      setReviewEvents((current) => voteReviewEvent(current, id, direction));
    }
  }

  const sceneSubmitted = aiRun.current ? submittedSceneIds.includes(aiRun.current.id) : false;
  const aiRunLabel = generatedBackground
    ? `${generatedBackground.name} · ${aiRun.age}岁`
    : `${aiRun.turn + 1} 幕 · ${aiRun.age}岁`;
  const themeToggle = (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      className="theme-toggle"
      onClick={() => setTheme((current) => (current === "dark" ? "light" : "dark"))}
    >
      {theme === "dark" ? <Sun /> : <Moon />}
      {theme === "dark" ? "昼间" : "夜间"}
    </Button>
  );

  if (isAdminRoute) {
    return (
      <main className="min-h-screen overflow-hidden bg-background text-foreground">
        <div className="frost-shell">
          <section className="app-hero admin-hero">
            <div className="app-hero-art" aria-hidden="true">
              <img src={panoramaUrl} alt="" />
            </div>
            <div className="app-hero-content">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="frost">
                    <ShieldAlert className="size-3" />
                    隐藏地址 /admin-ursus
                  </Badge>
                  <Badge variant="amber">
                    <Gavel className="size-3" />
                    管理乌萨斯账册
                  </Badge>
                  {themeToggle}
                </div>
                <h1 className="mt-4 text-4xl font-semibold tracking-normal md:text-6xl">
                  乌萨斯模拟器 后台
                </h1>
              </div>
              <div className="hero-ledger">
                <span>可入单机</span>
                <strong>{approvedEvents.length}</strong>
                <span>已通过</span>
              </div>
            </div>
          </section>

          <div className="mt-5">
            <AdminPanel
              onReviewEventsChange={setReviewEvents}
              onAiSettingsChange={() => {
                void refreshAiHealth();
              }}
            />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen overflow-hidden bg-background text-foreground">
      <div className="frost-shell">
        <section className="app-hero">
          <div className="app-hero-art" aria-hidden="true">
            <img src={panoramaUrl} alt="" />
          </div>
          <div className="app-hero-content">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {themeToggle}
              </div>
              <h1 className="mt-4 text-4xl font-semibold tracking-normal md:text-6xl">
                乌萨斯模拟器
              </h1>
            </div>
          </div>
        </section>

        <Tabs defaultValue="solo" className="app-tabs">
          <div className="tabs-bar">
            <TabsList className="w-full justify-start overflow-x-auto">
              <TabsTrigger value="solo">
                <Dice5 />
                单机
              </TabsTrigger>
              <TabsTrigger value="ai">
                <Sparkles />
                AI
              </TabsTrigger>
              <TabsTrigger value="review">
                <Library />
                审核库
              </TabsTrigger>
              <TabsTrigger value="lore">
                <Map />
                设定库
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="solo">
            <div className="grid gap-5 xl:grid-cols-[390px_minmax(0,1fr)]">
                <Card>
                  <CardHeader>
                    <CardTitle>开局档案</CardTitle>
                    <CardDescription>重掷候选，选择一个出身和最多两个天赋。</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label>出身</Label>
                      <Button type="button" variant="outline" size="sm" onClick={rerollOrigins}>
                        <Dice5 />
                        重掷
                      </Button>
                    </div>
                    <div className="grid gap-2">
                      {originChoices.map((origin) => (
                        <button
                          key={origin.id}
                          type="button"
                          className={`choice-tile ${origin.id === originId ? "choice-tile-active" : ""}`}
                          onClick={() => setOriginId(origin.id)}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="font-medium">{origin.name}</span>
                            <RarityBadge rarity={originRarity[origin.id] ?? "common"} />
                          </span>
                          <span className="text-sm text-muted-foreground">{origin.caption}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label>天赋</Label>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{talentIds.length}/2</Badge>
                        <Button type="button" variant="outline" size="sm" onClick={rerollTalents}>
                          <Dice5 />
                          重掷
                        </Button>
                      </div>
                    </div>
                    <div className="grid gap-2">
                      {talentChoices.map((talent) => (
                        <button
                          key={talent.id}
                          type="button"
                          className={`choice-tile ${talentIds.includes(talent.id) ? "choice-tile-active" : ""}`}
                          onClick={() => toggleTalent(talent.id)}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="font-medium">{talent.name}</span>
                            <RarityBadge rarity={talentRarity[talent.id] ?? "common"} />
                          </span>
                          <span className="text-sm text-muted-foreground">{talent.caption}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <Label>初始点数</Label>
                      <Badge variant={remainingPoints === 0 ? "default" : "outline"}>
                        剩余 {remainingPoints}
                      </Badge>
                    </div>
                    {allocatableStats.map((key) => (
                      <div key={key} className="space-y-2">
                        <div className="flex items-center justify-between text-sm">
                          <span>{statLabels[key]}</span>
                          <span className="tabular-nums">{allocation[key]}</span>
                        </div>
                        <Slider
                          value={[allocation[key]]}
                          max={12}
                          step={1}
                          onValueChange={(values) => updateAllocation(key, values[0] ?? 0)}
                        />
                      </div>
                    ))}
                  </div>
                </CardContent>
                <CardFooter className="gap-2">
                  <Button className="flex-1" disabled={remainingPoints !== 0} onClick={startSolo}>
                    <Dice5 />
                    重开
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1"
                    disabled={remainingPoints !== 0}
                    onClick={autoRunSolo}
                  >
                    <Wand2 />
                    跑完一生
                  </Button>
                  <Button variant="outline" size="icon" onClick={restartSolo} aria-label="清空单机进度">
                    <RefreshCcw />
                  </Button>
                </CardFooter>
              </Card>

              <div className="space-y-5">
                <Card className="overflow-hidden">
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <CardTitle>单机人生</CardTitle>
                        <CardDescription>
                          {soloState
                            ? `${currentOrigin.name} · ${soloState.age}岁`
                            : "选择出身与天赋后开始。"}
                        </CardDescription>
                      </div>
                      {soloState ? <Badge variant="frost">已写入 {soloState.history.length} 条经历</Badge> : null}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <StatGrid stats={soloState ? soloState.stats : setupPreviewStats} />

                    {!soloState ? (
                      <div className="empty-panel min-h-48">
                        <BookOpen className="size-6" />
                        <span>命簿还空着。</span>
                      </div>
                    ) : soloState.ending ? (
                      <div className={`ending-panel ending-${soloState.ending.tone}`}>
                        <EndingIcon tone={soloState.ending.tone} />
                        <h2>{soloState.ending.title}</h2>
                        <p>{soloState.ending.text}</p>
                        <Button variant="outline" onClick={startSolo}>
                          <RefreshCcw />
                          再来一生
                        </Button>
                      </div>
                    ) : soloState.activeEvent ? (
                      <div className="event-panel">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{soloState.age}岁</Badge>
                          {soloState.activeEvent.source === "review" ? (
                            <Badge variant="amber">审核库事件</Badge>
                          ) : null}
                        </div>
                        <h2>{soloState.activeEvent.title}</h2>
                        <p>{soloState.activeEvent.text}</p>
                        <div className="grid gap-3 md:grid-cols-2">
                          {soloState.activeEvent.choices.map((choice) => (
                            <button
                              key={choice.id}
                              type="button"
                              className="option-card"
                              onClick={() => chooseSolo(choice.id)}
                            >
                              <span className="font-medium">{choice.label}</span>
                              <span>{choicePreview(choice)}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>经历</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <HistoryList state={soloState} />
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="ai">
            <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
              <div className="space-y-5">
                <Card>
                  <CardHeader>
                    <CardTitle>AI 开局</CardTitle>
                    <CardDescription>文本叙事每幕固定给出四个选择。</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {aiBackgrounds.map((background) => (
                      <button
                        key={background.id}
                        type="button"
                        className={`choice-tile ${background.id === aiBackgroundId ? "choice-tile-active" : ""}`}
                        onClick={() => restartAi(background.id)}
                        disabled={aiLoading}
                      >
                        <span className="font-medium">{background.name}</span>
                        <span className="text-sm text-muted-foreground">{background.caption}</span>
                      </button>
                    ))}
                    <div className="space-y-2">
                      <Label htmlFor="ai-opening-hint">开局需求</Label>
                      <Textarea
                        id="ai-opening-hint"
                        value={aiOpeningHint}
                        maxLength={aiOpeningHintMaxChars}
                        onChange={(event) => setAiOpeningHint(sanitizeAiOpeningHint(event.target.value))}
                        placeholder="可选，最多9字"
                      />
                      <p className="text-xs text-muted-foreground">
                        {Array.from(aiOpeningHint).length}/{aiOpeningHintMaxChars}
                      </p>
                    </div>
                    {generatedBackground ? (
                      <div className="choice-tile choice-tile-active">
                        <span className="font-medium">{generatedBackground.name}</span>
                        <span className="text-sm text-muted-foreground">{generatedBackground.caption}</span>
                      </div>
                    ) : null}
                  </CardContent>
                  <CardFooter className="gap-2">
                    <Button
                      className="flex-1"
                      onClick={() => void startGeneratedOpening()}
                      disabled={aiLoading}
                    >
                      {aiLoading ? <Loader2 className="animate-spin" /> : <Sparkles />}
                      生成开局
                    </Button>
                    <Button variant="outline" className="flex-1" onClick={() => restartAi()} disabled={aiLoading}>
                      <RefreshCcw />
                      重置
                    </Button>
                  </CardFooter>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>AI 接入</CardTitle>
                    <CardDescription>
                      本地密钥使用你填写的 key 和模型；服务端密钥使用部署配置。
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant={aiSourceMode === "local" ? "default" : "outline"}
                        onClick={() => setAiSourceMode("local")}
                      >
                        <KeyRound />
                        本地密钥
                      </Button>
                      <Button
                        type="button"
                        variant={aiSourceMode === "server" ? "default" : "outline"}
                        onClick={() => setAiSourceMode("server")}
                      >
                        <Server />
                        服务端密钥
                      </Button>
                    </div>
                    <div className="ai-source">
                      {aiSourceMode === "local" ? (
                        <KeyRound className="size-4" />
                      ) : (
                        <Server className="size-4" />
                      )}
                      <span>
                        {aiSourceMode === "local"
                          ? aiConfig.apiKey.trim()
                            ? "使用你本次输入的 API key 和模型"
                            : "请填写你自己的 API key"
                          : aiHealth?.hasServerKey
                            ? "使用服务端 key"
                            : "服务端未配置 key，将回落到本地备用事件"}
                      </span>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="api-key">API key</Label>
                      <Input
                        id="api-key"
                        type="password"
                        value={aiConfig.apiKey}
                        autoComplete="off"
                        disabled={aiSourceMode === "server"}
                        onChange={(event) => setAiConfig({ ...aiConfig, apiKey: event.target.value })}
                        placeholder="可选：你的 API key"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="api-base">Base URL</Label>
                      <Input
                        id="api-base"
                        value={aiConfig.baseUrl}
                        disabled={aiSourceMode === "server"}
                        onChange={(event) => setAiConfig({ ...aiConfig, baseUrl: event.target.value })}
                        placeholder="可选：https://api.openai.com/v1"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="api-model">模型</Label>
                      <Input
                        id="api-model"
                        value={aiConfig.model}
                        disabled={aiSourceMode === "server"}
                        onChange={(event) => setAiConfig({ ...aiConfig, model: event.target.value })}
                        placeholder={aiHealth?.defaultModel ?? "gpt-5.1"}
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-5">
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <CardTitle>AI 文本</CardTitle>
                        <CardDescription>
                          {aiRun.ending ? "结局已生成" : aiRunLabel}
                        </CardDescription>
                      </div>
                      {aiLoading ? (
                        <Badge variant="frost">
                          <Loader2 className="size-3 animate-spin" />
                          生成中
                        </Badge>
                      ) : aiRun.current ? (
                        <Button
                          variant="outline"
                          disabled={sceneSubmitted}
                          onClick={submitAiScene}
                        >
                          <Send />
                          {sceneSubmitted ? "已提交" : "提交本幕"}
                        </Button>
                      ) : null}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    {aiWarning ? (
                      <div className="warning-panel">
                        <Bot className="size-4" />
                        <span>{aiWarning}</span>
                      </div>
                    ) : null}
                    <StatGrid stats={aiRun.stats} />
                    {aiRun.ending ? (
                      <div className={`ending-panel ending-${aiRun.ending.tone}`}>
                        <EndingIcon tone={aiRun.ending.tone} />
                        <h2>{aiRun.ending.title}</h2>
                        <p>{aiRun.ending.text}</p>
                        <Button variant="outline" onClick={() => restartAi()}>
                          <RefreshCcw />
                          再开一线
                        </Button>
                      </div>
                    ) : aiLoading && !aiRun.current ? (
                      <div className="empty-panel min-h-72">
                        <Loader2 className="size-6 animate-spin" />
                        <span>AI 正在翻找乌萨斯的雪夜账本。</span>
                      </div>
                    ) : aiRun.current ? (
                      <div className="event-panel ai-panel">
                        <h2>{aiRun.current.title}</h2>
                        <p>{aiRun.current.text}</p>
                        <div className="grid gap-3 md:grid-cols-2">
                          {aiRun.current.choices.map((choice) => (
                            <button
                              key={choice.id}
                              type="button"
                              className="option-card"
                              disabled={aiLoading}
                              onClick={() => chooseAi(choice.id)}
                            >
                              <span className="font-medium">{choice.label}</span>
                              <span>{formatMods(choice.effects)}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>AI 线记录</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <HistoryList state={aiRun} />
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="review">
            <div className="grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
              <Card>
                  <CardHeader>
                    <CardTitle>自行提交事件</CardTitle>
                  <CardDescription>至少 {approvalMinUp} 个赞且玩家赞同率达到 50% 后进入单机池。</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="event-title">标题</Label>
                    <Input
                      id="event-title"
                      value={form.title}
                      onChange={(event) => setForm({ ...form, title: event.target.value })}
                      placeholder="例如：冻河上的告密者"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="event-text">事件文本</Label>
                    <Textarea
                      id="event-text"
                      value={form.text}
                      onChange={(event) => setForm({ ...form, text: event.target.value })}
                      placeholder="写下在乌萨斯会发生的那一幕。"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>标签</Label>
                    <div className="flex flex-wrap gap-2">
                      {reviewTags.map((tag) => (
                        <Button
                          key={tag}
                          type="button"
                          variant={form.tag === tag ? "default" : "outline"}
                          size="sm"
                          onClick={() => setForm({ ...form, tag })}
                        >
                          {tag}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>四个选项</Label>
                    {form.choices.map((choice, index) => (
                      <Input
                        key={index}
                        value={choice}
                        onChange={(event) => {
                          const choices = [...form.choices];
                          choices[index] = event.target.value;
                          setForm({ ...form, choices });
                        }}
                        placeholder={`选项 ${index + 1}`}
                      />
                    ))}
                  </div>
                </CardContent>
                <CardFooter>
                  <Button className="w-full" onClick={submitPlayerEvent}>
                    <Send />
                    投递审核
                  </Button>
                </CardFooter>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <CardTitle>事件审核库</CardTitle>
                      <CardDescription>
                        至少 {approvalMinUp} 个赞；AI 30%，玩家 50%，设定 80%。
                      </CardDescription>
                    </div>
                    <Badge variant="frost">
                      <Gavel className="size-3" />
                      {approvedReviewEvents.length}/{reviewEvents.length} 已通过
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[720px] pr-4">
                    <div className="space-y-4">
                      {reviewEvents.map((event) => {
                        const ratio = approvalRatio(event);
                        const need = approvalNeed(event.origin);
                        const passed = isApproved(event);

                        return (
                          <div key={event.id} className="review-item">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant={reviewOriginVariant(event.origin)}>
                                  {reviewOriginLabel(event.origin)}
                                </Badge>
                                {event.status === "rejected" ? (
                                  <Badge variant="destructive">已拒绝</Badge>
                                ) : passed ? (
                                  <Badge>{event.origin === "lore" ? "已入设定" : "已入单机"}</Badge>
                                ) : (
                                  <Badge variant="outline">候审</Badge>
                                )}
                                {event.tags.map((tag) => (
                                  <Badge key={tag} variant="outline">
                                    {tag}
                                  </Badge>
                                ))}
                              </div>
                              <span className="text-sm text-muted-foreground">
                                赞 {event.up}/{approvalMinUp} · {Math.round(ratio * 100)}% / {Math.round(need * 100)}%
                              </span>
                            </div>
                            <h3>{event.title}</h3>
                            <p>{event.text}</p>
                            <div className="mt-3 grid gap-2 md:grid-cols-2">
                              {event.choices.map((choice, index) => (
                                <span key={`${choice}-${index}`} className="review-choice">
                                  {choice}
                                </span>
                              ))}
                            </div>
                            <div className="mt-4 flex items-center gap-3">
                              <Progress value={ratio * 100} className="h-2 flex-1" />
                              <Button variant="outline" size="sm" onClick={() => vote(event.id, "up")}>
                                <ThumbsUp />
                                {event.up}
                              </Button>
                              <Button variant="outline" size="sm" onClick={() => vote(event.id, "down")}>
                                <ThumbsDown />
                                {event.down}
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="lore">
            <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
              <Card>
                <CardHeader>
                  <CardTitle>提交设定</CardTitle>
                  <CardDescription>
                    至少 {approvalMinUp} 个赞且赞同率达到 80% 后展示在设定库。
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="lore-title">标题</Label>
                    <Input
                      id="lore-title"
                      value={loreForm.title}
                      onChange={(event) => setLoreForm({ ...loreForm, title: event.target.value })}
                      placeholder="例如：烟道童工"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lore-text">设定内容</Label>
                    <Textarea
                      id="lore-text"
                      value={loreForm.text}
                      onChange={(event) => setLoreForm({ ...loreForm, text: event.target.value })}
                      placeholder="写下适合乌萨斯模拟器采用的设定补充。"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lore-tags">标签</Label>
                    <Input
                      id="lore-tags"
                      value={loreForm.tags}
                      onChange={(event) => setLoreForm({ ...loreForm, tags: event.target.value })}
                      placeholder="逗号分隔"
                    />
                  </div>
                </CardContent>
                <CardFooter>
                  <Button className="w-full" onClick={submitLoreEvent}>
                    <Send />
                    投递设定
                  </Button>
                </CardFooter>
              </Card>

              <div className="grid gap-5 lg:grid-cols-2">
                {loreNotes.map((note) => (
                  <Card key={note.title}>
                    <CardHeader>
                      <div className="flex flex-wrap items-center gap-2">
                        {note.tags.map((tag) => (
                          <Badge key={tag} variant="outline">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                      <CardTitle>{note.title}</CardTitle>
                      <CardDescription>{note.source}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="leading-8 text-muted-foreground">{note.body}</p>
                    </CardContent>
                  </Card>
                ))}
                {approvedLoreEvents.map((event) => (
                  <Card key={event.id}>
                    <CardHeader>
                      <div className="flex flex-wrap items-center gap-2">
                        {event.tags.map((tag) => (
                          <Badge key={tag} variant="outline">
                            {tag}
                          </Badge>
                        ))}
                        <Badge variant="secondary">玩家提交</Badge>
                      </div>
                      <CardTitle>{event.title}</CardTitle>
                      <CardDescription>审核通过 · {event.up} 赞</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="leading-8 text-muted-foreground">{event.text}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </main>
  );
}

export default App;
