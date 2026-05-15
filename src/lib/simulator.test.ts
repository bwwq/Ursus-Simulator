import { describe, expect, it } from "vitest";

import {
  approvalRatio,
  createReviewEvent,
  isApproved,
} from "@/lib/reviewStore";
import {
  buildEventPool,
  choicePreview,
  createSoloState,
  defaultAllocation,
  resolveSoloChoice,
} from "@/lib/simulator";
import type { ReviewEvent, SoloEvent, SoloState } from "@/lib/types";

function reviewEvent(overrides: Partial<ReviewEvent>): ReviewEvent {
  return {
    id: "review-test",
    title: "测试事件",
    text: "一队军警在雪夜里敲门。",
    choices: ["开门", "藏人", "逃走", "谈判"],
    origin: "ai",
    up: 1,
    down: 2,
    tags: ["city"],
    createdAt: "2026-05-15T00:00:00.000Z",
    ...overrides,
  };
}

function crownEvent(): SoloEvent {
  return {
    id: "crown-test-event",
    title: "军械库之夜",
    text: "城门打开，人群涌向广场。",
    age: [18, 18],
    weight: 1,
    tags: ["rebel"],
    choices: [
      {
        id: "rise",
        label: "举旗",
        outcome: "雪地里第一次有人向你宣誓。",
        effects: { influence: 100, will: 100, heat: 100 },
        addTags: ["uprising", "armed", "rebel"],
      },
    ],
  };
}

function quietEvent(): SoloEvent {
  return {
    id: "quiet-old-year",
    title: "又一年雪",
    text: "炉灰里没有新命令。",
    age: [36, 80],
    weight: 1,
    tags: ["city"],
    choices: [
      {
        id: "wait",
        label: "熬过去",
        outcome: "你只是又熬过了一年。",
        effects: {},
      },
    ],
  };
}

describe("review approval", () => {
  it("requires 10 likes and uses per-origin approval ratios", () => {
    expect(isApproved(reviewEvent({ origin: "ai", up: 9, down: 0 }))).toBe(false);
    expect(isApproved(reviewEvent({ origin: "ai", up: 10, down: 23 }))).toBe(true);
    expect(isApproved(reviewEvent({ origin: "player", up: 10, down: 10 }))).toBe(true);
    expect(isApproved(reviewEvent({ origin: "lore", up: 10, down: 2 }))).toBe(true);
    expect(isApproved(reviewEvent({ origin: "lore", up: 10, down: 3 }))).toBe(false);
  });

  it("exposes the approval ratio as likes over total votes", () => {
    expect(approvalRatio(reviewEvent({ up: 3, down: 1 }))).toBe(0.75);
  });

  it("lets admin status override vote thresholds", () => {
    expect(isApproved(reviewEvent({ status: "approved", up: 0, down: 9 }))).toBe(true);
    expect(isApproved(reviewEvent({ status: "rejected", up: 9, down: 0 }))).toBe(false);
  });

  it("normalizes locally submitted events to four choices", () => {
    const event = createReviewEvent({
      title: "两难",
      text: "有人敲门。",
      choices: ["开门", "躲起来"],
      origin: "player",
    });

    expect(event.choices).toHaveLength(4);
  });
});

describe("solo simulator", () => {
  it("adds approved review events to the single-player event pool", () => {
    const event = reviewEvent({ id: "approved", up: 10, down: 0 });
    const pool = buildEventPool([event]);

    expect(pool.some((item) => item.id === "review-approved")).toBe(true);
  });

  it("does not add lore submissions to the single-player event pool", () => {
    const event = reviewEvent({ id: "lore-approved", origin: "lore", up: 10, down: 0 });
    const pool = buildEventPool([event]);

    expect(pool.some((item) => item.id === "review-lore-approved")).toBe(false);
  });

  it("creates a playable state with an active event", () => {
    const state = createSoloState("serf", ["bear-blood"], defaultAllocation, []);

    expect(state.age).toBe(8);
    expect(state.activeEvent).toBeDefined();
    expect(state.stats.body).toBeGreaterThan(0);
  });

  it("renders single-player choice previews with localized stat labels", () => {
    expect(
      choicePreview({
        id: "push-cart",
        label: "帮忙推车",
        outcome: "车夫分给你一块硬面包。",
        effects: { ration: 4, heat: -3, will: -2 },
      }),
    ).toBe("口粮 +4 / 追缉 -3 / 意志 -2");
  });

  it("can reach the revolt crown ending through high influence and uprising tags", () => {
    const event = crownEvent();
    const state: SoloState = {
      age: 18,
      stats: {
        body: 60,
        ration: 60,
        will: 60,
        influence: 60,
        heat: 40,
        infection: 10,
      },
      flags: ["rebel", "organizer"],
      originId: "serf",
      talentIds: [],
      history: [],
      activeEvent: event,
      visitedEventIds: [event.id],
    };

    const next = resolveSoloChoice(state, "rise", []);

    expect(next.ending?.id).toBe("crown");
  });

  it("does not award a passive survivor ending for reaching old ages", () => {
    const event = quietEvent();
    const state: SoloState = {
      age: 36,
      stats: {
        body: 90,
        ration: 90,
        will: 90,
        influence: 10,
        heat: 0,
        infection: 0,
      },
      flags: ["city"],
      originId: "serf",
      talentIds: [],
      history: [],
      activeEvent: event,
      visitedEventIds: [event.id],
    };

    const next = resolveSoloChoice(state, "wait", []);

    expect(next.ending?.id).not.toBe("survivor");
    expect(next.ending).toBeUndefined();
    expect(next.stats.body).toBeLessThan(state.stats.body);
  });
});
