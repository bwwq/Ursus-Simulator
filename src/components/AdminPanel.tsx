import {
  Check,
  Database,
  Download,
  KeyRound,
  Loader2,
  LogIn,
  Plus,
  RefreshCcw,
  Save,
  Shield,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  approvalMinUp,
  approvalNeed,
  approvalRatio,
  createReviewEvent,
  isApproved,
} from "@/lib/reviewStore";
import {
  clearAdminSession,
  createAdminReviewEvent,
  deleteAdminReviewEvent,
  exportAdminDatabase,
  importAdminDatabase,
  loginAdmin,
  logoutAdmin,
  readAdminBootstrap,
  readAdminSession,
  readAdminState,
  setAdminReviewStatus,
  setupAdminAccount,
  updateAdminAiSettings,
  writeAdminSession,
} from "@/lib/serverApi";
import type {
  AdminAiSettings,
  AdminBootstrap,
  AdminState,
  ReviewEvent,
  ReviewOrigin,
  ReviewStatus,
} from "@/lib/types";

const emptyEventForm = {
  id: "",
  title: "",
  text: "",
  choices: ["", "", "", ""],
  origin: "player" as ReviewOrigin,
  tags: "city",
  status: "pending" as ReviewStatus,
  up: 0,
  down: 0,
};

const statusLabels: Record<ReviewStatus, string> = {
  pending: "候审",
  approved: "手动通过",
  rejected: "已拒绝",
};

type AdminPanelProps = {
  onReviewEventsChange: (events: ReviewEvent[]) => void;
  onAiSettingsChange: () => void;
};

function statusVariant(event: ReviewEvent) {
  if (event.status === "rejected") {
    return "destructive" as const;
  }

  if (isApproved(event)) {
    return "default" as const;
  }

  return "outline" as const;
}

