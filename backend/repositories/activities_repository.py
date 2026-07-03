from datetime import date, datetime
from typing import Any

from google.cloud.firestore_v1 import FieldFilter

from firebase_admin_client import get_firestore_client


ACTIVITIES_COLLECTION = "activities"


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


def list_project_activities(project_id: str) -> list[dict]:
	if not isinstance(project_id, str) or not project_id.strip():
		raise ValueError("project_id is required")

	normalized_project_id = project_id.strip()

	firestore_client = get_firestore_client()
	query = firestore_client.collection(ACTIVITIES_COLLECTION).where(
		filter=FieldFilter("projectId", "==", normalized_project_id)
	)

	activities: list[dict] = []
	for snapshot in query.stream():
		activity = snapshot.to_dict() or {}
		activity["id"] = snapshot.id
		activities.append(_make_json_safe(activity))

	return activities
