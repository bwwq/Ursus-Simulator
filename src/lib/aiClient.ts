import type {
  AiHealth,
  AiOpeningResponse,
  AiProviderConfig,
  AiRun,
  AiSceneResponse,
} from "@/lib/types";

export async function readAiHealth(): Promise<AiHealth> {
  const response = await fetch("/api/ai/health");
  if (!response.ok) {
    throw new Error("无法连接 AI 服务。");
  }
  return response.json() as Promise<AiHealth>;
}

export async function requestAiScene(input: {
  run: AiRun;
  api: AiProviderConfig;
  previousChoice?: string;
}): Promise<AiSceneResponse> {
  const response = await fetch("/api/ai/scene", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const body = (await response.json()) as AiSceneResponse | { error?: string };

  if (!response.ok && !("scene" in body)) {
    throw new Error(body.error || "AI 事件生成失败。");
  }

  return body as AiSceneResponse;
}

export async function requestAiOpening(input: {
  api: AiProviderConfig;
  hint?: string;
}): Promise<AiOpeningResponse> {
  const response = await fetch("/api/ai/opening", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const body = (await response.json()) as AiOpeningResponse | { error?: string };

  if (!response.ok && !("opening" in body)) {
    throw new Error(body.error || "AI 开局生成失败。");
  }

  return body as AiOpeningResponse;
}