function eventStatusText(event: ReviewEvent) {
  if (event.status === "rejected") {
    return statusLabels.rejected;
  }

  if (event.status === "approved") {
    return statusLabels.approved;
  }

  if (isApproved(event)) {
    return event.origin === "lore" ? "已入设定" : "已入单机";
  }

  return statusLabels.pending;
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

function parseImportText(text: string) {
  const parsed = JSON.parse(text) as unknown;
  return parsed;
}

export function AdminPanel({ onReviewEventsChange, onAiSettingsChange }: AdminPanelProps) {
  const [bootstrap, setBootstrap] = useState<AdminBootstrap>();
  const [session, setSession] = useState(readAdminSession());
  const [adminState, setAdminState] = useState<AdminState>();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [settingsDraft, setSettingsDraft] = useState<
    AdminAiSettings & { apiKey: string; clearApiKey: boolean }
  >({
    baseUrl: "",
    model: "",
    allowClientModel: false,
    hasServerKey: false,
    secretSource: "none",
    apiKey: "",
    clearApiKey: false,
  });
  const [eventForm, setEventForm] = useState(emptyEventForm);
  const [importText, setImportText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const approvedCount = useMemo(
    () => adminState?.reviewEvents.filter((event) => isApproved(event)).length ?? 0,
    [adminState?.reviewEvents],
  );

  const loadState = useCallback(async (activeToken = session?.token) => {
    if (!activeToken) {
      return;
    }

    const state = await readAdminState(activeToken);
    setAdminState(state);
    setSettingsDraft({
      ...state.settings,
      apiKey: "",
      clearApiKey: false,
    });
    onReviewEventsChange(state.reviewEvents);
  }, [onReviewEventsChange, session?.token]);

  useEffect(() => {
    let cancelled = false;

    void readAdminBootstrap()
      .then((nextBootstrap) => {
        if (cancelled) {
          return;
        }

        setBootstrap(nextBootstrap);
        if (session?.token) {
          return loadState(session.token).catch(() => {
            clearAdminSession();
            setSession(undefined);
          });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setMessage(error instanceof Error ? error.message : "管理服务不可用。");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loadState, session?.token]);

  async function handleAuth() {
    setBusy(true);
    setMessage("");

    try {
      const nextSession = bootstrap?.needsSetup
        ? await setupAdminAccount(username, password)
        : await loginAdmin(username, password);
      writeAdminSession(nextSession);
      setSession(nextSession);
      setUsername("");
      setPassword("");
      setBootstrap({ needsSetup: false, hiddenPath: bootstrap?.hiddenPath ?? "/admin-ursus" });
      await loadState(nextSession.token);
      setMessage(bootstrap?.needsSetup ? "管理员已创建。" : "已登录。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "认证失败。");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    if (session?.token) {
      await logoutAdmin(session.token).catch(() => undefined);
    }
    clearAdminSession();
    setSession(undefined);
    setAdminState(undefined);
  }

  async function saveSettings() {
    if (!session?.token) {
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const settings = await updateAdminAiSettings(session.token, {
        baseUrl: settingsDraft.baseUrl,
        model: settingsDraft.model,
        allowClientModel: settingsDraft.allowClientModel,
        apiKey: settingsDraft.apiKey,
        clearApiKey: settingsDraft.clearApiKey,
      });
      setSettingsDraft({
        ...settings,
        apiKey: "",
        clearApiKey: false,
      });
      setAdminState((current) => (current ? { ...current, settings } : current));
      onAiSettingsChange();
      setMessage("AI 设置已保存。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存失败。");
    } finally {
      setBusy(false);
    }
  }

  function editEvent(event: ReviewEvent) {
    setEventForm({
      id: event.id,
      title: event.title,
      text: event.text,
      choices: [...event.choices.slice(0, 4), "", "", "", ""].slice(0, 4),
      origin: event.origin,
      tags: event.tags.join(", "),
      status: event.status ?? "pending",
      up: event.up,
      down: event.down,
    });
  }

  function resetEventForm() {
    setEventForm(emptyEventForm);
  }

  async function saveEvent() {
    if (!session?.token) {
      return;
    }

    const baseEvent = createReviewEvent({
      title: eventForm.title,
      text: eventForm.text,
      choices: eventForm.choices,
      origin: eventForm.origin,
      tags: eventForm.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    });
    const event: ReviewEvent = {
      ...baseEvent,
      id: eventForm.id || baseEvent.id,
      up: Math.max(0, Math.round(eventForm.up)),
      down: Math.max(0, Math.round(eventForm.down)),
      status: eventForm.status,
    };

    setBusy(true);
    setMessage("");

    try {
      const result = await createAdminReviewEvent(session.token, event);
      setAdminState((current) => (current ? { ...current, reviewEvents: result.events } : current));
      onReviewEventsChange(result.events);
      resetEventForm();
      setMessage("事件已保存。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "事件保存失败。");
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(id: string, status: ReviewStatus) {
    if (!session?.token) {
      return;
    }

    const events = await setAdminReviewStatus(session.token, id, status);
    setAdminState((current) => (current ? { ...current, reviewEvents: events } : current));
    onReviewEventsChange(events);
  }

  async function removeEvent(id: string) {
    if (!session?.token) {
      return;
    }

    const events = await deleteAdminReviewEvent(session.token, id);
    setAdminState((current) => (current ? { ...current, reviewEvents: events } : current));
    onReviewEventsChange(events);
  }

  async function importDatabase(mode: "append" | "replace") {
    if (!session?.token) {
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const result = await importAdminDatabase(session.token, parseImportText(importText), mode);
      setAdminState((current) => (current ? { ...current, reviewEvents: result.events } : current));
      onReviewEventsChange(result.events);
      setMessage(`已导入 ${result.imported} 条事件。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "导入失败。");
    } finally {
      setBusy(false);
    }
  }

  async function exportDatabase() {
    if (!session?.token) {
      return;
    }

    const exported = await exportAdminDatabase(session.token);
    setImportText(JSON.stringify(exported, null, 2));
    setMessage("数据库内容已生成。");
  }

  if (!session || !adminState) {
    return (
      <div className="admin-auth-wrap">
        <Card className="admin-auth-card">
          <CardHeader>
            <Badge variant="frost" className="w-fit">
              <Shield className="size-3" />
              隐藏管理入口
            </Badge>
            <CardTitle>
              {!bootstrap ? "连接后台" : bootstrap.needsSetup ? "创建管理员" : "管理员登录"}
            </CardTitle>
            <CardDescription>
              {!bootstrap
                ? "正在检查管理员账册。"
                : bootstrap.needsSetup
                  ? "首次部署初始化账号。"
                  : "进入乌萨斯后台账册。"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {message ? <div className="warning-panel">{message}</div> : null}
            <div className="space-y-2">
              <Label htmlFor="admin-username">账号</Label>
              <Input
                id="admin-username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-password">密码</Label>
              <Input
                id="admin-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={bootstrap?.needsSetup ? "new-password" : "current-password"}
              />
            </div>
          </CardContent>
          <CardFooter>
            <Button className="w-full" onClick={handleAuth} disabled={busy || !bootstrap}>
              {busy ? <Loader2 className="animate-spin" /> : <LogIn />}
              {!bootstrap ? "检查中" : bootstrap.needsSetup ? "创建并进入" : "进入后台"}
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="admin-topline">
        <div>
          <Badge variant="frost">
            <Shield className="size-3" />
            {adminState.username}
          </Badge>
          <h2>后台账册</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void loadState()}>
            <RefreshCcw />
            刷新
          </Button>
          <Button variant="outline" onClick={handleLogout}>
            退出
          </Button>
        </div>
      </div>

      {message ? <div className="warning-panel">{message}</div> : null}

      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>服务端 AI</CardTitle>
              <CardDescription>
                {settingsDraft.hasServerKey
                  ? `Key 已配置：${settingsDraft.secretSource}`
                  : "未配置服务端 key"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="admin-base-url">Base URL</Label>
                <Input
                  id="admin-base-url"
                  value={settingsDraft.baseUrl}
                  onChange={(event) =>
                    setSettingsDraft({ ...settingsDraft, baseUrl: event.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-model">模型</Label>
                <Input
                  id="admin-model"
                  value={settingsDraft.model}
                  onChange={(event) =>
                    setSettingsDraft({ ...settingsDraft, model: event.target.value })
                  }
                />
              </div>
              <div className="flex items-center justify-between gap-4 rounded-md border border-border p-3">
                <Label htmlFor="allow-client-model">允许前端指定服务端模型</Label>
                <Switch
                  id="allow-client-model"
                  checked={settingsDraft.allowClientModel}
                  onCheckedChange={(checked) =>
                    setSettingsDraft({ ...settingsDraft, allowClientModel: checked })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-api-key">替换 API key</Label>
                <Input
                  id="admin-api-key"
                  type="password"
                  value={settingsDraft.apiKey}
                  autoComplete="off"
                  onChange={(event) =>
                    setSettingsDraft({ ...settingsDraft, apiKey: event.target.value })
                  }
                  placeholder="留空保持不变"
                />
              </div>
              <div className="flex items-center justify-between gap-4 rounded-md border border-border p-3">
                <Label htmlFor="clear-api-key">清除文件 key</Label>
                <Switch
                  id="clear-api-key"
                  checked={settingsDraft.clearApiKey}
                  onCheckedChange={(checked) =>
                    setSettingsDraft({ ...settingsDraft, clearApiKey: checked })
                  }
                />
              </div>
            </CardContent>
            <CardFooter>
              <Button className="w-full" onClick={saveSettings} disabled={busy}>
                <KeyRound />
                保存 AI 设置
              </Button>
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{eventForm.id ? "编辑事件" : "添加事件"}</CardTitle>
              <CardDescription>事件会写入服务端数据库。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="admin-event-title">标题</Label>
                <Input
                  id="admin-event-title"
                  value={eventForm.title}
                  onChange={(event) => setEventForm({ ...eventForm, title: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-event-text">文本</Label>
                <Textarea
                  id="admin-event-text"
                  value={eventForm.text}
                  onChange={(event) => setEventForm({ ...eventForm, text: event.target.value })}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(["player", "ai", "lore"] as ReviewOrigin[]).map((origin) => (
                  <Button
                    key={origin}
                    type="button"
                    variant={eventForm.origin === origin ? "default" : "outline"}
                    onClick={() => setEventForm({ ...eventForm, origin })}
                  >
                    {reviewOriginLabel(origin)}
                  </Button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(["pending", "approved", "rejected"] as ReviewStatus[]).map((status) => (
                  <Button
                    key={status}
                    type="button"
                    variant={eventForm.status === status ? "default" : "outline"}
                    onClick={() => setEventForm({ ...eventForm, status })}
                  >
                    {statusLabels[status]}
                  </Button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="number"
                  value={eventForm.up}
                  onChange={(event) => setEventForm({ ...eventForm, up: Number(event.target.value) })}
                  aria-label="赞"
                />
                <Input
                  type="number"
                  value={eventForm.down}
                  onChange={(event) => setEventForm({ ...eventForm, down: Number(event.target.value) })}
                  aria-label="踩"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-event-tags">标签</Label>
                <Input
                  id="admin-event-tags"
                  value={eventForm.tags}
                  onChange={(event) => setEventForm({ ...eventForm, tags: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>四个选项</Label>
                {eventForm.choices.map((choice, index) => (
                  <Input
                    key={index}
                    value={choice}
                    onChange={(event) => {
                      const choices = [...eventForm.choices];
                      choices[index] = event.target.value;
                      setEventForm({ ...eventForm, choices });
                    }}
                  />
                ))}
              </div>
            </CardContent>
            <CardFooter className="gap-2">
              <Button className="flex-1" onClick={saveEvent} disabled={busy}>
                {eventForm.id ? <Save /> : <Plus />}
                {eventForm.id ? "保存编辑" : "添加"}
              </Button>
              <Button variant="outline" size="icon" onClick={resetEventForm} aria-label="清空编辑">
                <X />
              </Button>
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>数据库</CardTitle>
              <CardDescription>{adminState.dataFile}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Input
                type="file"
                accept="application/json,.json"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) {
                    void file.text().then(setImportText);
                  }
                }}
              />
              <Textarea
                className="min-h-48 font-mono text-xs"
                value={importText}
                onChange={(event) => setImportText(event.target.value)}
              />
            </CardContent>
            <CardFooter className="flex-wrap gap-2">
              <Button variant="outline" onClick={exportDatabase}>
                <Download />
                导出
              </Button>
              <Button variant="outline" onClick={() => void importDatabase("append")} disabled={busy}>
                <Upload />
                追加
              </Button>
              <Button variant="outline" onClick={() => void importDatabase("replace")} disabled={busy}>
                <Database />
                替换
              </Button>
            </CardFooter>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>事件库</CardTitle>
                <CardDescription>
                  {approvedCount}/{adminState.reviewEvents.length} 已通过审核。
                </CardDescription>
              </div>
              {busy ? (
                <Badge variant="frost">
                  <Loader2 className="size-3 animate-spin" />
                  处理中
                </Badge>
              ) : null}
            </div>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[960px] pr-4">
              <div className="space-y-4">
                {adminState.reviewEvents.map((event) => {
                  const ratio = approvalRatio(event);
                  const need = approvalNeed(event.origin);

                  return (
                    <div key={event.id} className="review-item admin-review-item">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={reviewOriginVariant(event.origin)}>
                            {reviewOriginLabel(event.origin)}
                          </Badge>
                          <Badge variant={statusVariant(event)}>{eventStatusText(event)}</Badge>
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
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <Progress value={ratio * 100} className="h-2 min-w-32 flex-1" />
                        <Button variant="outline" size="sm" onClick={() => editEvent(event)}>
                          <Save />
                          编辑
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void changeStatus(event.id, "approved")}
                        >
                          <Check />
                          通过
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void changeStatus(event.id, "rejected")}
                        >
                          <X />
                          拒绝
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void removeEvent(event.id)}
                        >
                          <Trash2 />
                          删除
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
    </div>
  );
}
