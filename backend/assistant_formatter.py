from datetime import datetime

from services.budget_assistant_service import BudgetAssistantSummary
from services.project_summary_service import ProjectSummary


def _fmt_money(value: float) -> str:
	return f"{value:,.0f}"


def _expense_word(count: int) -> str:
	return "הוצאה" if count == 1 else "הוצאות"


def _append_group_list(
	lines: list[str],
	title: str,
	rows: list[tuple[str, int, float]],
) -> None:
	lines.append(title)
	lines.append("")
	if not rows:
		lines.append("• לא צוין - 0 | הוצאות - ₪0")
		return

	for label, count, amount in rows:
		lines.append(
			f"• {label} - {count} | {_expense_word(count)} - ₪{_fmt_money(amount)}"
		)


def _first_non_empty(*values: object) -> str | None:
	for value in values:
		if isinstance(value, str):
			text = value.strip()
			if text:
				return text
	return None


def _format_datetime(value: str | None) -> str | None:
	if not value:
		return None

	text = value.strip()
	if not text:
		return None

	normalized = text.replace("Z", "+00:00")
	try:
		parsed = datetime.fromisoformat(normalized)
		return parsed.strftime("%d/%m/%Y %H:%M")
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
			parsed = datetime.strptime(text, fmt)
			if "%H" in fmt:
				return parsed.strftime("%d/%m/%Y %H:%M")
			return parsed.strftime("%d/%m/%Y")
		except ValueError:
			continue

	return text


def _translate_attention(item: str) -> str:
	mapping = {
		"over budget": "התקציב חורג מהתכנון",
		"pending decisions": "יש החלטות שממתינות לאישור",
		"upcoming meeting": "יש פגישה קרובה",
		"pending client meeting responses": "יש פגישות שממתינות לתגובת לקוח",
		"recent files": "עלו קבצים חדשים לאחרונה",
		"pending visualizations": "יש הדמיות שממתינות לטיפול",
	}

	key = item.strip().lower()
	return mapping.get(key, item.strip())


def _format_meeting_date(meeting: dict) -> str:
	date_text = _first_non_empty(meeting.get("date"), meeting.get("meetingDate"))
	if date_text:
		formatted = _format_datetime(date_text)
		if formatted:
			return formatted.split(" ")[0]
		return date_text

	start_at = _first_non_empty(meeting.get("startAt"), meeting.get("scheduledAt"))
	formatted_start = _format_datetime(start_at)
	if formatted_start:
		return formatted_start.split(" ")[0]

	return "לא צוין"


def _format_meeting_time(meeting: dict) -> str:
	time_text = _first_non_empty(meeting.get("time"), meeting.get("startTime"))
	if time_text:
		return time_text

	start_at = _first_non_empty(meeting.get("startAt"), meeting.get("scheduledAt"))
	formatted_start = _format_datetime(start_at)
	if formatted_start and " " in formatted_start:
		return formatted_start.split(" ")[-1]

	return "לא צוין"


def _meeting_title(meeting: dict, index: int | None = None) -> str:
	title = _first_non_empty(
		meeting.get("title"),
		meeting.get("type"),
		meeting.get("name"),
		meeting.get("subject"),
	)
	if title:
		return title

	if index is not None:
		return f"פגישה {index}"

	return "פגישה"


def format_next_meeting(meeting: dict | None) -> str:
	if not meeting:
		return "לא נמצאה פגישה קרובה בפרויקט."

	meeting_type = _meeting_title(meeting)
	date_text = _format_meeting_date(meeting)
	time_text = _format_meeting_time(meeting)
	duration = str(meeting.get("durationMinutes", "לא צוין")).strip() or "לא צוין"
	location = _first_non_empty(meeting.get("location"), meeting.get("place"), meeting.get("room")) or "לא צוין"
	status = _first_non_empty(meeting.get("status")) or "לא צוין"
	client_response = _first_non_empty(meeting.get("clientResponse")) or "לא צוין"

	lines = [
		"📅 הפגישה הבאה בפרויקט",
		"",
		meeting_type,
		"",
		f"תאריך: {date_text}",
		f"שעה: {time_text}",
		f"משך: {duration} דקות" if duration != "לא צוין" else "משך: לא צוין",
		f"מיקום: {location}",
		f"סטטוס: {status}",
		f"אישור לקוח: {client_response}",
	]

	return "\n".join(lines).strip()


def format_upcoming_meetings(meetings: list[dict]) -> str:
	if not meetings:
		return "לא נמצאו פגישות קרובות בפרויקט."

	lines = ["📅 פגישות קרובות בפרויקט"]
	for index, meeting in enumerate(meetings, start=1):
		lines.append("")
		lines.append(f"{index}. {_meeting_title(meeting, index=index)}")
		lines.append(f"תאריך: {_format_meeting_date(meeting)}")
		lines.append(f"שעה: {_format_meeting_time(meeting)}")
		location = _first_non_empty(meeting.get("location"), meeting.get("place"), meeting.get("room")) or "לא צוין"
		status = _first_non_empty(meeting.get("status")) or "לא צוין"
		lines.append(f"מיקום: {location}")
		lines.append(f"סטטוס: {status}")

	return "\n".join(lines).strip()


