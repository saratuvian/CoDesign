"use client";

import { Fragment } from "react";
import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { assistantService } from "@/lib/assistant-service";
import { useApp } from "@/lib/app-context";
import type { ChatMessage } from "@/lib/types";
import { Send } from "lucide-react";

const suggestions = [
  { emoji: "📊", text: "מצב הפרויקט", value: "📊 מצב הפרויקט" },
  { emoji: "📁", text: "קבצים", value: "📁 קבצים" },
  { emoji: "📊", text: "סכם תקציב", value: "📊 סכם תקציב" },
  { emoji: "📅", text: "פגישות", value: "📅 פגישות" },
  { emoji: "✅", text: "החלטות", value: "✅ החלטות" },
];

const FILE_KIND_OPTIONS = [
  "תוכניות",
  "מסמכים",
  "חשבוניות",
  "חוזים",
  "Moodboard",
];

const MEETINGS_OPTIONS = [
  "הפגישה הבאה",
  "פגישות קרובות",
  "ממתינות לאישור לקוח",
];

const DECISIONS_OPTIONS = ["ממתינות לאישור", "אושרו", "בקשות שינוי"];

type QuickAction = {
  label: string;
  value: string;
  mode?: "kind" | "meetings" | "decisions";
};

type AssistantFileLink = {
  label: string;
  href: string;
};

type AssistantMessagePart =
  | {
      type: "text";
      text: string;
    }
  | {
      type: "link";
      link: AssistantFileLink;
    };

type AssistantChatMessage = ChatMessage & {
  quickActions?: QuickAction[];
  parts?: AssistantMessagePart[];
};

const leadingEmojiPattern =
  /^(\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?)*)\s+([\s\S]+)$/u;

function splitLeadingEmoji(
  text: string,
): { emoji: string; text: string } | null {
  const match = text.match(leadingEmojiPattern);
  if (!match || !match[1] || !match[2]) {
    return null;
  }

  return {
    emoji: match[1],
    text: match[2],
  };
}

function renderLeadingEmojiTextLine(line: string) {
  const split = splitLeadingEmoji(line);
  if (!split) {
    return line;
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{split.text}</span>
      <span aria-hidden="true">{split.emoji}</span>
    </span>
  );
}

function renderAssistantResponseText(text: string) {
  const lines = text.split("\n");

  return lines.map((line, index) => (
    <Fragment key={`line-${index}`}>
      {renderLeadingEmojiTextLine(line)}
      {index < lines.length - 1 ? <br /> : null}
    </Fragment>
  ));
}

function normalizeUserDisplayText(text: string): string {
  const trimmed = text.trim();
  const kindPrefix = "__file_search_kind__:";
  const namePrefix = "__file_search_name__:";
  const meetingsPrefix = "__meetings_action__:";
  const decisionsPrefix = "__decisions_action__:";

  if (trimmed.startsWith(kindPrefix)) {
    return trimmed.slice(kindPrefix.length).trim();
  }

  if (trimmed.startsWith(namePrefix)) {
    return trimmed.slice(namePrefix.length).trim();
  }

  if (trimmed.startsWith(meetingsPrefix)) {
    return trimmed.slice(meetingsPrefix.length).trim();
  }

  if (trimmed.startsWith(decisionsPrefix)) {
    return trimmed.slice(decisionsPrefix.length).trim();
  }

  return trimmed;
}

function parseAssistantReplyContent(replyText: string): {
  displayText: string;
  parts: AssistantMessagePart[];
} {
  const lines = replyText.split("\n");
  const parts: AssistantMessagePart[] = [];
  let textBuffer: string[] = [];

  function flushTextBuffer() {
    if (textBuffer.length === 0) {
      return;
    }

    const bufferedText = textBuffer.join("\n").trim();
    textBuffer = [];
    if (!bufferedText) {
      return;
    }

    parts.push({ type: "text", text: bufferedText });
  }

  for (const line of lines) {
    const match = line.match(
      /^\s*קישור לפתיחה:\s*((?:https?:\/\/|blob:)\S+)\s*$/,
    );
    if (match && match[1]) {
      flushTextBuffer();
      parts.push({
        type: "link",
        link: { label: "פתח קובץ", href: match[1] },
      });
      continue;
    }

    textBuffer.push(line);
  }

  flushTextBuffer();

  const firstTextPart = parts.find((part) => part.type === "text");

  return {
    displayText: firstTextPart?.type === "text" ? firstTextPart.text : "",
    parts,
  };
}

