from datetime import datetime, timezone

KNOWN_DATETIME_FORMATS = (
    "%d.%m.%Y %H:%M",
    "%d.%m.%Y",
    "%Y-%m-%d %H:%M",
    "%Y-%m-%d",
)


def ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None or dt.tzinfo.utcoffset(dt) is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def parse_datetime_utc(value: object) -> datetime | None:
    if isinstance(value, datetime):
        return ensure_utc(value)
    if not isinstance(value, str):
        return None

    text = value.strip()
    if not text:
        return None

    normalized = text.replace("Z", "+00:00")
    try:
        return ensure_utc(datetime.fromisoformat(normalized))
    except ValueError:
        pass

    for fmt in KNOWN_DATETIME_FORMATS:
        try:
            parsed = datetime.strptime(text, fmt)
            return ensure_utc(parsed)
        except ValueError:
            continue

    return None


def parse_meeting_datetime_utc(
    meeting: dict,
    *,
    direct_keys: tuple[str, ...] = (
        "startAt",
        "scheduledAt",
        "meetingDate",
        "updatedAt",
        "createdAt",
    ),
    date_key: str = "date",
    time_key: str = "time",
) -> datetime | None:
    for key in direct_keys:
        parsed = parse_datetime_utc(meeting.get(key))
        if parsed is not None:
            return parsed

    date_value = meeting.get(date_key)
    time_value = meeting.get(time_key)

    if isinstance(date_value, str):
        date_text = date_value.strip()
        if date_text:
            date_has_explicit_time = ":" in date_text or "T" in date_text
            if date_has_explicit_time:
                parsed_date = parse_datetime_utc(date_text)
                if parsed_date is not None:
                    return parsed_date

            if isinstance(time_value, str):
                time_text = time_value.strip()
                if time_text:
                    parsed_combined = parse_datetime_utc(f"{date_text} {time_text}")
                    if parsed_combined is not None:
                        return parsed_combined

            return parse_datetime_utc(date_text)

    return None
