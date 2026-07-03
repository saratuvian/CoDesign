from datetime import datetime

from datetime_utils import parse_datetime_utc
from repositories.decisions_repository import list_project_decisions


class DecisionsAssistantService:
    approved_statuses = {"אושר", "approved"}
    change_requested_statuses = {"נדרש שינוי", "change requested", "changes requested"}
    pending_statuses = {"ממתין לאישור"}

    @staticmethod
    def _normalize_status(value: object) -> str:
        if isinstance(value, str):
            return value.strip().lower()
        return ""

    @staticmethod
    def _latest_timestamp(decision: dict) -> datetime:
        for key in ("updatedAt", "changeRequestedAt", "createdAt"):
            parsed = parse_datetime_utc(decision.get(key))
            if parsed is not None:
                return parsed
        return datetime.min

    def _sorted(self, decisions: list[dict]) -> list[dict]:
        return sorted(decisions, key=self._latest_timestamp, reverse=True)

    def get_pending_decisions(self, project_id: str) -> list[dict]:
        decisions = list_project_decisions(project_id)
        filtered = [
            decision
            for decision in decisions
            if self._normalize_status(decision.get("status")) in self.pending_statuses
        ]
        return self._sorted(filtered)

    def get_approved_decisions(self, project_id: str) -> list[dict]:
        decisions = list_project_decisions(project_id)
        filtered = [
            decision
            for decision in decisions
            if self._normalize_status(decision.get("status")) in self.approved_statuses
        ]
        return self._sorted(filtered)

    def get_change_requested_decisions(self, project_id: str) -> list[dict]:
        decisions = list_project_decisions(project_id)
        filtered = [
            decision
            for decision in decisions
            if self._normalize_status(decision.get("status")) in self.change_requested_statuses
        ]
        return self._sorted(filtered)
