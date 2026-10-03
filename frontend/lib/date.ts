/**
 * Date utility for safely managing local calendar dates (YYYY-MM-DD).
 * 
 * In FITNESS OS, the backend expects the exact calendar date (YYYY-MM-DD)
 * to scope queries. We must avoid naive new Date().toISOString() as it uses UTC,
 * which rolls over incorrectly depending on timezone.
 */

export function getLocalDateString(date?: Date): string {
  const d = date || new Date();
  
  // Create a string in the local timezone: YYYY-MM-DD
  // padStart ensures months/days < 10 have leading zeroes.
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  
  return `${year}-${month}-${day}`;
}

/**
 * Returns a new Date object representing the given YYYY-MM-DD string
 * parsed safely in the local timezone, not UTC.
 */
export function parseLocalDateSafe(dateString: string): Date {
  const [year, month, day] = dateString.split('-').map(Number);
  // month is 0-indexed in Date constructor
  return new Date(year, month - 1, day);
}

/**
 * Add or subtract days from a YYYY-MM-DD string.
 */
export function addDays(dateString: string, days: number): string {
  const d = parseLocalDateSafe(dateString);
  d.setDate(d.getDate() + days);
  return getLocalDateString(d);
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Pretty format a date string for display (e.g. "Thu, Sep 10").
 * Uses explicit lookup arrays for 100% deterministic SSR/CSR hydration match.
 */
export function formatDisplayDate(dateString: string): string {
  const d = parseLocalDateSafe(dateString);
  const weekday = WEEKDAYS[d.getDay()];
  const month = MONTHS[d.getMonth()];
  const day = d.getDate();
  return `${weekday}, ${month} ${day}`;
}

export function getNowLocalIso(): string {
  const d = new Date();
  const tzOffset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tzOffset).toISOString().slice(0, 19);
}
