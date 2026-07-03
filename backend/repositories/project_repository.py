from datetime import date, datetime
from typing import Any

from firebase_admin_client import get_firestore_client


PROJECTS_COLLECTION = "projects"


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


def get_project_by_id(project_id: str) -> dict | None:
	if not isinstance(project_id, str) or not project_id.strip():
		raise ValueError("project_id is required")

	normalized_project_id = project_id.strip()

	firestore_client = get_firestore_client()
	snapshot = (
		firestore_client.collection(PROJECTS_COLLECTION)
		.document(normalized_project_id)
		.get()
	)

	if not snapshot.exists:
		return None

	project = snapshot.to_dict() or {}
	project["id"] = snapshot.id
	return _make_json_safe(project)
