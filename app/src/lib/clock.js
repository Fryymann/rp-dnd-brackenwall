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

// Is a place with { open: "08:00", close: "18:00" } open at this minute of the campaign clock?
// "00:00" to "24:00" is always open; a close before the open runs past midnight.
export function isOpen(hours, minute) {
  if (!hours) return null;
  const at = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const now = ((Math.floor(minute) % MINUTES_A_DAY) + MINUTES_A_DAY) % MINUTES_A_DAY;
  const o = at(hours.open), c = at(hours.close);
  if (o === c || (o === 0 && c === MINUTES_A_DAY)) return true;
  return o < c ? now >= o && now < c : now >= o || now < c;
}

// "08:00" -> "8 am", "18:30" -> "6:30 pm", "24:00" -> "midnight".
export function hourLabel(s) {
  const [h, m] = s.split(':').map(Number);
  if (h === 24 || (h === 0 && m === 0)) return 'midnight';
  return `${h % 12 === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}
export const hoursLabel = (hours) => !hours ? '' : (hours.open === '00:00' && hours.close === '24:00') ? 'always open' : `${hourLabel(hours.open)} to ${hourLabel(hours.close)}`;
