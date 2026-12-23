import React from 'react';
import { X } from 'lucide-react';
import type { SubjectDraft } from '@famo/feature-core';
import { toPersianDigits } from '@famo/ui';
import { DEFAULT_QUICK_MERGE_INCLUDE_TOPICS } from '../lib/exam-entry-helpers';

export interface QuickMergePopoverProps {
  sourceRow: SubjectDraft;
  sourceIndex: number;
  rows: readonly SubjectDraft[];
  includeSecondaryTopics?: boolean;
  onIncludeSecondaryTopicsChange: (checked: boolean) => void;
  onSelectTarget: (targetRowId: string) => void;
  onClose: () => void;
}

/** Popover menu for merging one result-entry row into another target row. */
export const QuickMergePopover: React.FC<QuickMergePopoverProps> = ({
  sourceRow,
  sourceIndex,
  rows,
  includeSecondaryTopics = DEFAULT_QUICK_MERGE_INCLUDE_TOPICS,
  onIncludeSecondaryTopicsChange,
  onSelectTarget,
  onClose,
}) => {
  const otherRows = rows.filter((r) => r.id !== sourceRow.id);

  return (
    <div
      data-testid={`quick-merge-menu-${sourceIndex}`}
      className="absolute left-0 top-10 z-40 w-64 rounded-xl bg-white border border-slate-200 shadow-lg p-2.5 space-y-2"
    >
      <div className="text-[11px] font-bold text-slate-700 px-1 flex items-center justify-between gap-2">
        <span className="truncate">
          ادغام «{sourceRow.subject || `ردیف ${toPersianDigits(sourceIndex + 1)}`}» در:
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن منوی ادغام"
          className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-lg">
        {otherRows.map((target) => {
          const targetIdx = rows.findIndex((r) => r.id === target.id);
          return (
            <button
              key={target.id}
              type="button"
              onClick={() => onSelectTarget(target.id)}
              className="w-full text-start px-2.5 py-2 text-xs hover:bg-[#445D84]/5 flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <span className="font-semibold text-slate-800 truncate">
                {toPersianDigits(targetIdx + 1)}. {target.subject || 'درس بدون عنوان'}
              </span>
              <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                {toPersianDigits(target.total_q || '0')} سوال
              </span>
            </button>
          );
        })}
      </div>

      <label className="flex items-start gap-2 px-1 pt-1 text-[11px] text-slate-600 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={includeSecondaryTopics}
          onChange={(e) => onIncludeSecondaryTopicsChange(e.target.checked)}
          className="mt-0.5 rounded border-slate-300 text-[#445D84] focus:ring-[#445D84] cursor-pointer"
        />
        <span>مباحث این ردیف هم به درس مقصد اضافه شود</span>
      </label>
    </div>
  );
};
