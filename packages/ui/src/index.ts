// Components
export {
  ActionButton,
  FieldError,
  getFieldClass,
  type ActionButtonProps,
  type ActionButtonSize,
  type ActionButtonVariant,
  type FieldErrorProps,
} from './components/FormControls';
export { MoneyInput, type MoneyInputProps } from './components/MoneyInput';
export {
  Badge,
  type BadgeProps,
  type BadgeSize,
  type BadgeVariant,
} from './components/Badge';
export {
  DataTable,
  getSortHeaderTooltip,
  getTableCellAlignClass,
  getTableHeaderAlignClass,
  isRowColumnEmpty,
  isValueEffectivelyEmpty,
  resolveColumnSortKey,
  resolveVisibleColumns,
  type Column,
  type DataTableProps,
} from './components/DataTable';
export {
  RowActions,
  type RowActionGroup,
  type RowActionItem,
  type RowActionPrimary,
  type RowActionsProps,
} from './components/RowActions';
export {
  FilterBar,
  type ActiveFilterChip,
  type FilterBarProps,
} from './components/FilterBar';
export { Modal, type ModalProps, type ModalSize } from './components/Modal';
export { ConfirmModal, type ConfirmModalProps } from './components/ConfirmModal';
export {
  ToastStack,
  type ToastItem,
  type ToastStackProps,
  type ToastType,
} from './components/ToastStack';
export {
  JalaliDatePicker,
  type JalaliDatePickerProps,
} from './components/JalaliDatePicker';
export {
  Sidebar,
  type PanelUser,
  type SidebarNavItem,
  type SidebarNavSubItem,
  type SidebarProps,
} from './components/Sidebar';
export { AppShell, type AppShellProps } from './components/AppShell';
export {
  PageTabs,
  OuterTabGroupProvider,
  useHasOuterTabGroup,
  type PageTabItem,
  type PageTabsProps,
  type OuterTabGroupProviderProps,
} from './components/PageTabs';
export {
  AuthLoadingScreen,
  type AuthLoadingScreenProps,
} from './components/AuthLoadingScreen';
export {
  AccessDeniedCard,
  type AccessDeniedCardProps,
} from './components/AccessDeniedCard';
export {
  ImpersonationBanner,
  type ImpersonationBannerMeta,
  type ImpersonationBannerProps,
} from './components/ImpersonationBanner';

// Shared UI Utilities (Jalali, Tehran Timezone, Money Input, Table Sort)
export {
  JALALI_WEEKDAYS,
  formatGregorianToJalali,
  formatJalaliLong,
  formatTehranJalaliDateTime,
  formatTehranTime,
  getJalaliMonths,
  getTodayGregorianIso,
  getTodayJalali,
  isJalaliLeap,
  jalaliMonthDays,
  jalaliToGregorianIso,
  normalizeIntegerInput,
  parseStrictInteger,
  splitTehranJalaliDateTime,
  toEnglishDigits,
  toGregorian,
  toJalali,
  toPersianDigits,
  type FormatTehranJalaliDateTimeOptions,
  type FormatTehranTimeOptions,
} from './lib/jalali';

export {
  TEHRAN_OFFSET_ISO,
  TEHRAN_OFFSET_MINUTES,
  TEHRAN_TIMEZONE,
  extractTehranTimeLatin,
  getTehranDateTimeParts,
  getTehranIsoWithOffset,
  getTehranNowTime,
  getTehranTodayIso,
  getTehranWeekday,
  isDateOnlyString,
  isTimeOnlyString,
  parseServerTimestamp,
  toTehranGregorianIsoDate,
  type TehranDateTimeParts,
} from './lib/tehran-time';

export {
  formatMoneyInputDisplay,
  formatToman,
  parseMoneyInput,
} from './lib/money-input';

export { getFriendlyErrorMessage } from './lib/error-message';

export {
  buildSearchWithSortState,
  computeNextSortState,
  createRequestGuard,
  getColumnDefaultOrder,
  isAllowedSortKey,
  normalizePage,
  normalizeSortOrder,
  reconcileServerPaginationSort,
  resolveSortStateFromSearch,
  useTableSort,
  type RequestGuard,
  type SortOrder,
  type TableSortColumnOption,
  type TableSortConfig,
  type TableSortControls,
  type TableSortPaginationHint,
  type TableSortState,
} from './lib/table-sort';
