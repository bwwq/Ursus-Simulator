import type {
  AdminBootstrap,
  AdminState,
  ReviewEvent,
  ReviewStatus,
} from "@/lib/types";

const adminSessionKey = "ursus-admin-session-v1";
const voterSeedKey = "ursus-voter-seed-v1";

type AdminSession = {
  token: string;
  username: string;
};

async function readJson<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };

  if (!response.ok) {
    throw new Error(data.error || `请求失败：${response.status}`);
  }

  return data;
}

function adminHeaders(token: string) {
  return {
    "content-type": "application/json",
    authorization: `Bearer ${token}`,
  };
}

function makeRandomId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function readVoterSeed() {
  try {
    const existing = localStorage.getItem(voterSeedKey);
    if (existing) {
      return existing;
    }

    const next = makeRandomId();
    localStorage.setItem(voterSeedKey, next);
    return next;
  } catch {
    return "no-local-storage";
  }
}

async function hashText(text: string) {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const data = new TextEncoder().encode(text);
    const hash = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hash))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  }

  let hash = 0;
  for (const char of text) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0;
  }

  return `fallback-${Math.abs(hash)}-${text.length}`;
}

async function browserVoterKey() {
  if (typeof window === "undefined") {
    return "";
  }

  const parts = [
    readVoterSeed(),
    navigator.userAgent,
    navigator.language,
    navigator.platform,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    String(screen.width),
    String(screen.height),
    String(screen.colorDepth),
    String(window.devicePixelRatio),
  ];

  return hashText(parts.join("|"));
}

export function readAdminSession(): AdminSession | undefined {
  try {
    const raw = sessionStorage.getItem(adminSessionKey);
    return raw ? (JSON.parse(raw) as AdminSession) : undefined;
  } catch {
    return undefined;
  }
}

export function writeAdminSession(session: AdminSession) {
  sessionStorage.setItem(adminSessionKey, JSON.stringify(session));
}

export function clearAdminSession() {
  sessionStorage.removeItem(adminSessionKey);
}

export async function readServerReviewEvents() {
  const data = await readJson<{ events: ReviewEvent[] }>(await fetch("/api/review/events"));
  return data.events;
}

export async function submitServerReviewEvent(event: ReviewEvent) {
  const data = await readJson<{ event: ReviewEvent; events: ReviewEvent[] }>(
    await fetch("/api/review/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(event),
    }),
  );
  return data;
}

export async function voteServerReviewEvent(id: string, vote: "up" | "down") {
  const voterKey = await browserVoterKey();
  const data = await readJson<{ events: ReviewEvent[] }>(
    await fetch(`/api/review/events/${encodeURIComponent(id)}/vote`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ vote, voterKey }),
    }),
  );
  return data.events;
}

export async function readAdminBootstrap() {
  return readJson<AdminBootstrap>(await fetch("/api/admin/bootstrap"));
}

export async function setupAdminAccount(username: string, password: string) {
  return readJson<AdminSession>(
    await fetch("/api/admin/setup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, password }),
    }),
  );
}

export async function loginAdmin(username: string, password: string) {
  return readJson<AdminSession>(
    await fetch("/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, password }),
    }),
  );
}

export async function logoutAdmin(token: string) {
  await readJson<{ ok: true }>(
    await fetch("/api/admin/logout", {
      method: "POST",
      headers: adminHeaders(token),
    }),
  );
}

export async function readAdminState(token: string) {
  return readJson<AdminState>(
    await fetch("/api/admin/state", {
      headers: { authorization: `Bearer ${token}` },
    }),
  );
}

export async function updateAdminAiSettings(
  token: string,
  input: {
    baseUrl: string;
    model: string;
    allowClientModel: boolean;
    apiKey?: string;
    clearApiKey?: boolean;
  },
) {
  const data = await readJson<Pick<AdminState, "settings">>(
    await fetch("/api/admin/ai-settings", {
      method: "PUT",
      headers: adminHeaders(token),
      body: JSON.stringify(input),
    }),
  );
  return data.settings;
}

export async function createAdminReviewEvent(token: string, event: ReviewEvent) {
  const data = await readJson<{ event: ReviewEvent; events: ReviewEvent[] }>(
    await fetch("/api/admin/review-events", {
      method: "POST",
      headers: adminHeaders(token),
      body: JSON.stringify(event),
    }),
  );
  return data;
}

export async function setAdminReviewStatus(
  token: string,
  id: string,
  status: ReviewStatus,
) {
  const data = await readJson<{ events: ReviewEvent[] }>(
    await fetch(`/api/admin/review-events/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      headers: adminHeaders(token),
      body: JSON.stringify({ status }),
    }),
  );
  return data.events;
}

export async function deleteAdminReviewEvent(token: string, id: string) {
  const data = await readJson<{ events: ReviewEvent[] }>(
    await fetch(`/api/admin/review-events/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${token}` },
    }),
  );
  return data.events;
}

export async function importAdminDatabase(
  token: string,
  payload: unknown,
  mode: "append" | "replace",
) {
  const body = Array.isArray(payload)
    ? { reviewEvents: payload, mode }
    : {
        ...(typeof payload === "object" && payload !== null ? payload : { reviewEvents: [] }),
        mode,
      };
  const data = await readJson<{ events: ReviewEvent[]; imported: number; mode: string }>(
    await fetch("/api/admin/import", {
      method: "POST",
      headers: adminHeaders(token),
      body: JSON.stringify(body),
    }),
  );
  return data;
}

export async function exportAdminDatabase(token: string) {
  return readJson<unknown>(
    await fetch("/api/admin/export", {
      headers: { authorization: `Bearer ${token}` },
    }),
  );
}
