/**
 * Местное время клиента по IANA-зоне из браузера.
 * Возвращает строку вида «14:30, 22.10.2026 (UTC+5, Asia/Yekaterinburg)» или undefined.
 */
export function describeClientTime(timeZone, now = new Date()) {
  if (typeof timeZone !== 'string' || !/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(timeZone)) {
    return undefined;
  }

  try {
    const local = new Intl.DateTimeFormat('ru-RU', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(now);
    const offsetPart = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    })
      .formatToParts(now)
      .find((part) => part.type === 'timeZoneName')?.value;
    const offset = (offsetPart ?? '').replace('GMT', 'UTC') || 'UTC';
    const [date, time] = local.split(', ');
    return `${time}, ${date} (${offset}, ${timeZone})`;
  } catch {
    return undefined;
  }
}
