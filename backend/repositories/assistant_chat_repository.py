from datetime import date, datetime
from typing import Any

from google.cloud.firestore_v1 import FieldFilter

from firebase_admin_client import get_firestore_client


ASSISTANT_MESSAGES_COLLECTION = "assistant_messages"


def _make_json_safe(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(key): _make_json_safe(item) for key, item in value.items()}

    if isinstance(value, list):
        return [_make_json_safe(item) for item in value]

    if isinstance(value, tuple):
        return [_make_json_safe(item) for item in value]

    if isinstance(value, (datetime, date)):
        return value.isoformat()

    if isinstance(value, bytes):
        return value.decode("utf-8", errors="replace")

    if hasattr(value, "path") and not isinstance(value, str):
        return getattr(value, "path")

    if hasattr(value, "to_dict") and callable(value.to_dict):
        return _make_json_safe(value.to_dict())

    return value


def list_conversation_messages(project_id: str, user_uid: str) -> list[dict]:
    firestore_client = get_firestore_client()
    query = (
        firestore_client.collection(ASSISTANT_MESSAGES_COLLECTION)
        .where(filter=FieldFilter("projectId", "==", project_id))
        .where(filter=FieldFilter("userUid", "==", user_uid))
    )

    messages: list[dict] = []
    for snapshot in query.stream():
        message = snapshot.to_dict() or {}
        message["id"] = snapshot.id
        messages.append(_make_json_safe(message))

    messages.sort(key=lambda item: str(item.get("createdAt", "")))
    return messages


def create_message(payload: dict[str, Any]) -> dict[str, Any]:
    firestore_client = get_firestore_client()
    created_ref = firestore_client.collection(ASSISTANT_MESSAGES_COLLECTION).document()
    created_ref.set(payload)
    return {"id": created_ref.id, **_make_json_safe(payload)}


def delete_conversation(project_id: str, user_uid: str) -> int:
    firestore_client = get_firestore_client()
    query = (
        firestore_client.collection(ASSISTANT_MESSAGES_COLLECTION)
        .where(filter=FieldFilter("projectId", "==", project_id))
        .where(filter=FieldFilter("userUid", "==", user_uid))
    )

    deleted_count = 0
    for snapshot in query.stream():
        snapshot.reference.delete()
        deleted_count += 1

    return deleted_count
