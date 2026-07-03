import logging
import os

from assistant_formatter import (
    format_approved_decisions,
    format_budget_summary,
    format_change_requested_decisions,
    format_file_search_results,
    format_meetings_list_hebrew,
    format_next_meeting,
    format_pending_decisions,
    format_pending_client_approval_meetings,
    format_project_summary,
    format_upcoming_meetings,
)
from gemini_provider import GeminiProvider
from groq_provider import GroqProvider
from services.budget_assistant_service import BudgetAssistantService
from services.decisions_assistant_service import DecisionsAssistantService
from services.file_search_service import FILE_KINDS, FileSearchService
from services.meetings_assistant_service import MeetingsAssistantService
from services.project_summary_service import ProjectSummaryService

logger = logging.getLogger(__name__)

PROJECT_CONTEXT_MISSING_MEETINGS_REPLY_HE = "חסר הקשר פרויקט, לכן אי אפשר להציג פגישות כרגע."

PROJECT_CONTEXT_MISSING_VIS_REPLY_HE = (
    "חסר הקשר פרויקט, לכן אי אפשר ליצור בקשת שינוי הדמיה כרגע."
)

VISUALIZATION_CHANGE_MVP_READONLY_REPLY_HE = (
    "בשלב ה-MVP אי אפשר ליצור או לערוך שינויי הדמיה דרך הצ׳אט. ניתן לנהל החלטות ובקשות שינוי דרך אזור ההחלטות."
)

PROJECT_CONTEXT_MISSING_SUMMARY_REPLY_HE = (
    "כדי להציג תקציר פרויקט, יש לפתוח או לבחור פרויקט תחילה."
)

PROJECT_CONTEXT_MISSING_FILE_SEARCH_REPLY_HE = (
    "כדי לחפש קבצים, יש לפתוח או לבחור פרויקט תחילה."
)

PROJECT_CONTEXT_MISSING_DECISIONS_REPLY_HE = (
    "כדי להציג החלטות, יש לפתוח או לבחור פרויקט תחילה."
)

PROJECT_CONTEXT_MISSING_BUDGET_REPLY_HE = (
    "כדי להציג סיכום תקציב, יש לפתוח או לבחור פרויקט תחילה."
)

FILE_SEARCH_MODE_PROMPT_HE = "איך תרצי לחפש?"
FILE_SEARCH_NAME_PROMPT_HE = "כתבי את שם הקובץ או חלק ממנו."

MEETINGS_SEARCH_MODE_PROMPT_HE = "איך תרצי לחפש פגישות?"
DECISIONS_SEARCH_MODE_PROMPT_HE = "מה תרצי לבדוק לגבי החלטות?"

SAFE_FALLBACK_REPLY = (
    "I couldn't generate a response right now. Please try again."
)

MEETINGS_KEYWORDS = (
    "meeting",
    "meetings",
    "next meeting",
    "פגישה",
    "פגישות",
    "הפגישה הבאה",
    "חפש פגישות",
)

MEETINGS_SEARCH_KEYWORDS = (
    "חפש פגישות",
    "חיפוש פגישות",
    "search meetings",
)

MEETINGS_NEXT_KEYWORDS = (
    "הפגישה הבאה",
    "next meeting",
)

MEETINGS_UPCOMING_KEYWORDS = (
    "פגישות קרובות",
    "upcoming meetings",
)

MEETINGS_PENDING_APPROVAL_KEYWORDS = (
    "ממתינות לאישור לקוח",
    "pending client approvals",
    "pending client approval",
)

DECISIONS_SEARCH_KEYWORDS = (
    "חפש החלטות",
    "חיפוש החלטות",
    "✅ החלטות",
)

DECISIONS_PENDING_KEYWORDS = (
    "ממתינות לאישור",
    "pending decisions",
)

DECISIONS_APPROVED_KEYWORDS = (
    "אושרו",
    "approved decisions",
)

DECISIONS_CHANGE_REQUESTS_KEYWORDS = (
    "בקשות שינוי",
    "change requests",
)

VISUALIZATION_CHANGE_KEYWORDS = (
    "שינוי הדמיה",
    "לשנות הדמיה",
    "תוסיף דלת",
    "להוסיף דלת",
    "תוסיף קיר",
    "להוסיף קיר",
    "לשנות צבע",
    "change visualization",
    "add door",
    "add wall",
    "change wall color",
)

PROJECT_SUMMARY_KEYWORDS = (
    "summarize project",
    "project summary",
    "project status",
    "project overview",
    "סכם את הפרויקט",
    "מצב הפרויקט",
    "תקציר פרויקט",
)

BUDGET_SUMMARY_KEYWORDS = (
    "📊 סכם תקציב",
    "סכם תקציב",
    "סיכום תקציב",
    "budget summary",
    "summarize budget",
)

