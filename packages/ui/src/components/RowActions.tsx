import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';

/**
 * Logical group of a row action. Groups render in a fixed order separated by
 * dividers: view → manage → danger. "danger" is always rendered last, visually
 * separated and red, per the shared table action-menu guidelines.
 */
export type RowActionGroup = 'view' | 'manage' | 'danger';

export interface RowActionItem {
  /** Stable id (used for keys and menuitem ids) */
  id: string;
  /** Clear Persian label shown next to the icon */
  label: string;
  /** Small lucide icon rendered before the label */
  icon?: React.ComponentType<{ className?: string }>;
  /** Called after the menu closes */
  onSelect: () => void;
  /** Defaults to 'manage' */
  group?: RowActionGroup;
}

export interface RowActionPrimary {
  /** Persian label (used for aria-label, e.g. "ویرایش") */
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  onClick: () => void;
}

export interface RowActionsProps {
  /** The single external action (typically "ویرایش" with a pencil icon) */
  primary?: RowActionPrimary;
  /**
   * Overflow-menu items. Callers MUST pre-filter by permission and pass an
   * empty array when nothing is allowed — the menu (and its ⋯ button) will
   * not render at all in that case.
   */
  items: readonly RowActionItem[];
  /** Row subject name used in accessible labels (e.g. "کیمیا حسین‌پور") */
  rowLabel: string;
  /** Extra context for aria-labels, defaults to «عملیات بیشتر برای …» */
  moreLabel?: string;
}

const GROUP_ORDER: readonly RowActionGroup[] = ['view', 'manage', 'danger'];

const MENU_WIDTH = 224; // px, keep in sync with w-56
const VIEWPORT_MARGIN = 8;

/**
 * Shared row actions cell for RTL data tables:
 * one external primary action (pencil/edit) + a "⋯" overflow menu.
 *
 * - The menu is portalled to <body> with position:fixed so table
 *   overflow containers can never clip it, and it flips/clamps to stay
 *   inside the viewport (last rows included).
 * - Only one menu is open at a time (outside click closes any other).
 * - Full keyboard support: Enter/Space to open, ↑/↓/Home/End to move,
 *   Esc closes and returns focus to the trigger, Tab closes.
 * - All mutation items must be wired to POST/DELETE handlers + the
 *   project's ConfirmModal by the caller (never GET links).
 */
export function RowActions({
  primary,
  items,
  rowLabel,
  moreLabel = 'عملیات بیشتر',
}: RowActionsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  const closeMenu = useCallback((refocusTrigger = false) => {
    setIsOpen(false);
    if (refocusTrigger) {
      // Wait a frame so the trigger is still mounted before refocusing
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const computeMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;

    const menuH = menuRef.current?.offsetHeight ?? 0;
    let top = rect.bottom + 4;
    if (menuH > 0 && top + menuH > viewportH - VIEWPORT_MARGIN) {
      // Flip above when there is no room below (last table rows)
      top = Math.max(VIEWPORT_MARGIN, rect.top - menuH - 4);
    }
    // RTL: align the menu's left edge with the trigger, then clamp inside viewport
    let left = rect.left;
    left = Math.min(left, viewportW - MENU_WIDTH - VIEWPORT_MARGIN);
    left = Math.max(VIEWPORT_MARGIN, left);
    setMenuPos({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) {
      setMenuPos(null);
      return;
    }
    computeMenuPosition();
  }, [isOpen, computeMenuPosition]);

  // Close on outside pointerdown, Escape (refocus trigger) and Tab
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeMenu(true);
      } else if (e.key === 'Tab') {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, closeMenu]);

  const groupedItems = GROUP_ORDER.map((group) => ({
    group,
    items: items.filter((it) => (it.group ?? 'manage') === group),
  })).filter((g) => g.items.length > 0);

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    const menuItems = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []
    );
    if (menuItems.length === 0) return;
    const currentIndex = menuItems.indexOf(
      document.activeElement as HTMLButtonElement
    );
    let nextIndex: number | null = null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      nextIndex =
        currentIndex === -1
          ? e.key === 'ArrowDown'
            ? 0
            : menuItems.length - 1
          : (currentIndex + delta + menuItems.length) % menuItems.length;
    } else if (e.key === 'Home') {
      e.preventDefault();
      nextIndex = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      nextIndex = menuItems.length - 1;
    }
    if (nextIndex !== null) {
      menuItems[nextIndex]?.focus();
    }
  };

  // Nothing allowed at all → render nothing
  if (!primary && items.length === 0) return null;

  const hasMenu = items.length > 0;

  return (
    <div
      className="inline-flex items-center justify-center gap-1 whitespace-nowrap"
      onClick={(e) => e.stopPropagation()}
    >
      {primary && (
        <button
          type="button"
          onClick={primary.onClick}
          title={primary.label}
          aria-label={`${primary.label} ${rowLabel}`}
          className="inline-flex min-w-11 min-h-11 items-center justify-center p-2 rounded-xl text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          {primary.icon ? (
            <span aria-hidden="true" className="inline-flex shrink-0">
              {React.createElement(primary.icon, { className: 'w-4 h-4' })}
            </span>
          ) : (
            <span className="text-xs font-bold">{primary.label}</span>
          )}
        </button>
      )}

      {hasMenu && (
        <button
          type="button"
          ref={triggerRef}
          onClick={() => setIsOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          aria-controls={isOpen ? menuId : undefined}
          title={`${moreLabel} برای ${rowLabel}`}
          aria-label={`${moreLabel} برای ${rowLabel}`}
          className="inline-flex min-w-11 min-h-11 items-center justify-center p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
        </button>
      )}

      {isOpen &&
        hasMenu &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={`${moreLabel} برای ${rowLabel}`}
            onKeyDown={handleMenuKeyDown}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: menuPos?.top ?? -9999,
              left: menuPos?.left ?? -9999,
              width: MENU_WIDTH,
            }}
            className="z-[70] bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 px-1.5"
          >
            {groupedItems.map((group, groupIdx) => (
              <React.Fragment key={group.group}>
                {groupIdx > 0 && (
                  <div
                    role="separator"
                    className="my-1.5 border-t border-slate-100"
                    aria-hidden="true"
                  />
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isDanger = (item.group ?? 'manage') === 'danger';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        item.onSelect();
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 md:py-2 min-h-11 md:min-h-0 rounded-lg text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                        isDanger
                          ? 'text-red-600 hover:bg-red-50 focus-visible:ring-red-300'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {Icon && (
                        <span aria-hidden="true" className="inline-flex shrink-0">
                          {React.createElement(Icon, {
                            className: `w-4 h-4 ${isDanger ? 'text-red-500' : 'text-slate-400'}`,
                          })}
                        </span>
                      )}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </React.Fragment>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
