import type { ReviewEvent, ReviewOrigin } from "@/lib/types";

const storageKey = "ursus-simulator-review-events-v1";

export const emptyReviewEvents: ReviewEvent[] = [];
export const approvalMinUp = 10;

function makeId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function safeParse(value: string | null) {
  if (!value) {
    return emptyReviewEvents;
  }

  try {
    const parsed = JSON.parse(value) as ReviewEvent[];
    return Array.isArray(parsed) ? parsed : emptyReviewEvents;
  } catch {
    return emptyReviewEvents;
  }
}

export function readReviewEvents() {
  return safeParse(localStorage.getItem(storageKey));
}

export function writeReviewEvents(events: ReviewEvent[]) {
  localStorage.setItem(storageKey, JSON.stringify(events));
}

export function createReviewEvent(input: {
  title: string;
  text: string;
  choices: string[];
  origin: ReviewOrigin;
  tags?: string[];
}) {
  const defaultChoices = ["顶上去", "先保命", "绕开它", "赌一把"];
  const cleanChoices = input.choices
    .map((choice) => choice.trim())
    .filter(Boolean)
    .slice(0, 4);

  while (cleanChoices.length < 4) {
    cleanChoices.push(defaultChoices[cleanChoices.length]);
  }

  return {
    id: makeId(),
    title: input.title.trim() || "无名事件",
    text: input.text.trim(),
    choices: cleanChoices,
    origin: input.origin,
    up: 0,
    down: 0,
    tags: input.tags ?? ["city"],
    createdAt: new Date().toISOString(),
  } satisfies ReviewEvent;
}

export function approvalNeed(origin: ReviewOrigin) {
  if (origin === "ai") {
    return 0.3;
  }

  if (origin === "lore") {
    return 0.8;
  }

  return 0.5;
}

export function approvalRatio(event: ReviewEvent) {
  const total = event.up + event.down;
  return total === 0 ? 0 : event.up / total;
}

export function isApproved(event: ReviewEvent) {
  if (event.status === "approved") {
    return true;
  }

  if (event.status === "rejected") {
    return false;
  }

  return event.up >= approvalMinUp && approvalRatio(event) >= approvalNeed(event.origin);
}

export function voteReviewEvent(
  events: ReviewEvent[],
  id: string,
  vote: "up" | "down",
) {
  return events.map((event) => {
    if (event.id !== id) {
      return event;
    }

    return {
      ...event,
      up: vote === "up" ? event.up + 1 : event.up,
      down: vote === "down" ? event.down + 1 : event.down,
    };
  });
}
