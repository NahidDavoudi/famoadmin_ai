export type ImpersonationGroup = 'teacher' | 'student' | 'supporter' | 'internal_manager';
export type ImpersonationPanelId = 'dash' | 'manager' | 'teacher' | 'admin';

export interface ImpersonationOption {
  userId: number;
  entityId: number;
  name: string;
  phone: string | null;
}

export interface ImpersonationOptionsResult {
  options: ImpersonationOption[];
  missingAccountCount: number;
  inactiveCount: number;
}

export interface ImpersonationGroupMeta {
  id: ImpersonationGroup;
  label: string;
  defaultPanel: ImpersonationPanelId;
  panels: ReadonlyArray<{ id: ImpersonationPanelId; label: string }>;
  emptyLabel: string;
}

export const IMPERSONATION_GROUPS: ReadonlyArray<ImpersonationGroupMeta> = [
  {
    id: 'teacher',
    label: 'اساتید',
    defaultPanel: 'teacher',
    panels: [{ id: 'teacher', label: 'پنل مدرس (teacher)' }],
    emptyLabel: 'هیچ استادی با حساب کاربری فعال یافت نشد',
  },
  {
    id: 'student',
    label: 'دانش‌آموزان',
    defaultPanel: 'dash',
    panels: [{ id: 'dash', label: 'پنل دانش‌آموز (dash)' }],
    emptyLabel: 'هیچ دانش‌آموزی با حساب کاربری فعال یافت نشد',
  },
  {
    id: 'supporter',
    label: 'پشتیبان‌ها',
    defaultPanel: 'manager',
    panels: [
      { id: 'manager', label: 'پنل مدیر داخلی / پشتیبان (manager)' },
      { id: 'admin', label: 'پنل ادمین (admin)' },
    ],
    emptyLabel: 'هیچ پشتیبانی با حساب کاربری فعال یافت نشد',
  },
  {
    id: 'internal_manager',
    label: 'مدیران داخلی',
    defaultPanel: 'manager',
    panels: [{ id: 'manager', label: 'پنل مدیر داخلی (manager)' }],
    emptyLabel: 'هیچ مدیر داخلی فعالی یافت نشد',
  },
];

export function getImpersonationGroupMeta(group: ImpersonationGroup): ImpersonationGroupMeta {
  return IMPERSONATION_GROUPS.find((g) => g.id === group) ?? IMPERSONATION_GROUPS[0];
}

function isRowActive(row: Record<string, unknown>): boolean {
  if (row.is_active !== undefined && row.is_active !== null) {
    return row.is_active === true || Number(row.is_active) === 1;
  }
  if (row.status !== undefined && row.status !== null) {
    return row.status === true || Number(row.status) === 1;
  }
  return true;
}

export function buildImpersonationOptions(
  group: ImpersonationGroup,
  rows: ReadonlyArray<Record<string, unknown>>
): ImpersonationOptionsResult {
  const seenUserIds = new Set<number>();
  const options: ImpersonationOption[] = [];
  let missingAccountCount = 0;
  let inactiveCount = 0;

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    if (!isRowActive(row)) {
      inactiveCount += 1;
      continue;
    }

    const rawUserId =
      group === 'internal_manager' ? (row.user_id ?? row.id) : row.user_id;
    const userId = Number(rawUserId);

    if (!Number.isInteger(userId) || userId <= 0) {
      missingAccountCount += 1;
      continue;
    }
    if (seenUserIds.has(userId)) continue;
    seenUserIds.add(userId);

    const entityId = Number(row.id) || userId;
    const name =
      String(row.full_name ?? row.name ?? row.username ?? '').trim() ||
      `کاربر #${userId}`;
    const rawPhone = row.phone ?? row.mobile ?? row.username ?? null;
    const phone =
      rawPhone !== null && rawPhone !== undefined && String(rawPhone).trim() !== ''
        ? String(rawPhone).trim()
        : null;

    options.push({ userId, entityId, name, phone });
  }

  options.sort((a, b) => a.name.localeCompare(b.name, 'fa'));

  return { options, missingAccountCount, inactiveCount };
}

export function filterImpersonationOptions(
  options: ReadonlyArray<ImpersonationOption>,
  query: string
): ImpersonationOption[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [...options];
  return options.filter(
    (opt) =>
      opt.name.toLowerCase().includes(trimmed) ||
      (opt.phone ? opt.phone.toLowerCase().includes(trimmed) : false)
  );
}
