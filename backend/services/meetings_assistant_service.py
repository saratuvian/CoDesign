from datetime import datetime, timezone

from datetime_utils import parse_meeting_datetime_utc
from repositories.meetings_repository import list_project_meetings


class MeetingsAssistantService:
    cancelled_statuses = {"בוטלה", "cancelled", "canceled"}
    completed_statuses = {"בוצעה", "completed", "done"}

    @staticmethod
    def _normalize_text(value: object) -> str:
        if isinstance(value, str):
            return value.strip().lower()
        return ""

    def _meeting_datetime(self, meeting: dict) -> datetime | None:
        return parse_meeting_datetime_utc(
            meeting,
            direct_keys=("startAt", "scheduledAt", "meetingDate"),
        )

    def _is_active_status(self, meeting: dict) -> bool:
        status = self._normalize_text(meeting.get("status"))
        if status in self.cancelled_statuses:
            return False
        if status in self.completed_statuses:
            return False
        return True

    def _sorted_future_active_meetings(self, project_id: str) -> list[dict]:
        now = datetime.now(timezone.utc)
        meetings = list_project_meetings(project_id)

        candidates: list[tuple[datetime, dict]] = []
        for meeting in meetings:
            meeting_dt = self._meeting_datetime(meeting)
            if meeting_dt is None:
                continue
            if meeting_dt < now:
                continue
            if not self._is_active_status(meeting):
                continue
            candidates.append((meeting_dt, meeting))

        candidates.sort(key=lambda item: item[0])
        return [item[1] for item in candidates]

    def get_next_meeting(self, project_id: str) -> dict | None:
        meetings = self._sorted_future_active_meetings(project_id)
        if not meetings:
            return None
        return meetings[0]

    def get_upcoming_meetings(self, project_id: str) -> list[dict]:
        return self._sorted_future_active_meetings(project_id)

    def get_pending_client_approval_meetings(self, project_id: str) -> list[dict]:
        meetings = list_project_meetings(project_id)
        pending: list[tuple[datetime, dict]] = []

        for meeting in meetings:
            client_response = self._normalize_text(meeting.get("clientResponse"))
            if client_response != "ממתין לאישור":
                continue

            meeting_dt = self._meeting_datetime(meeting)
            pending.append((meeting_dt if meeting_dt is not None else datetime.max.replace(tzinfo=timezone.utc), meeting))

        pending.sort(key=lambda item: item[0])
        return [item[1] for item in pending]