FILE_SEARCH_KEYWORDS = (
    "חפש קובץ",
    "חיפוש קובץ",
    "חפש קבצים",
    "search file",
    "search files",
)

FILE_SEARCH_NAME_PREFIX = "__file_search_name__:"
FILE_SEARCH_KIND_PREFIX = "__file_search_kind__:"
MEETINGS_ACTION_PREFIX = "__meetings_action__:"
DECISIONS_ACTION_PREFIX = "__decisions_action__:"

FILE_SEARCH_BY_NAME_KEYWORDS = (
    "לפי שם קובץ",
    "לפי שם",
)

FILE_SEARCH_BY_KIND_KEYWORDS = (
    "לפי סוג קובץ",
    "לפי סוג",
)


def _is_meetings_question(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in MEETINGS_KEYWORDS)


def _is_meetings_search_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in MEETINGS_SEARCH_KEYWORDS)


def _is_next_meeting_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in MEETINGS_NEXT_KEYWORDS)


def _is_upcoming_meetings_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in MEETINGS_UPCOMING_KEYWORDS)


def _is_pending_approval_meetings_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in MEETINGS_PENDING_APPROVAL_KEYWORDS)


def _is_visualization_change_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in VISUALIZATION_CHANGE_KEYWORDS)


def _is_decisions_search_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in DECISIONS_SEARCH_KEYWORDS)


def _is_pending_decisions_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in DECISIONS_PENDING_KEYWORDS)


def _is_approved_decisions_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in DECISIONS_APPROVED_KEYWORDS)


def _is_change_requests_decisions_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in DECISIONS_CHANGE_REQUESTS_KEYWORDS)


def _is_project_summary_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in PROJECT_SUMMARY_KEYWORDS)


def _is_budget_summary_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in BUDGET_SUMMARY_KEYWORDS)


def _is_file_search_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in FILE_SEARCH_KEYWORDS)


def _is_file_search_by_name_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in FILE_SEARCH_BY_NAME_KEYWORDS)


def _is_file_search_by_kind_request(message: str) -> bool:
    text = (message or "").strip().lower()
    if not text:
        return False

    return any(keyword in text for keyword in FILE_SEARCH_BY_KIND_KEYWORDS)


def _extract_file_kind(message: str) -> str | None:
    text = (message or "").strip().lower()
    if not text:
        return None

    for kind in FILE_KINDS:
        if kind.lower() in text:
            return kind
    return None


def _extract_prefixed_value(message: str, prefix: str) -> str | None:
    if not isinstance(message, str):
        return None

    text = message.strip()
    if not text.lower().startswith(prefix.lower()):
        return None

    value = text[len(prefix):].strip()
    return value or None


