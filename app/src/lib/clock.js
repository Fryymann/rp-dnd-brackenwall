// The campaign clock: minutes since day 1, 00:00. Days left to the bell are derived from it.
export const MINUTES_A_DAY = 1440;

export function clockOf(minute, bell = null) {
  const m = Math.max(0, Math.floor(minute));
  const day = Math.floor(m / MINUTES_A_DAY) + 1;
  const inDay = m % MINUTES_A_DAY;
  const h = Math.floor(inDay / 60);
  const min = inDay % 60;
  const time = `${h % 12 === 0 ? 12 : h % 12}:${String(min).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
  const out = { minute: m, day, time, label: `Day ${day} · ${time}`, bell: bell ?? null, daysToBell: null, bellLabel: '' };
  if (bell !== null && bell !== undefined) {
    const left = bell - m;
    out.daysToBell = left <= 0 ? 0 : Math.ceil(left / MINUTES_A_DAY);
    out.bellLabel = left <= 0 ? 'the bell has rung' : out.daysToBell === 1 ? '1 day to the bell' : `${out.daysToBell} days to the bell`;
  }
  return out;
}

// "Day 12", "9:40 pm" or "21:40" -> minutes since day 1, 00:00. Returns null if it cannot read them.
export function minuteOf(day, time) {
  const d = Number(day);
  const m = /^\s*(\d{1,2}):(\d{2})\s*(am|pm)?\s*$/i.exec(String(time ?? ''));
  if (!Number.isInteger(d) || d < 1 || !m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const half = m[3]?.toLowerCase();
  if (min > 59 || h > 23 || (half && (h < 1 || h > 12))) return null;
  if (half === 'pm' && h !== 12) h += 12;
  if (half === 'am' && h === 12) h = 0;
  return (d - 1) * MINUTES_A_DAY + h * 60 + min;
}
