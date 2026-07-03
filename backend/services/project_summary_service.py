from dataclasses import dataclass, field
from datetime import datetime, timezone

from datetime_utils import parse_datetime_utc, parse_meeting_datetime_utc

from repositories.activities_repository import list_project_activities
from repositories.budget_repository import list_project_expenses
from repositories.decisions_repository import list_project_decisions
from repositories.files_repository import list_project_files
from repositories.meetings_repository import list_project_meetings
from repositories.notifications_repository import list_project_notifications
from repositories.project_repository import get_project_by_id
from repositories.visualizations_repository import list_project_visualizations


@dataclass(slots=True)
class CurrentPhase:
    key: str
    label: str
    progress: int


@dataclass(slots=True)
class ProjectInfo:
    id: str
    studio_id: str
    name: str
    status: str
    location: str | None = None
    updated_at: str | None = None
    next_phase_note: str | None = None
    current_phase: CurrentPhase | None = None


@dataclass(slots=True)
class BudgetSummary:
    planned: float = 0.0
    committed: float = 0.0
    paid: float = 0.0
    remaining: float = 0.0
    utilization_pct: float = 0.0
    is_over_budget: bool = False


@dataclass(slots=True)
class MeetingSummary:
    total: int = 0
    upcoming_count: int = 0
    pending_client_response_count: int = 0
    completed_without_outcome_count: int = 0
    next_meeting_at: str | None = None


@dataclass(slots=True)
class DecisionSummary:
    total: int = 0
    pending_count: int = 0
    approved_count: int = 0
    change_requested_count: int = 0
    latest_open_items: list[dict] = field(default_factory=list)


@dataclass(slots=True)
class FileSummary:
    total: int = 0
    new_count: int = 0
    viewed_count: int = 0
    approved_count: int = 0
    latest_files: list[dict] = field(default_factory=list)


@dataclass(slots=True)
class VisualizationSummary:
    total: int = 0
    dwg_count: int = 0
    image_count: int = 0
    pdf_count: int = 0
    latest_visualization: dict | None = None
    pending_count: int = 0


@dataclass(slots=True)
class ActivitySummary:
    recent_count: int = 0
    latest_at: str | None = None
    latest_items: list[dict] = field(default_factory=list)


@dataclass(slots=True)
class ProjectSummary:
    project: ProjectInfo
    budget: BudgetSummary
    meetings: MeetingSummary
    decisions: DecisionSummary
    files: FileSummary
    visualizations: VisualizationSummary
    activity: ActivitySummary
    attention: list[str] = field(default_factory=list)


