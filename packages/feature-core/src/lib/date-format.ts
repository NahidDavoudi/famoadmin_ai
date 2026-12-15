import { formatTehranJalaliDateTime } from '@famo/ui';

function safeTrim(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

export function formatActivityJalaliDateTime(isoOrSql: unknown): string {
  const raw = safeTrim(isoOrSql);
  if (!raw) return '-';
  return formatTehranJalaliDateTime(raw, {
    persianDigits: false,
    separator: ' - ',
    fallback: '-',
  });
}
