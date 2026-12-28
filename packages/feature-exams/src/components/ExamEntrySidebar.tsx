import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkX,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Layers,
  Link2,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  RefreshCw,
  Search,
  TriangleAlert,
  X,
} from 'lucide-react';
import type { ExamSession, LernitoShelf, Student } from '@famo/feature-core';
import { formatShelfJalaliDateTime } from '../lib/exam-curriculum';
import {
  filterShelvesByMode,
  type SessionSubmittedExam,
} from '../lib/exam-entry-helpers';
import type { ShelfFlowState } from '../lib/shelf-connect-flow';
import { formatGregorianToJalali, toPersianDigits } from '@famo/ui';
import { ActionButton } from '@famo/ui';

export type ExamEntrySidebarTab = 'shelves' | 'recent';

export interface ExamEntrySidebarProps {
  selectedStudent: Student | null;
  shelves: LernitoShelf[];
  shelvesLoading: boolean;
  shelvesRefreshing?: boolean;
  shelfQuery: string;
  onShelfQueryChange: (q: string) => void;
  onRefreshShelves?: () => void;
  shelfPage?: number;
  shelfTotalPages?: number | null;
  shelfTotal?: number | null;
  shelfHasMore?: boolean;
  shelfHasPrev?: boolean;
  onShelfPageChange?: (page: number) => void;
  existingSessions: ExamSession[];
  activeSession: ExamSession | null;
  connectingShelfId: number | null;
  shelfFlowStates: Record<number, ShelfFlowState>;
  unassigningShelfId: number | null;
  onAssignAndLoadShelf: (shelf: LernitoShelf) => void;
  onRetryLoadShelf: (shelf: LernitoShelf) => void;
  onLoadExistingSession: (session: ExamSession) => void;
  onUnassignShelf: (shelf: LernitoShelf, e: React.MouseEvent) => void;
  recentSubmissions: SessionSubmittedExam[];
  printingKey: string | null;
  onPrintSubmission: (item: SessionSubmittedExam) => void;
  activeTab: ExamEntrySidebarTab;
  onTabChange: (tab: ExamEntrySidebarTab) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const ExamEntrySidebar: React.FC<ExamEntrySidebarProps> = ({
  selectedStudent,
  shelves,
  shelvesLoading,
  shelvesRefreshing = false,
  shelfQuery,
  onShelfQueryChange,
  onRefreshShelves,
  shelfPage = 1,
  shelfTotalPages = null,
  shelfTotal = null,
  shelfHasMore = false,
  shelfHasPrev = false,
  onShelfPageChange,
  existingSessions,
  activeSession,
  connectingShelfId,
  shelfFlowStates,
  unassigningShelfId,
  onAssignAndLoadShelf,
  onRetryLoadShelf,
  onLoadExistingSession,
  onUnassignShelf,
  recentSubmissions,
  printingKey,
  onPrintSubmission,
  activeTab,
  onTabChange,
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
}) => {
  const [shelfFilterMode, setShelfFilterMode] = useState<'all' | 'assigned'>('all');
  const lastAutoModeStudentRef = useRef<number | null>(null);

  const assignedCount = useMemo(
    () => shelves.filter((s) => Boolean(s.is_assigned)).length,
    [shelves]
  );

  // Default to "assigned" shelves once per student selection whenever that student already has linked shelves,
  // eliminating the need to search through messy/English Lernito shelf names during Exam Entry.
  useEffect(() => {
    const sid = selectedStudent?.id ?? null;
    if (sid === null) {
      lastAutoModeStudentRef.current = null;
      return;
    }
    if (lastAutoModeStudentRef.current === sid) return;
    if (assignedCount > 0) {
      setShelfFilterMode('assigned');
      lastAutoModeStudentRef.current = sid;
    } else if (!shelvesLoading) {
      setShelfFilterMode('all');
      lastAutoModeStudentRef.current = sid;
    }
  }, [selectedStudent?.id, assignedCount, shelvesLoading]);

  const visibleShelves = useMemo(
    () => filterShelvesByMode(shelves, shelfFilterMode),
    [shelves, shelfFilterMode]
  );

  const renderPanelContent = (isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full min-h-0 bg-white">
      {/* Sidebar Header */}
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {activeTab === 'shelves' ? (
            <Layers className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          ) : (
            <History className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          )}
          <h2 className="text-sm font-bold text-slate-800 truncate">
            {activeTab === 'shelves' ? 'شلف‌های آزمون' : 'ثبت‌های این نشست'}
          </h2>
          {activeTab === 'shelves' && (
            <span className="shrink-0 rounded-md bg-amber-100 text-amber-800 border border-amber-200/80 px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap">
              Legacy / پشتیبان
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeTab === 'shelves' && selectedStudent && onRefreshShelves && (
            <button
              type="button"
              onClick={onRefreshShelves}
              disabled={shelvesLoading || shelvesRefreshing}
              title="بروزرسانی دستی لیست شلف‌ها"
              aria-label="بروزرسانی لیست شلف‌ها"
              data-testid="refresh-lernito-shelves"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-4 h-4 ${shelvesRefreshing || shelvesLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}
          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="بستن پنل شلف‌ها"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapsed}
              title="جمع کردن سایدبار شلف‌ها"
              aria-label="جمع کردن سایدبار شلف‌ها"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Segmented Mode Switch: Shelves vs Session Prints */}
      <div className="px-3 py-2.5 border-b border-slate-100 shrink-0">
        <div
          role="tablist"
          aria-label="بخش‌های پنل کناری ثبت آزمون"
          className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'shelves'}
            onClick={() => onTabChange('shelves')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'shelves'
                ? 'bg-white text-primary-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>شلف‌ها</span>
            {selectedStudent && (shelfTotal !== null || shelves.length > 0) && (
              <span className="text-[11px] text-slate-400 tabular-nums">
                ({toPersianDigits(shelfTotal !== null ? shelfTotal : shelves.length)})
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'recent'}
            onClick={() => onTabChange('recent')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'recent'
                ? 'bg-white text-primary-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>ثبت‌های نشست</span>
            {recentSubmissions.length > 0 && (
              <span className="text-[11px] font-bold text-primary tabular-nums">
                ({toPersianDigits(recentSubmissions.length)})
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Tab Body */}
      {activeTab === 'shelves' ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="mx-3 mt-2.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-2.5 py-2 text-[11px] leading-5 text-amber-900 shrink-0">
            انتساب اصلی شلف‌ها به شاگردان در بخش <strong className="font-bold">اتوماسیون لرنیتو</strong> انجام می‌شود. این سایدبار صرفاً برای موارد اضطراری و پشتیبان (Legacy) فعال مانده است.
          </div>
          {!selectedStudent ? (
            <div className="p-5 text-center space-y-2 my-auto">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Layers className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-xs font-semibold text-slate-700">هنوز دانش‌آموزی انتخاب نشده است</p>
              <p className="text-[11px] text-slate-500 leading-5">
                پس از انتخاب دانش‌آموز، شلف‌های آزمون هفته با اولویت شلف‌های منتسب به او اینجا نمایش داده می‌شوند.
              </p>
            </div>
          ) : (
            <>
              {/* Search & Filter Controls */}
              <div className="px-3 pt-3 pb-2.5 border-b border-slate-100 space-y-2 shrink-0">
                <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-slate-700">
                    {selectedStudent.name}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    پایه {toPersianDigits(selectedStudent.grade)} · {selectedStudent.field}
                  </span>
                </div>

                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="lernitoShelfSearch"
                    type="text"
                    value={shelfQuery}
                    onChange={(e) => onShelfQueryChange(e.target.value)}
                    placeholder="جستجوی نام شلف..."
                    aria-label="جستجوی شلف آزمون لرنیتو"
                    className="w-full pr-8 pl-7 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/70 focus:bg-white focus:outline-none focus:border-primary transition-colors"
                  />
                  {shelfQuery && (
                    <button
                      type="button"
                      onClick={() => onShelfQueryChange('')}
                      aria-label="پاک کردن جستجوی شلف"
                      className="absolute left-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {assignedCount > 0 && (
                  <div className="flex items-center gap-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setShelfFilterMode('all')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                        shelfFilterMode === 'all'
                          ? 'bg-primary text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      همه ({toPersianDigits(shelves.length)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShelfFilterMode('assigned')}
                      className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                        shelfFilterMode === 'assigned'
                          ? 'bg-primary text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      منتسب ({toPersianDigits(assignedCount)})
                    </button>
                  </div>
                )}

                {/* Existing sessions for this student + date */}
                {!activeSession && existingSessions.length > 0 && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-2.5 space-y-1.5">
                    <div className="text-[11px] font-bold text-blue-900">
                      جلسه ثبت‌شده در این تاریخ:
                    </div>
                    <div className="space-y-1">
                      {existingSessions.map((sess) => (
                        <button
                          key={sess.id}
                          type="button"
                          onClick={() => {
                            onLoadExistingSession(sess);
                            if (isMobileDrawer) onCloseMobile();
                          }}
                          className="w-full text-start flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-blue-200 hover:border-primary text-xs font-semibold text-slate-800 cursor-pointer transition-colors"
                        >
                          <span className="flex items-center gap-1.5 min-w-0 truncate">
                            <Link2 className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span className="truncate">
                              {sess.shelf_title || `شلف #${sess.shelf_id}`}
                            </span>
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                            #{toPersianDigits(sess.id)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Scrollable Shelf List */}
              <div
                data-testid="lernito-shelves-list"
                className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100"
              >
                {shelvesLoading ? (
                  <div className="p-3 space-y-2.5">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="rounded-xl border border-slate-100 p-3 space-y-2">
                        <div className="h-3.5 w-3/4 bg-slate-100 rounded animate-pulse" />
                        <div className="h-3 w-1/2 bg-slate-100 rounded animate-pulse" />
                      </div>
                    ))}
                  </div>
                ) : visibleShelves.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-500 leading-5">
                    {shelfQuery.trim()
                      ? 'شلفی مطابق جستجو یافت نشد. می‌توانید دروس را به‌صورت دستی در فرم وارد کنید.'
                      : 'شلف فعالی برای نمایش وجود ندارد. می‌توانید دروس را به‌صورت دستی در فرم وارد کنید.'}
                  </div>
                ) : (
                  visibleShelves.map((shelf) => {
                    const flow = shelfFlowStates[shelf.id];
                    const isConnected = activeSession?.shelf_id === shelf.id;
                    const isBusy = connectingShelfId === shelf.id;
                    const isAssigned = Boolean(shelf.is_assigned) || Boolean(flow?.assigned);
                    const isPartialFailure = flow?.stage === 'assigned_load_failed' && !isConnected;
                    const isAssignFailed = flow?.stage === 'assign_failed' && !isConnected;
                    const isConnectedIncomplete =
                      isConnected && flow?.stage === 'connected_incomplete';
                    const effectiveCount = shelf.effective_question_count ?? null;
                    const hasNoSyncedQuestions = effectiveCount === 0;
                    const createdLabel = formatShelfJalaliDateTime(shelf.lernito_created_at);

                    const loadingText =
                      flow?.stage === 'assigning'
                        ? 'در حال انتساب...'
                        : 'در حال بارگذاری سوالات...';

                    const primaryButtonLabel = isPartialFailure
                      ? 'تلاش مجدد بارگذاری'
                      : isConnected
                        ? isConnectedIncomplete
                          ? 'بارگذاری مجدد سوالات'
                          : 'منتسب و متصل · بارگذاری مجدد'
                        : isAssigned
                          ? 'بارگذاری سوالات'
                          : 'انتساب و بارگذاری سوالات';

                    return (
                      <div
                        key={shelf.id}
                        data-testid={`lernito-shelf-card-${shelf.id}`}
                        className={`p-3 transition-colors ${
                          isConnectedIncomplete
                            ? 'bg-amber-50/50'
                            : isConnected
                              ? 'bg-emerald-50/50'
                              : isPartialFailure
                                ? 'bg-amber-50/40'
                                : isAssigned
                                  ? 'bg-primary/[0.025] hover:bg-slate-50'
                                  : 'bg-white hover:bg-slate-50/80'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              {shelf.color && (
                                <span
                                  aria-hidden="true"
                                  className="w-2 h-2 rounded-full shrink-0 border border-black/10"
                                  style={{ backgroundColor: shelf.color }}
                                />
                              )}
                              <h3 className="font-bold text-xs text-slate-800 leading-5 line-clamp-2">
                                {shelf.title}
                              </h3>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                              <span
                                className={`font-medium ${
                                  effectiveCount === null ? 'text-amber-700' : hasNoSyncedQuestions ? 'text-amber-700' : 'text-slate-600'
                                }`}
                              >
                                {effectiveCount !== null
                                  ? `${toPersianDigits(effectiveCount)} سوال`
                                  : 'در حال همگام‌سازی'}
                              </span>
                              {shelf.account && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{shelf.account}</span>
                                </>
                              )}
                              {isConnected ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={`font-semibold ${
                                      isConnectedIncomplete ? 'text-amber-700' : 'text-emerald-700'
                                    }`}
                                  >
                                    {isConnectedIncomplete
                                      ? 'منتسب و متصل (ناقص)'
                                      : 'منتسب و متصل'}
                                  </span>
                                </>
                              ) : isAssigned ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-primary">منتسب</span>
                                </>
                              ) : null}
                            </div>

                            {createdLabel && (
                              <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                                <Clock className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                                <span>{createdLabel}</span>
                              </div>
                            )}
                          </div>

                          {/* Only allow removing assignment on an assigned & non-active shelf; never a separate assign-only button */}
                          {isAssigned && !isConnected && (
                            <button
                              type="button"
                              disabled={unassigningShelfId === shelf.id || isBusy}
                              onClick={(e) => onUnassignShelf(shelf, e)}
                              title="حذف انتساب این شلف از دانش‌آموز"
                              aria-label={`حذف انتساب شلف ${shelf.title}`}
                              className="p-1.5 rounded-lg shrink-0 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {unassigningShelfId === shelf.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <BookmarkX className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>

                        {/* Partial failure banner: assigned succeeded, question load failed */}
                        {isPartialFailure && (
                          <div
                            data-testid={`shelf-partial-failure-${shelf.id}`}
                            className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 space-y-0.5"
                          >
                            <div className="font-bold flex items-center gap-1.5">
                              <TriangleAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                              <span>منتسب شده، سوالات بارگذاری نشده</span>
                            </div>
                            {flow.errorMessage && (
                              <p className="text-amber-800/90 leading-4">{flow.errorMessage}</p>
                            )}
                          </div>
                        )}

                        {/* Assign failure banner */}
                        {isAssignFailed && flow?.errorMessage && (
                          <div
                            data-testid={`shelf-assign-failure-${shelf.id}`}
                            className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] text-red-800 flex items-start gap-1.5"
                          >
                            <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                            <span className="leading-4">{flow.errorMessage}</span>
                          </div>
                        )}

                        {/* Incomplete synced questions warning */}
                        {isConnectedIncomplete && flow?.warningMessage && (
                          <div
                            data-testid={`shelf-incomplete-warning-${shelf.id}`}
                            className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 flex items-start gap-1.5"
                          >
                            <TriangleAlert className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                            <span className="leading-4">{flow.warningMessage}</span>
                          </div>
                        )}

                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <ActionButton
                            type="button"
                            size="sm"
                            variant={
                              isPartialFailure
                                ? 'primary'
                                : isConnected
                                  ? 'secondary'
                                  : 'primary'
                            }
                            loading={isBusy}
                            loadingText={loadingText}
                            disabled={connectingShelfId !== null && !isBusy}
                            onClick={() => {
                              if (isPartialFailure) {
                                onRetryLoadShelf(shelf);
                              } else {
                                onAssignAndLoadShelf(shelf);
                              }
                              if (isMobileDrawer) onCloseMobile();
                            }}
                            icon={
                              isPartialFailure ? (
                                <RefreshCw className="w-3.5 h-3.5" />
                              ) : isConnected ? (
                                isConnectedIncomplete ? (
                                  <TriangleAlert className="w-3.5 h-3.5 text-amber-600" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                )
                              ) : (
                                <Link2 className="w-3.5 h-3.5" />
                              )
                            }
                            aria-label={`${primaryButtonLabel} برای شلف ${shelf.title}`}
                            className="w-full py-1.5 text-xs justify-center"
                          >
                            <span>{primaryButtonLabel}</span>
                          </ActionButton>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Pagination Footer */}
              {onShelfPageChange && (shelfHasPrev || shelfHasMore || (shelfTotalPages ?? 1) > 1) && (
                <div
                  data-testid="lernito-shelves-pagination"
                  className="px-3 py-2 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0"
                >
                  <button
                    type="button"
                    disabled={!shelfHasPrev || shelvesLoading}
                    onClick={() => onShelfPageChange(Math.max(1, shelfPage - 1))}
                    aria-label="صفحه قبل شلف‌ها"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>قبلی</span>
                  </button>
                  <span className="text-[11px] text-slate-600 tabular-nums text-center truncate">
                    {shelfTotalPages !== null
                      ? `صفحه ${toPersianDigits(shelfPage)} از ${toPersianDigits(shelfTotalPages)}`
                      : `صفحه ${toPersianDigits(shelfPage)}`}
                  </span>
                  <button
                    type="button"
                    disabled={!shelfHasMore || shelvesLoading}
                    onClick={() => onShelfPageChange(shelfPage + 1)}
                    aria-label="صفحه بعد شلف‌ها"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <span>بعدی</span>
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* Tab 2: Recent Submissions in This Session */
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
          {recentSubmissions.length === 0 ? (
            <div className="p-5 text-center space-y-2 my-auto">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Printer className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-xs font-semibold text-slate-700">
                هنوز آزمونی در این نشست ثبت نشده است
              </p>
              <p className="text-[11px] text-slate-500 leading-5">
                آزمون‌هایی که ثبت می‌کنید اینجا ذخیره می‌شوند تا هر زمان نیاز بود کارنامه هر دانش‌آموز را با یک کلیک چاپ کنید.
              </p>
            </div>
          ) : (
            recentSubmissions.map((item) => {
              const isPrinting = printingKey === item.key;
              return (
                <div
                  key={item.key}
                  data-testid={`recent-submission-${item.studentId}`}
                  className="p-3 hover:bg-slate-50/70 transition-colors space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">
                        {item.studentName}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums flex flex-wrap items-center gap-x-1.5">
                        <span>{toPersianDigits(formatGregorianToJalali(item.examDate))}</span>
                        <span aria-hidden="true">·</span>
                        <span>{toPersianDigits(item.subjectCount)} درس</span>
                        {item.avgPercentage !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              dir="ltr"
                              className={`font-bold ${
                                item.avgPercentage >= 50 ? 'text-emerald-700' : 'text-red-600'
                              }`}
                            >
                              {item.avgPercentage.toFixed(1)}%
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <ActionButton
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={isPrinting}
                      loadingText="آماده‌سازی..."
                      disabled={printingKey !== null && !isPrinting}
                      onClick={() => onPrintSubmission(item)}
                      icon={
                        isPrinting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Printer className="w-3.5 h-3.5" />
                        )
                      }
                      className="px-2.5 py-1.5 text-[11px] shrink-0"
                    >
                      <span>چاپ</span>
                    </ActionButton>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Left Sidebar */}
      <aside
        aria-label="سایدبار شلف‌ها و ثبت‌های نشست"
        className={`no-print hidden lg:flex flex-col shrink-0 sticky top-6 self-start max-h-[calc(100vh-3rem)] rounded-2xl border border-slate-200 bg-white overflow-hidden transition-all duration-150 ${
          collapsed ? 'w-12' : 'w-[320px] xl:w-[350px]'
        }`}
      >
        {collapsed ? (
          <div className="flex flex-col items-center py-3 gap-3">
            <button
              type="button"
              onClick={onToggleCollapsed}
              title="باز کردن سایدبار شلف‌ها"
              aria-label="باز کردن سایدبار شلف‌ها"
              className="p-2 rounded-xl text-primary hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
            <div className="w-6 h-px bg-slate-200" />
            <button
              type="button"
              onClick={() => {
                onTabChange('shelves');
                onToggleCollapsed();
              }}
              title="شلف‌های آزمون"
              aria-label="مشاهده شلف‌های آزمون"
              className="flex flex-col items-center gap-0.5 p-1.5 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-primary transition-colors cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              {selectedStudent && shelves.length > 0 && (
                <span className="text-[10px] font-bold tabular-nums">
                  {toPersianDigits(shelves.length)}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                onTabChange('recent');
                onToggleCollapsed();
              }}
              title="ثبت‌های این نشست"
              aria-label="مشاهده ثبت‌های این نشست"
              className="flex flex-col items-center gap-0.5 p-1.5 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-primary transition-colors cursor-pointer"
            >
              <History className="w-4 h-4" />
              {recentSubmissions.length > 0 && (
                <span className="text-[10px] font-bold text-primary tabular-nums">
                  {toPersianDigits(recentSubmissions.length)}
                </span>
              )}
            </button>
          </div>
        ) : (
          renderPanelContent(false)
        )}
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer (Left side in RTL) */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 lg:hidden flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="پنل شلف‌ها و ثبت‌های نشست"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[88vw] max-w-[360px] h-full bg-white shadow-xl border-r border-slate-200 flex flex-col">
            {renderPanelContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