export function AssistantTab({ projectId }: { projectId: string }) {
  const { role, authUser, studioId } = useApp();
  const [messages, setMessages] = useState<AssistantChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [awaitingFileNameQuery, setAwaitingFileNameQuery] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const messagesScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const userUid = authUser?.uid?.trim();
    if (!projectId || !userUid) {
      setMessages([]);
      setAwaitingFileNameQuery(false);
      return;
    }
    const resolvedUserUid = userUid;

    let cancelled = false;

    async function loadMessages() {
      setLoadingMessages(true);
      try {
        const storedMessages = await assistantService.getMessages(
          projectId,
          resolvedUserUid,
        );
        if (cancelled) {
          return;
        }

        const mapped: AssistantChatMessage[] = storedMessages.map((item) => {
          const author = item.author === "assistant" ? "assistant" : "client";
          const parsed =
            author === "assistant"
              ? parseAssistantReplyContent(item.text)
              : { displayText: item.text, parts: [] as AssistantMessagePart[] };

          return {
            id: item.id,
            author,
            text: author === "assistant" ? parsed.displayText : item.text,
            quickActions:
              author === "assistant" ? buildQuickActions(item.text) : undefined,
            parts: author === "assistant" ? parsed.parts : undefined,
          };
        });

        setMessages(mapped);
        const lastAssistant = [...storedMessages]
          .reverse()
          .find((item) => item.author === "assistant");
        setAwaitingFileNameQuery(
          (lastAssistant?.text || "").trim() ===
            "כתבי את שם הקובץ או חלק ממנו.",
        );
      } catch (error) {
        console.error("[assistant] load messages failed", error);
        if (!cancelled) {
          setMessages([]);
          setAwaitingFileNameQuery(false);
        }
      } finally {
        if (!cancelled) {
          setLoadingMessages(false);
        }
      }
    }

    void loadMessages();

    return () => {
      cancelled = true;
    };
  }, [projectId, authUser?.uid]);

  useEffect(() => {
    const scrollContainer = messagesScrollRef.current;
    if (!scrollContainer) {
      return;
    }

    scrollContainer.scrollTop = scrollContainer.scrollHeight;
  }, [messages]);

  function buildQuickActions(replyText: string): QuickAction[] | undefined {
    const normalized = replyText.trim();

    if (normalized === "איך תרצי לחפש?") {
      return [
        { label: "לפי שם קובץ", value: "לפי שם קובץ" },
        { label: "לפי סוג קובץ", value: "לפי סוג קובץ" },
      ];
    }

    if (normalized.startsWith("בחרי סוג קובץ:")) {
      return FILE_KIND_OPTIONS.map((kind) => ({
        label: kind,
        value: kind,
        mode: "kind",
      }));
    }

    if (normalized === "איך תרצי לחפש פגישות?") {
      return MEETINGS_OPTIONS.map((option) => ({
        label: option,
        value: option,
        mode: "meetings",
      }));
    }

    if (normalized === "מה תרצי לבדוק לגבי החלטות?") {
      return DECISIONS_OPTIONS.map((option) => ({
        label: option,
        value: option,
        mode: "decisions",
      }));
    }

    return undefined;
  }

  async function send(text: string, displayText?: string) {
    const value = text.trim();
    if (!value) return;
    const mappedValue =
      value === "✅ החלטות"
        ? "חפש החלטות"
        : value === "📁 קבצים"
          ? "חפש קובץ"
          : value === "📊 סכם תקציב"
            ? "📊 סכם תקציב"
            : value === "📅 פגישות"
              ? "חפש פגישות"
              : value;
    const userMsg: ChatMessage = {
      id: `u${Date.now()}`,
      author: "client",
      text: (displayText ?? normalizeUserDisplayText(value)).trim(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");

    try {
      const assistantReply = await assistantService.sendMessage(mappedValue, {
        projectId,
        role,
        userUid: authUser?.uid,
        studioId: studioId ?? undefined,
        userName: authUser?.displayName ?? undefined,
      });
      const parsedReply = parseAssistantReplyContent(assistantReply);
      const reply: ChatMessage = {
        id: `a${Date.now()}`,
        author: "assistant",
        text: parsedReply.displayText,
      };
      const quickActions = buildQuickActions(assistantReply);
      const nextReply: AssistantChatMessage = {
        ...reply,
        quickActions,
        parts: parsedReply.parts,
      };
      setMessages((prev) => [...prev, nextReply]);
      setAwaitingFileNameQuery(
        assistantReply.trim() === "כתבי את שם הקובץ או חלק ממנו.",
      );
    } catch (error) {
      console.error("[assistant] send failed", error);
      const fallbackReply: ChatMessage = {
        id: `a${Date.now()}`,
        author: "assistant",
        text: "אירעה שגיאה בשליחת ההודעה לעוזר. אפשר לנסות שוב בעוד רגע.",
      };
      setMessages((prev) => [...prev, fallbackReply]);
      setAwaitingFileNameQuery(false);
    }
  }

  async function sendFileSearchByName(text: string) {
    const query = text.trim();
    if (!query) return;
    await send(`__file_search_name__:${query}`, query);
  }

  async function sendFileSearchByKind(kind: string) {
    const value = kind.trim();
    if (!value) return;
    await send(`__file_search_kind__:${value}`, value);
  }

  async function handleMessageQuickAction(action: QuickAction) {
    if (action.mode === "kind") {
      await sendFileSearchByKind(action.value);
      return;
    }

    if (action.mode === "meetings") {
      const value = action.value.trim();
      if (!value) return;
      await send(`__meetings_action__:${value}`, value);
      return;
    }

    if (action.mode === "decisions") {
      const value = action.value.trim();
      if (!value) return;
      await send(`__decisions_action__:${value}`, value);
      return;
    }

    await send(action.value);
  }

  async function handleClearChat() {
    const userUid = authUser?.uid?.trim();
    if (!projectId || !userUid) {
      return;
    }

    try {
      await assistantService.clearChat(projectId, userUid);
      setMessages([]);
      setAwaitingFileNameQuery(false);
    } catch (error) {
      console.error("[assistant] clear chat failed", error);
      const fallbackReply: ChatMessage = {
        id: `a${Date.now()}`,
        author: "assistant",
        text: "אירעה שגיאה בניקוי הצ׳אט. אפשר לנסות שוב בעוד רגע.",
      };
      setMessages((prev) => [...prev, fallbackReply]);
    }
  }

  return (
    <div className="mx-auto -mt-4 flex h-[calc(100vh-10rem)] max-w-4xl flex-col gap-3">
      <div className="flex flex-col items-center justify-center gap-1 text-center">
        <h3
          className="font-heading text-2xl font-extrabold leading-tight md:text-3xl"
          style={{
            backgroundImage:
              "linear-gradient(to left, #3f2a20, #6b4f3f, #c1884f)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            filter:
              "drop-shadow(0 2px 4px rgba(0,0,0,0.22)) drop-shadow(0 5px 10px rgba(107,79,63,0.20))",
          }}
        >
          העוזר החכם של CoDesign
        </h3>
      </div>

      <Card className="flex flex-1 flex-col overflow-hidden">
        <div
          ref={messagesScrollRef}
          className="flex-1 space-y-4 overflow-y-auto px-4 pt-3 pb-2"
        >
          {!loadingMessages && messages.length === 0 ? (
            <div className="flex h-full min-h-[10rem] items-center justify-center">
              <p className="rounded-2xl border border-border bg-card px-5 py-3 text-base font-semibold text-foreground shadow-sm">
                שלום, כיצד אוכל לעזור?
              </p>
            </div>
          ) : null}

          {messages.map((m) => (
            <div
              key={m.id}
              className={
                m.author === "client"
                  ? "flex justify-start"
                  : "flex justify-end"
              }
            >
              <div
                className={
                  m.author === "client"
                    ? "max-w-[80%] rounded-2xl rounded-tr-sm border border-user-message-border bg-user-message-bg px-4 py-2.5 text-user-message-text transition-colors hover:bg-user-message-hover"
                    : "max-w-[80%] rounded-2xl rounded-tl-sm border border-assistant-message-border bg-assistant-message-bg px-4 py-2.5 text-assistant-message-text transition-colors hover:bg-assistant-message-hover"
                }
              >
                {m.author === "assistant" && m.parts && m.parts.length > 0 ? (
                  <div className="mt-2 space-y-2">
                    {m.parts.map((part, index) =>
                      part.type === "text" ? (
                        <p
                          key={`${m.id}-text-${index}`}
                          className="text-sm leading-relaxed"
                        >
                          {renderAssistantResponseText(part.text)}
                        </p>
                      ) : (
                        <a
                          key={`${m.id}-link-${index}`}
                          href={part.link.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex rounded-full border border-current/25 bg-transparent px-3 py-1 text-xs text-current transition-opacity hover:opacity-90"
                        >
                          {part.link.label}
                        </a>
                      ),
                    )}
                  </div>
                ) : (
                  <p className="text-sm leading-relaxed">
                    {renderAssistantResponseText(m.text)}
                  </p>
                )}
                {m.author === "assistant" &&
                m.quickActions &&
                m.quickActions.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {m.quickActions.map((action) => (
                      <button
                        key={`${m.id}-${action.label}`}
                        onClick={() => void handleMessageQuickAction(action)}
                        className="rounded-full border border-current/25 bg-transparent px-3 py-1 text-xs text-current transition-opacity hover:opacity-90"
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-border p-2">
          <div className="mb-1 text-xs text-muted-foreground">
            {loadingMessages ? "טוען שיחה..." : ""}
          </div>

          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s.value}
                  onClick={() => void send(s.value)}
                  className="rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span>{s.text}</span>
                    <span aria-hidden="true">{s.emoji}</span>
                  </span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleClearChat()}
              className="shrink-0 rounded-full border border-destructive/30 bg-destructive/10 px-3 py-1 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/15"
            >
              נקה צ׳אט
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (awaitingFileNameQuery) {
                void sendFileSearchByName(input);
                return;
              }

              void send(input);
            }}
            className="flex gap-2"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="כתבו הודעה..."
              className="flex-1"
            />
            <Button type="submit" size="icon" aria-label="שליחה">
              <Send className="size-4" />
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
