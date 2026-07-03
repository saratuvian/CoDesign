from datetime import date, datetime
from typing import Any

from google.cloud.firestore_v1 import FieldFilter

from firebase_admin_client import get_firestore_client


NOTIFICATIONS_COLLECTION = "notifications"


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


def list_project_notifications(project_id: str) -> list[dict]:
	if not isinstance(project_id, str) or not project_id.strip():
		raise ValueError("project_id is required")

	normalized_project_id = project_id.strip()

	firestore_client = get_firestore_client()
	query = firestore_client.collection(NOTIFICATIONS_COLLECTION).where(
		filter=FieldFilter("projectId", "==", normalized_project_id)
	)

	notifications: list[dict] = []
	for snapshot in query.stream():
		notification = snapshot.to_dict() or {}
		notification["id"] = snapshot.id
		notifications.append(_make_json_safe(notification))

	return notifications