def generate_assistant_reply(message: str, context: dict | None = None) -> str:
    project_id = None
    context_role = None
    if context and isinstance(context, dict):
        raw_project_id = context.get("projectId")
        if isinstance(raw_project_id, str) and raw_project_id.strip():
            project_id = raw_project_id.strip()

        raw_role = context.get("role")
        if isinstance(raw_role, str) and raw_role.strip():
            context_role = raw_role.strip()

    logger.debug("assistant context has projectId=%s", bool(project_id))

    meetings_service = MeetingsAssistantService()
    decisions_service = DecisionsAssistantService()

    if _is_decisions_search_request(message):
        logger.debug("deterministic decisions-search mode routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_DECISIONS_REPLY_HE
        return DECISIONS_SEARCH_MODE_PROMPT_HE

    decisions_action = _extract_prefixed_value(message, DECISIONS_ACTION_PREFIX)
    if project_id and decisions_action is not None:
        logger.debug("deterministic decisions action routing selected: %s", decisions_action)
        if _is_pending_decisions_request(decisions_action):
            pending = decisions_service.get_pending_decisions(project_id)
            return format_pending_decisions(pending)
        if _is_approved_decisions_request(decisions_action):
            approved = decisions_service.get_approved_decisions(project_id)
            return format_approved_decisions(approved)
        if _is_change_requests_decisions_request(decisions_action):
            changed = decisions_service.get_change_requested_decisions(project_id)
            return format_change_requested_decisions(changed)

    if _is_pending_decisions_request(message):
        logger.debug("deterministic pending-decisions routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_DECISIONS_REPLY_HE
        pending = decisions_service.get_pending_decisions(project_id)
        return format_pending_decisions(pending)

    if _is_approved_decisions_request(message):
        logger.debug("deterministic approved-decisions routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_DECISIONS_REPLY_HE
        approved = decisions_service.get_approved_decisions(project_id)
        return format_approved_decisions(approved)

    if _is_change_requests_decisions_request(message):
        logger.debug("deterministic change-requests-decisions routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_DECISIONS_REPLY_HE
        changed = decisions_service.get_change_requested_decisions(project_id)
        return format_change_requested_decisions(changed)

    if _is_meetings_search_request(message):
        logger.debug("deterministic meetings-search mode routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_MEETINGS_REPLY_HE
        return MEETINGS_SEARCH_MODE_PROMPT_HE

    action_value = _extract_prefixed_value(message, MEETINGS_ACTION_PREFIX)
    if project_id and action_value is not None:
        logger.debug("deterministic meetings action routing selected: %s", action_value)
        if _is_next_meeting_request(action_value):
            next_meeting = meetings_service.get_next_meeting(project_id)
            return format_next_meeting(next_meeting)
        if _is_upcoming_meetings_request(action_value):
            upcoming_meetings = meetings_service.get_upcoming_meetings(project_id)
            return format_upcoming_meetings(upcoming_meetings)
        if _is_pending_approval_meetings_request(action_value):
            pending_approval_meetings = meetings_service.get_pending_client_approval_meetings(project_id)
            return format_pending_client_approval_meetings(pending_approval_meetings)

    if _is_next_meeting_request(message):
        logger.debug("deterministic next-meeting routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_MEETINGS_REPLY_HE

        next_meeting = meetings_service.get_next_meeting(project_id)
        return format_next_meeting(next_meeting)

    if _is_upcoming_meetings_request(message):
        logger.debug("deterministic upcoming-meetings routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_MEETINGS_REPLY_HE

        upcoming_meetings = meetings_service.get_upcoming_meetings(project_id)
        return format_upcoming_meetings(upcoming_meetings)

    if _is_pending_approval_meetings_request(message):
        logger.debug("deterministic pending-approval-meetings routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_MEETINGS_REPLY_HE

        pending_approval_meetings = meetings_service.get_pending_client_approval_meetings(project_id)
        return format_pending_client_approval_meetings(pending_approval_meetings)

    if _is_meetings_question(message):
        logger.debug("deterministic meetings fallback routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_MEETINGS_REPLY_HE

        meetings = meetings_service.get_upcoming_meetings(project_id)
        return format_meetings_list_hebrew(meetings)

    if _is_visualization_change_request(message):
        logger.debug("deterministic visualization-change routing selected")
        return VISUALIZATION_CHANGE_MVP_READONLY_REPLY_HE

    if _is_project_summary_request(message):
        logger.debug("deterministic project-summary routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_SUMMARY_REPLY_HE

        summary_service = ProjectSummaryService()
        summary = summary_service.build_project_summary(project_id=project_id, context=context)
        return format_project_summary(summary)

    if _is_budget_summary_request(message):
        logger.debug("deterministic budget-summary routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_BUDGET_REPLY_HE

        budget_service = BudgetAssistantService()
        summary = budget_service.build_budget_summary(project_id)
        return format_budget_summary(summary)

    if _is_file_search_request(message):
        logger.debug("deterministic file-search mode routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_FILE_SEARCH_REPLY_HE
        return FILE_SEARCH_MODE_PROMPT_HE

    if _is_file_search_by_name_request(message):
        logger.debug("deterministic file-search by-name prompt routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_FILE_SEARCH_REPLY_HE
        return FILE_SEARCH_NAME_PROMPT_HE

    if _is_file_search_by_kind_request(message):
        logger.debug("deterministic file-search by-kind prompt routing selected")
        if not project_id:
            return PROJECT_CONTEXT_MISSING_FILE_SEARCH_REPLY_HE
        return "בחרי סוג קובץ:"

    prefixed_kind = _extract_prefixed_value(message, FILE_SEARCH_KIND_PREFIX)
    if project_id and prefixed_kind is not None:
        logger.debug("deterministic file-search by-kind execution selected")
        extracted_kind = _extract_file_kind(prefixed_kind)
        if extracted_kind is None:
            return "לא נמצאו קבצים מתאימים."

        search_service = FileSearchService()
        results = search_service.search_project_files(
            project_id=project_id,
            role=context_role,
            kind_query=extracted_kind,
            limit=5,
        )
        return format_file_search_results(results)

    prefixed_name = _extract_prefixed_value(message, FILE_SEARCH_NAME_PREFIX)
    if project_id and prefixed_name is not None:
        logger.debug("deterministic file-search by-name execution selected")
        search_service = FileSearchService()
        results = search_service.search_project_files(
            project_id=project_id,
            role=context_role,
            name_query=prefixed_name,
            limit=5,
        )
        return format_file_search_results(results)

    llm_provider = (os.getenv("LLM_PROVIDER") or "gemini").strip().lower()
    provider = (
        GroqProvider.from_environment()
        if llm_provider == "groq"
        else GeminiProvider.from_environment()
    )
    try:
        return provider.generate_reply(message)
    except Exception:
        return SAFE_FALLBACK_REPLY
