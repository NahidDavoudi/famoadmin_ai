import { formatGregorianToJalali } from '@famo/ui';

function safeTrim(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

export function formatActivityJalaliDateTime(isoOrSql: unknown): string {
  const raw = safeTrim(isoOrSql);
  if (!raw) return '-';

  const d = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T'));
  if (!Number.isNaN(d.getTime())) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    const jalaliDate = formatGregorianToJalali(`${yyyy}-${mm}-${dd}`);
    return `${jalaliDate} - ${hh}:${min}`;
  }

  const datePart = raw.slice(0, 10);
  const timePart = raw.slice(11, 16);
  const jalali = formatGregorianToJalali(datePart);
  return timePart ? `${jalali} - ${timePart}` : jalali;
}