def format_pending_client_approval_meetings(meetings: list[dict]) -> str:
	if not meetings:
		return "אין כרגע פגישות שממתינות לאישור לקוח."

	lines = ["📅 פגישות שממתינות לאישור לקוח"]
	for index, meeting in enumerate(meetings, start=1):
		lines.append("")
		lines.append(f"{index}. {_meeting_title(meeting, index=index)}")
		lines.append(f"תאריך: {_format_meeting_date(meeting)}")
		lines.append(f"שעה: {_format_meeting_time(meeting)}")
		location = _first_non_empty(meeting.get("location"), meeting.get("place"), meeting.get("room")) or "לא צוין"
		status = _first_non_empty(meeting.get("status")) or "לא צוין"
		lines.append(f"מיקום: {location}")
		lines.append(f"סטטוס: {status}")

	return "\n".join(lines).strip()


def format_meetings_list_hebrew(meetings: list[dict]) -> str:
	if not meetings:
		return "לא נמצאו פגישות בפרויקט זה."

	lines = ["הנה הפגישות בפרויקט:"]
	for index, meeting in enumerate(meetings[:10], start=1):
		lines.append(f"{index}. {_meeting_title(meeting, index=index)}")
		lines.append(f"   תאריך: {_format_meeting_date(meeting)}")
		lines.append(f"   שעה: {_format_meeting_time(meeting)}")
		type_value = _first_non_empty(meeting.get("type"), meeting.get("meetingType")) or "לא צוין"
		location_value = _first_non_empty(meeting.get("location"), meeting.get("place"), meeting.get("room")) or "לא צוין"
		status_value = _first_non_empty(meeting.get("status")) or "לא צוין"
		lines.append(f"   סוג: {type_value}")
		lines.append(f"   מיקום: {location_value}")
		lines.append(f"   סטטוס: {status_value}")
		lines.append("")

	return "\n".join(lines).rstrip()


def _format_decision_items(title: str, decisions: list[dict], *, include_change_comment: bool = False) -> str:
	if not decisions:
		if include_change_comment:
			return "אין כרגע בקשות שינוי בהחלטות."
		if "מאוש" in title:
			return "אין כרגע החלטות שאושרו."
		return "אין כרגע החלטות שממתינות לאישור."

	lines = [title]
	for index, decision in enumerate(decisions, start=1):
		name = _first_non_empty(decision.get("title")) or f"החלטה {index}"
		description = _first_non_empty(decision.get("description")) or "לא צוין"
		status = _first_non_empty(decision.get("status")) or "לא צוין"
		attachment_name = _first_non_empty(decision.get("attachmentName"))
		attachment_url = _first_non_empty(decision.get("attachmentUrl"), decision.get("image"))

		lines.append("")
		lines.append(f"{index}. {name}")
		lines.append(f"תיאור: {description}")
		lines.append(f"סטטוס: {status}")

		if include_change_comment:
			change_comment = _first_non_empty(decision.get("changeRequestComment"))
			if change_comment:
				lines.append(f"הערת שינוי: {change_comment}")

		if attachment_name and attachment_url:
			lines.append(f"קישור לפתיחה: {attachment_url}")

	return "\n".join(lines).strip()


def format_pending_decisions(decisions: list[dict]) -> str:
	return _format_decision_items("✅ החלטות שממתינות לאישור", decisions)


def format_approved_decisions(decisions: list[dict]) -> str:
	return _format_decision_items("✅ החלטות שאושרו", decisions)


def format_change_requested_decisions(decisions: list[dict]) -> str:
	return _format_decision_items(
		"✅ החלטות עם בקשות שינוי",
		decisions,
		include_change_comment=True,
	)


def format_file_search_results(files: list[dict]) -> str:
	if not files:
		return "לא נמצאו קבצים מתאימים."

	if len(files) == 1:
		lines = ["📁 נמצא קובץ אחד"]
	else:
		lines = [f"📁 נמצאו {len(files)} קבצים"]

	for item in files:
		name = _first_non_empty(item.get("name"), item.get("originalFileName")) or "לא צוין"
		kind = _first_non_empty(item.get("kind")) or "לא צוין"
		uploaded_by = _first_non_empty(item.get("uploadedByName"), item.get("uploadedBy")) or "לא צוין"
		date_value = _first_non_empty(item.get("createdAt"), item.get("uploadDate")) or ""
		formatted_date = _format_datetime(date_value) or (date_value if date_value else "לא צוין")
		file_url = _first_non_empty(item.get("fileUrl"))

		lines.append("")
		lines.append(f"📄 {name}")
		lines.append("")
		lines.append(f"סוג: {kind}")
		lines.append(f"הועלה ע\"י: {uploaded_by}")
		lines.append(f"בתאריך: {formatted_date}")
		if file_url:
			lines.append("")
			lines.append(f"קישור לפתיחה: {file_url}")

	return "\n".join(lines).strip()


