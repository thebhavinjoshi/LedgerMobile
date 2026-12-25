import { addDays, parseISO, todayISO } from './lib/dates';

export interface Formatter {
  money(n: number): string;
  /** Short axis labels, e.g. ₹8K. */
  compact(n: number): string;
}

const SYMBOL: Record<string, string> = {
  INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED ', SGD: 'S$', AUD: 'A$', CAD: 'CA$', JPY: '¥',
};

// Formatted by hand: Android's JS engine has patchy support for Intl currency formats.
export function createFormatter(code: string): Formatter {
  const sym = SYMBOL[code] ?? '₹';
  const de = code === 'EUR';
  const place = (body: string, neg: boolean) => (neg ? '-' : '') + (de ? `${body} €` : sym + body);

  const money = (n: number) => {
    const digits = code === 'JPY' || Number.isInteger(n) ? 0 : 2;
    const [int = '0', dec] = Math.abs(n).toFixed(digits).split('.');
    let grouped: string;
    if (code === 'INR') {
      const last = int.slice(-3);
      const rest = int.slice(0, -3);
      grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last : last;
    } else {
      grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, de ? '.' : ',');
    }
    const body = dec ? grouped + (de ? ',' : '.') + dec : grouped;
    return place(body, n < 0 && Number(Math.abs(n).toFixed(digits)) !== 0);
  };

  const compact = (n: number) => {
    const units: [number, string][] =
      code === 'INR' ? [[1e7, 'Cr'], [1e5, 'L'], [1e3, 'K']] : [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
    const a = Math.abs(n);
    const hit = units.find(([v]) => a >= v);
    const body = hit ? `${+(a / hit[0]).toFixed(1)}${hit[1]}` : `${+a.toFixed(1)}`;
    return place(body, n < 0);
  };

  return { money, compact };
}

const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ML = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const formatDate = (iso: string) => {
  if (!iso) return '';
  const d = parseISO(iso);
  return `${d.getDate()} ${M[d.getMonth()]} ${d.getFullYear()}`;
};
export const shortDay = (iso: string) => {
  if (!iso) return '';
  const d = parseISO(iso);
  return `${d.getDate()} ${M[d.getMonth()]}`;
};
export const dayHeading = (iso: string) => {
  if (iso === todayISO()) return 'Today';
  if (iso === addDays(todayISO(), -1)) return 'Yesterday';
  const d = parseISO(iso);
  return `${D[d.getDay()]}, ${d.getDate()} ${M[d.getMonth()]}`;
};
export const monthLabel = (key: string, style: 'short' | 'long' = 'short') => {
  const d = parseISO(`${key}-01`);
  return style === 'short' ? M[d.getMonth()]! : `${ML[d.getMonth()]} ${d.getFullYear()}`;
};
export const percent = (n: number) => `${n.toFixed(1)}%`;
export const initials = (name: string) => {
  const p = name.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? '?') + (p.length > 1 ? (p[p.length - 1]?.[0] ?? '') : '')).toUpperCase();
};
