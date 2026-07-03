from datetime import datetime

from repositories.files_repository import list_project_files


FILE_KINDS = (
    "תוכניות",
    "מסמכים",
    "חשבוניות",
    "חוזים",
    "Moodboard",
)


class FileSearchService:
    @staticmethod
    def _normalize_text(value: object) -> str:
        if isinstance(value, str):
            return value.strip().lower()
        return ""

    @staticmethod
    def _parse_datetime(value: object) -> datetime | None:
        if isinstance(value, datetime):
            return value
        if not isinstance(value, str):
            return None

        text = value.strip()
        if not text:
            return None

        normalized = text.replace("Z", "+00:00")
        try:
            return datetime.fromisoformat(normalized)
        except ValueError:
            pass

        known_formats = (
            "%d.%m.%Y %H:%M",
            "%d.%m.%Y",
            "%Y-%m-%d %H:%M",
            "%Y-%m-%d",
        )
        for fmt in known_formats:
            try:
                return datetime.strptime(text, fmt)
            except ValueError:
                continue

        return None

    def _is_visible_for_role(self, file_doc: dict, role: str | None) -> bool:
        if not role:
            return True

        visible_to = file_doc.get("visibleTo")
        if not isinstance(visible_to, list) or not visible_to:
            return True

        normalized_role = self._normalize_text(role)
        return any(self._normalize_text(value) == normalized_role for value in visible_to)

    def _matches_name(self, file_doc: dict, name_query: str | None) -> bool:
        if not name_query:
            return True

        normalized_query = self._normalize_text(name_query)
        if not normalized_query:
            return True

        candidates = (
            file_doc.get("name"),
            file_doc.get("originalFileName"),
        )
        return any(normalized_query in self._normalize_text(candidate) for candidate in candidates)

    def _matches_kind(self, file_doc: dict, kind_query: str | None) -> bool:
        if not kind_query:
            return True

        return self._normalize_text(file_doc.get("kind")) == self._normalize_text(kind_query)

    def _sort_timestamp(self, file_doc: dict) -> datetime:
        created_at = self._parse_datetime(file_doc.get("createdAt"))
        if created_at is not None:
            return created_at

        upload_date = self._parse_datetime(file_doc.get("uploadDate"))
        if upload_date is not None:
            return upload_date

        return datetime.min

    def search_project_files(
        self,
        project_id: str,
        role: str | None = None,
        name_query: str | None = None,
        kind_query: str | None = None,
        limit: int = 5,
    ) -> list[dict]:
        if not isinstance(project_id, str) or not project_id.strip():
            raise ValueError("project_id is required")

        if limit <= 0:
            return []

        normalized_kind_query = kind_query.strip() if isinstance(kind_query, str) else None
        if normalized_kind_query and normalized_kind_query not in FILE_KINDS:
            normalized_kind_query = None

        files = list_project_files(project_id.strip())

        filtered = [
            project_file
            for project_file in files
            if self._is_visible_for_role(project_file, role)
            and self._matches_name(project_file, name_query)
            and self._matches_kind(project_file, normalized_kind_query)
        ]

        filtered.sort(key=self._sort_timestamp, reverse=True)
        return filtered[:limit]