def format_project_summary(summary: ProjectSummary) -> str:
	lines: list[str] = []

	lines.append("📊 מצב הפרויקט")
	lines.append(f"פרויקט: {summary.project.name}")
	lines.append(f"סטטוס: {summary.project.status}")
	if summary.project.location:
		lines.append(f"מיקום: {summary.project.location}")

	phase = summary.project.current_phase
	if phase is not None and phase.label:
		lines.append(f"שלב נוכחי: {phase.label} ({phase.progress}%)")

	updated_at = _format_datetime(summary.project.updated_at)
	if updated_at:
		lines.append(f"עודכן לאחרונה: {updated_at}")

	lines.append("")

	lines.append("💰 תקציב")
	lines.append(f"תקציב מתוכנן: {_fmt_money(summary.budget.planned)} ₪")
	lines.append(f"התחייבויות: {_fmt_money(summary.budget.committed)} ₪")
	lines.append(f"שולם: {_fmt_money(summary.budget.paid)} ₪")
	lines.append(f"נותר: {_fmt_money(summary.budget.remaining)} ₪")
	lines.append(
		f"ניצול תקציב: {summary.budget.utilization_pct:.1f}%"
		+ (" - חריגה" if summary.budget.is_over_budget else "")
	)

	lines.append("")

	if (
		summary.meetings.total > 0
		or summary.meetings.next_meeting_at
		or summary.meetings.pending_client_response_count > 0
	):
		lines.append("📅 פגישות")
		lines.append(f"פגישות קרובות: {summary.meetings.upcoming_count}")
		lines.append(f"ממתינות לתגובת לקוח: {summary.meetings.pending_client_response_count}")
		lines.append(f"הושלמו ללא סיכום: {summary.meetings.completed_without_outcome_count}")

		next_meeting = _format_datetime(summary.meetings.next_meeting_at)
		if next_meeting:
			lines.append(f"הפגישה הקרובה: {next_meeting}")

		lines.append("")

	if summary.decisions.total > 0:
		lines.append("✅ החלטות")
		lines.append(f"ממתינות: {summary.decisions.pending_count}")
		lines.append(f"אושרו: {summary.decisions.approved_count}")
		lines.append(f"בקשת שינוי: {summary.decisions.change_requested_count}")

		if summary.decisions.latest_open_items:
			latest_titles: list[str] = []
			for item in summary.decisions.latest_open_items[:3]:
				title = _first_non_empty(item.get("title"), item.get("description"))
				if title:
					latest_titles.append(title)

			if latest_titles:
				lines.append("פתוחות אחרונות:")
				for title in latest_titles:
					lines.append(f"• {title}")

		lines.append("")

	if summary.attention:
		lines.append("⚠️ דורש תשומת לב")
		translated = [_translate_attention(item) for item in summary.attention]
		for item in translated[:5]:
			lines.append(f"• {item}")

	return "\n".join(lines).strip()


def format_budget_summary(summary: BudgetAssistantSummary) -> str:
	lines: list[str] = []

	lines.append("📊 :סיכום תקציב")
	lines.append("")
	lines.append("💰 מצב תקציב")
	lines.append("")
	lines.append(f"• תקציב מתוכנן: ₪{_fmt_money(summary.planned)}")
	lines.append(f"• התחייבויות: ₪{_fmt_money(summary.committed)}")
	lines.append(f"• שולם: ₪{_fmt_money(summary.paid)}")
	lines.append(f"• יתרה: ₪{_fmt_money(summary.remaining)}")
	lines.append(f"• הוצאות: {summary.expense_count}")
	lines.append(
		f"• ניצול תקציב: {summary.utilization_pct:.1f}%"
		+ (" - חריגה" if summary.is_over_budget else "")
	)

	
	lines.append("--------------------------------")

	status_rows = [
		(item.label, item.count, item.amount)
		for item in summary.by_status
	]
	_append_group_list(lines, "📦 לפי סטטוס", status_rows)

	
	lines.append("--------------------------------")

	category_rows = [
		(item.label, item.count, item.amount)
		for item in summary.by_category
	]
	_append_group_list(lines, "📂 לפי קטגוריה", category_rows)

	
	lines.append("--------------------------------")

	supplier_rows = [
		(item.label, item.count, item.amount)
		for item in summary.by_supplier
	]
	_append_group_list(lines, "🏢 לפי ספק", supplier_rows)

	
	lines.append("--------------------------------")

	lines.append("📄 חשבוניות")
	lines.append("")
	lines.append(f"• עם חשבונית: {summary.invoices.with_invoice}")
	lines.append(f"• ללא חשבונית: {summary.invoices.without_invoice}")

	return "\n".join(lines).strip()