class ProjectSummaryService:
    @staticmethod
    def _to_float(value: object) -> float:
        if isinstance(value, (int, float)):
            return float(value)
        if isinstance(value, str):
            text = value.strip()
            if not text:
                return 0.0
            try:
                return float(text)
            except ValueError:
                return 0.0
        return 0.0

    @staticmethod
    def _normalize_status(value: object) -> str:
        if isinstance(value, str):
            return value.strip().lower()
        return ""

    @staticmethod
    def _parse_datetime(value: object) -> datetime | None:
        return parse_datetime_utc(value)

    def _meeting_datetime(self, meeting: dict) -> datetime | None:
        return parse_meeting_datetime_utc(
            meeting,
            direct_keys=("startAt", "scheduledAt", "meetingDate"),
        )

    def _latest_timestamp(self, item: dict, keys: tuple[str, ...]) -> datetime | None:
        for key in keys:
            parsed = self._parse_datetime(item.get(key))
            if parsed is not None:
                return parsed
        return None

    def build_project_summary(
        self,
        project_id: str,
        context: dict | None = None,
    ) -> ProjectSummary:
        del context

        if not isinstance(project_id, str) or not project_id.strip():
            raise ValueError("project_id is required")

        normalized_project_id = project_id.strip()

        project_data = get_project_by_id(normalized_project_id)
        if project_data is None:
            raise ValueError("project not found")

        expenses = list_project_expenses(normalized_project_id)
        meetings = list_project_meetings(normalized_project_id)
        decisions = list_project_decisions(normalized_project_id)
        files = list_project_files(normalized_project_id)
        visualizations = list_project_visualizations(normalized_project_id)
        activities = list_project_activities(normalized_project_id)
        notifications = list_project_notifications(normalized_project_id)

        phases = project_data.get("phases") if isinstance(project_data.get("phases"), list) else []
        current_phase: CurrentPhase | None = None
        if phases:
            phase_candidate: dict | None = None
            for phase in phases:
                if not isinstance(phase, dict):
                    continue
                progress_value = self._to_float(phase.get("progress"))
                if progress_value < 100:
                    phase_candidate = phase
                    break
                phase_candidate = phase

            if phase_candidate is not None:
                current_phase = CurrentPhase(
                    key=str(phase_candidate.get("key", "")).strip(),
                    label=str(phase_candidate.get("label", "")).strip(),
                    progress=int(self._to_float(phase_candidate.get("progress"))),
                )

        project_info = ProjectInfo(
            id=str(project_data.get("id", normalized_project_id)),
            studio_id=str(project_data.get("studioId", "")).strip(),
            name=str(project_data.get("name", "")).strip(),
            status=str(project_data.get("status", "")).strip(),
            location=str(project_data.get("location", "")).strip() or None,
            updated_at=str(project_data.get("updatedAt", "")).strip() or None,
            next_phase_note=str(project_data.get("nextPhaseNote", "")).strip() or None,
            current_phase=current_phase,
        )

        planned = self._to_float(project_data.get("budgetPlanned"))
        committed = sum(self._to_float(expense.get("cost")) for expense in expenses)
        paid = sum(
            self._to_float(expense.get("cost"))
            for expense in expenses
            if self._normalize_status(expense.get("status")) in {"שולם", "paid"}
        )
        remaining = planned - committed
        utilization_pct = (committed / planned * 100.0) if planned > 0 else 0.0
        budget = BudgetSummary(
            planned=planned,
            committed=committed,
            paid=paid,
            remaining=remaining,
            utilization_pct=utilization_pct,
            is_over_budget=committed > planned,
        )

        now = datetime.now(timezone.utc)
        cancelled_statuses = {"בוטלה", "cancelled", "canceled"}
        completed_statuses = {"בוצעה", "completed", "done"}

        active_future_meetings: list[tuple[datetime, dict]] = []
        pending_client_response_count = 0
        completed_without_outcome_count = 0

        for meeting in meetings:
            status = self._normalize_status(meeting.get("status"))
            meeting_dt = self._meeting_datetime(meeting)
            is_cancelled = status in cancelled_statuses
            is_completed = status in completed_statuses

            if meeting.get("clientResponse") == "ממתין לאישור":
                pending_client_response_count += 1

            if is_completed:
                summary_text = str(meeting.get("summary", "")).strip()
                if not summary_text:
                    completed_without_outcome_count += 1

            if meeting_dt is not None and meeting_dt >= now and not (is_cancelled or is_completed):
                active_future_meetings.append((meeting_dt, meeting))

        active_future_meetings.sort(key=lambda item: item[0])
        next_meeting_at = (
            active_future_meetings[0][0].isoformat() if active_future_meetings else None
        )

        meeting_summary = MeetingSummary(
            total=len(meetings),
            upcoming_count=len(active_future_meetings),
            pending_client_response_count=pending_client_response_count,
            completed_without_outcome_count=completed_without_outcome_count,
            next_meeting_at=next_meeting_at,
        )

        approved_statuses = {"אושר", "approved"}
        change_requested_statuses = {"נדרש שינוי", "change requested", "changes requested"}

        pending_count = 0
        approved_count = 0
        change_requested_count = 0
        open_decisions: list[tuple[datetime | None, dict]] = []
        for decision in decisions:
            status = self._normalize_status(decision.get("status"))
            if status in approved_statuses:
                approved_count += 1
            else:
                pending_count += 1
                open_decisions.append((
                    self._latest_timestamp(decision, ("updatedAt", "changeRequestedAt", "createdAt")),
                    decision,
                ))
            if status in change_requested_statuses:
                change_requested_count += 1

        open_decisions.sort(
            key=lambda item: item[0] if item[0] is not None else datetime.min,
            reverse=True,
        )
        latest_open_items = [item[1] for item in open_decisions[:3]]

        decision_summary = DecisionSummary(
            total=len(decisions),
            pending_count=pending_count,
            approved_count=approved_count,
            change_requested_count=change_requested_count,
            latest_open_items=latest_open_items,
        )

        file_status_new = {"חדש", "new"}
        file_status_viewed = {"נצפה", "viewed"}
        file_status_approved = {"מאושר", "approved"}

        new_files_count = 0
        viewed_files_count = 0
        approved_files_count = 0
        latest_files = sorted(
            files,
            key=lambda item: self._latest_timestamp(item, ("createdAt", "updatedAt", "uploadDate"))
            or datetime.min,
            reverse=True,
        )[:3]

        for project_file in files:
            status = self._normalize_status(project_file.get("status"))
            if status in file_status_new:
                new_files_count += 1
            elif status in file_status_viewed:
                viewed_files_count += 1
            elif status in file_status_approved:
                approved_files_count += 1

        file_summary = FileSummary(
            total=len(files),
            new_count=new_files_count,
            viewed_count=viewed_files_count,
            approved_count=approved_files_count,
            latest_files=latest_files,
        )

        visualization_pending_statuses = {"חדש", "pending", "ממתין"}
        visualization_pending_count = 0
        dwg_count = 0
        image_count = 0
        pdf_count = 0

        latest_visualization = None
        if visualizations:
            latest_visualization = sorted(
                visualizations,
                key=lambda item: self._latest_timestamp(item, ("updatedAt", "createdAt"))
                or datetime.min,
                reverse=True,
            )[0]

        for visualization in visualizations:
            vis_type = self._normalize_status(visualization.get("type"))
            vis_status = self._normalize_status(visualization.get("status"))
            if vis_type == "dwg":
                dwg_count += 1
            elif vis_type == "image":
                image_count += 1
            elif vis_type == "pdf":
                pdf_count += 1

            if vis_status in visualization_pending_statuses:
                visualization_pending_count += 1

        visualization_summary = VisualizationSummary(
            total=len(visualizations),
            dwg_count=dwg_count,
            image_count=image_count,
            pdf_count=pdf_count,
            latest_visualization=latest_visualization,
            pending_count=visualization_pending_count,
        )

        latest_activities = sorted(
            activities,
            key=lambda item: self._latest_timestamp(item, ("createdAt", "updatedAt"))
            or datetime.min,
            reverse=True,
        )[:5]
        latest_activity_at = None
        if latest_activities:
            latest_activity_at = str(latest_activities[0].get("createdAt", "")).strip() or None

        activity_summary = ActivitySummary(
            recent_count=len(latest_activities),
            latest_at=latest_activity_at,
            latest_items=latest_activities,
        )

        attention: list[str] = []
        if budget.is_over_budget:
            attention.append("over budget")
        if decision_summary.pending_count > 0:
            attention.append("pending decisions")
        if meeting_summary.upcoming_count > 0:
            attention.append("upcoming meeting")
        if meeting_summary.pending_client_response_count > 0:
            attention.append("pending client meeting responses")
        if len(latest_files) > 0:
            attention.append("recent files")
        if visualization_pending_count > 0:
            attention.append("pending visualizations")

        if notifications:
            # Repository is intentionally consumed to keep service data access explicit.
            _ = len(notifications)

        return ProjectSummary(
            project=project_info,
            budget=budget,
            meetings=meeting_summary,
            decisions=decision_summary,
            files=file_summary,
            visualizations=visualization_summary,
            activity=activity_summary,
            attention=attention,
        )
