const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:5000";

interface AssistantChatResponse {
  reply?: string;
}

interface AssistantChatStoredMessage {
  id: string;
  projectId: string;
  studioId: string;
  userUid: string;
  userName: string;
  userRole: string;
  author: "user" | "assistant";
  text: string;
  createdAt: string;
  requestId: string;
}

interface AssistantChatMessagesResponse {
  messages?: AssistantChatStoredMessage[];
}

interface AssistantChatDeleteResponse {
  deleted?: number;
}

export interface AssistantChatContext {
  projectId?: string;
  role?: string;
  userUid?: string;
  studioId?: string;
  userName?: string;
}

export const assistantService = {
  async getMessages(
    projectId: string,
    userUid: string,
  ): Promise<AssistantChatStoredMessage[]> {
    const projectIdValue = projectId.trim();
    const userUidValue = userUid.trim();
    if (!projectIdValue || !userUidValue) {
      throw new Error("projectId and userUid are required");
    }

    const params = new URLSearchParams({
      projectId: projectIdValue,
      userUid: userUidValue,
    });
    const response = await fetch(
      `${API_BASE_URL}/api/assistant/chat/messages?${params.toString()}`,
      { method: "GET" },
    );

    if (!response.ok) {
      throw new Error(`Assistant messages request failed: ${response.status}`);
    }

    const data = (await response.json()) as AssistantChatMessagesResponse;
    return Array.isArray(data.messages) ? data.messages : [];
  },

  async clearChat(projectId: string, userUid: string): Promise<number> {
    const projectIdValue = projectId.trim();
    const userUidValue = userUid.trim();
    if (!projectIdValue || !userUidValue) {
      throw new Error("projectId and userUid are required");
    }

    const params = new URLSearchParams({
      projectId: projectIdValue,
      userUid: userUidValue,
    });
    const response = await fetch(
      `${API_BASE_URL}/api/assistant/chat/messages?${params.toString()}`,
      { method: "DELETE" },
    );

    if (!response.ok) {
      throw new Error(`Assistant clear request failed: ${response.status}`);
    }

    const data = (await response.json()) as AssistantChatDeleteResponse;
    return typeof data.deleted === "number" ? data.deleted : 0;
  },

  async sendMessage(
    message: string,
    context?: AssistantChatContext,
  ): Promise<string> {
    const response = await fetch(`${API_BASE_URL}/api/assistant/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message, context }),
    });

    if (!response.ok) {
      throw new Error(`Assistant request failed: ${response.status}`);
    }

    const data = (await response.json()) as AssistantChatResponse;
    const reply = typeof data.reply === "string" ? data.reply.trim() : "";

    if (!reply) {
      throw new Error("Assistant response is missing reply text");
    }

    return reply;
  },
};
