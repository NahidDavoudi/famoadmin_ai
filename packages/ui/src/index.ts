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
  type PageTabItem,
  type PageTabsProps,
} from './components/PageTabs';
export {
  AuthLoadingScreen,
  type AuthLoadingScreenProps,
} from './components/AuthLoadingScreen';
export {
  AccessDeniedCard,
  type AccessDeniedCardProps,
} from './components/AccessDeniedCard';

// Shared UI Utilities (Jalali, Money Input, Table Sort)
export {
  JALALI_WEEKDAYS,
  formatGregorianToJalali,
  formatJalaliLong,
  getJalaliMonths,
  getTodayGregorianIso,
  getTodayJalali,
  isJalaliLeap,
  jalaliMonthDays,
  jalaliToGregorianIso,
  normalizeIntegerInput,
  parseStrictInteger,
  toEnglishDigits,
  toGregorian,
  toJalali,
  toPersianDigits,
} from './lib/jalali';

export {
  formatMoneyInputDisplay,
  formatToman,
  parseMoneyInput,
} from './lib/money-input';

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
