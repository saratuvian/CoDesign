from datetime import date, datetime, timezone
from typing import Any

from google.cloud.firestore_v1 import FieldFilter

from firebase_admin_client import get_firestore_client


DECISIONS_COLLECTION = "decisions"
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


def list_project_decisions(project_id: str) -> list[dict]:
    if not isinstance(project_id, str) or not project_id.strip():
        raise ValueError("project_id is required")

    normalized_project_id = project_id.strip()

    firestore_client = get_firestore_client()
    query = firestore_client.collection(DECISIONS_COLLECTION).where(
        filter=FieldFilter("projectId", "==", normalized_project_id)
    )

    decisions: list[dict] = []
    for snapshot in query.stream():
        decision = snapshot.to_dict() or {}
        decision["id"] = snapshot.id
        decisions.append(_make_json_safe(decision))

    return decisions


def _resolve_studio_id(project_id: str, studio_id: str | None) -> str:
    if isinstance(studio_id, str) and studio_id.strip():
        return studio_id.strip()

    firestore_client = get_firestore_client()
    project_snapshot = firestore_client.collection(PROJECTS_COLLECTION).document(project_id).get()
    if not project_snapshot.exists:
        raise ValueError("project not found")

    project_data = project_snapshot.to_dict() or {}
    resolved_studio_id = str(project_data.get("studioId", "")).strip()
    if not resolved_studio_id:
        raise ValueError("studioId is missing for project")

    return resolved_studio_id


def create_visualization_change_request(
    project_id: str,
    title: str,
    description: str,
    *,
    studio_id: str | None = None,
    status: str = "ממתין לאישור",
    created_by: str = "assistant",
) -> dict[str, Any]:
    if not isinstance(project_id, str) or not project_id.strip():
        raise ValueError("project_id is required")
    if not isinstance(title, str) or not title.strip():
        raise ValueError("title is required")
    if not isinstance(description, str) or not description.strip():
        raise ValueError("description is required")
    if not isinstance(status, str) or not status.strip():
        raise ValueError("status is required")
    if not isinstance(created_by, str) or not created_by.strip():
        raise ValueError("created_by is required")

    normalized_project_id = project_id.strip()
    normalized_title = title.strip()
    normalized_description = description.strip()
    normalized_status = status.strip()
    normalized_created_by = created_by.strip()

    resolved_studio_id = _resolve_studio_id(normalized_project_id, studio_id)
    now_iso = datetime.now(timezone.utc).isoformat()

    payload = {
        "projectId": normalized_project_id,
        "studioId": resolved_studio_id,
        "title": normalized_title,
        "description": normalized_description,
        "status": normalized_status,
        "createdAt": now_iso,
        "updatedAt": now_iso,
        "createdBy": normalized_created_by,
        "updatedBy": normalized_created_by,
        "source": "assistant",
        "requestType": "visualization-change",
    }

    firestore_client = get_firestore_client()
    created_ref = firestore_client.collection(DECISIONS_COLLECTION).document()
    created_ref.set(payload)

    return {"id": created_ref.id, **payload}