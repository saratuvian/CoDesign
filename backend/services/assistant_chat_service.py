from datetime import datetime, timezone
from typing import Any

from repositories.assistant_chat_repository import (
    create_message,
    delete_conversation,
    list_conversation_messages,
)


_ALLOWED_AUTHORS = {"user", "assistant"}


class AssistantChatService:
    @staticmethod
    def _require_text(value: object, field_name: str) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{field_name} is required")
        return value.strip()

    def list_messages(self, project_id: str, user_uid: str) -> list[dict]:
        normalized_project_id = self._require_text(project_id, "projectId")
        normalized_user_uid = self._require_text(user_uid, "userUid")
        return list_conversation_messages(normalized_project_id, normalized_user_uid)

    def save_message(
        self,
        *,
        project_id: str,
        studio_id: str,
        user_uid: str,
        user_name: str,
        user_role: str,
        author: str,
        text: str,
        request_id: str,
    ) -> dict[str, Any]:
        normalized_project_id = self._require_text(project_id, "projectId")
        normalized_studio_id = self._require_text(studio_id, "studioId")
        normalized_user_uid = self._require_text(user_uid, "userUid")
        normalized_user_name = self._require_text(user_name, "userName")
        normalized_user_role = self._require_text(user_role, "userRole")
        normalized_author = self._require_text(author, "author").lower()
        normalized_text = self._require_text(text, "text")
        normalized_request_id = self._require_text(request_id, "requestId")

        if normalized_author not in _ALLOWED_AUTHORS:
            raise ValueError("author must be 'user' or 'assistant'")

        payload = {
            "projectId": normalized_project_id,
            "studioId": normalized_studio_id,
            "userUid": normalized_user_uid,
            "userName": normalized_user_name,
            "userRole": normalized_user_role,
            "author": normalized_author,
            "text": normalized_text,
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "requestId": normalized_request_id,
        }

        return create_message(payload)

    def clear_conversation(self, project_id: str, user_uid: str) -> int:
        normalized_project_id = self._require_text(project_id, "projectId")
        normalized_user_uid = self._require_text(user_uid, "userUid")
        return delete_conversation(normalized_project_id, normalized_user_uid)
