import { MAIN_CONTENT_ID } from './AccessibilityPrimitives';
import {
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.matches(':disabled') && el.tabIndex >= 0 && (el.offsetParent !== null || el === document.activeElement)
  );
}

export interface AccessibleDialogProps {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  maxWidthClass?: string;
  panelClassName?: string;
  overlayClassName?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  closeOnBackdrop?: boolean;
  children: ReactNode;
}

export function AccessibleDialog({
  open,
  onClose,
  labelledBy,
  maxWidthClass = 'max-w-[var(--erra-layout-dialog-max-width)]',
  panelClassName = '',
  overlayClassName = 'flex items-center justify-center bg-black/40 p-4',
  initialFocusRef,
  closeOnBackdrop = true,
  children,
}: AccessibleDialogProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const mouseDownOnOverlayRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Capture the triggering element before React commits dialog children (and any autoFocus).
  if (open && !wasOpenRef.current) {
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    previousFocusRef.current = active instanceof HTMLElement ? active : null;
  }
  wasOpenRef.current = open;

  useEffect(() => {
    if (!open) return;

    const target = initialFocusRef?.current;
    if (target && target.isConnected) {
      target.focus();
    } else {
      const panel = panelRef.current;
      if (panel) {
        const focusables = getFocusableElements(panel);
        if (focusables.length > 0) {
          focusables[0].focus();
        } else {
          panel.focus();
        }
      }
    }

    return () => {
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev?.isConnected && !prev.matches(':disabled')) prev.focus();
      // A verified save can temporarily disable its former trigger, or a
      // disclosure action may have removed it. Never leave focus on body.
      if (document.activeElement === document.body) document.getElementById(MAIN_CONTENT_ID)?.focus();
    };
  }, [open, initialFocusRef]);

  useEffect(() => {
    if (!open) return;

    const topPanel = () => {
      const openDialogs = document.querySelectorAll('[data-gimerra-dialog="true"]');
      const panel = panelRef.current;
      return panel && openDialogs[openDialogs.length - 1] === panel ? panel : null;
    };
    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const panel = topPanel();
      if (!panel) return;
      if (event.key === 'Tab' && !panel.contains(document.activeElement)) {
        event.preventDefault();
        const items = getFocusableElements(panel);
        (event.shiftKey ? items.at(-1) : items[0])?.focus();
        if (!items.length) panel.focus();
      }
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onCloseRef.current();
    };
    const handleFocusIn = (event: FocusEvent) => {
      const panel = topPanel();
      if (!panel || panel.contains(event.target as Node)) return;
      (getFocusableElements(panel)[0] ?? panel).focus();
    };

    document.addEventListener('keydown', handleDocumentKeyDown);
    document.addEventListener('focusin', handleFocusIn);
    return () => {
      document.removeEventListener('keydown', handleDocumentKeyDown);
      document.removeEventListener('focusin', handleFocusIn);
    };
  }, [open]);

  if (!open) return null;

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;

    const focusables = getFocusableElements(panel);
    if (focusables.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || !panel.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !panel.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 ${overlayClassName}`}
      onMouseDown={(event) => {
        mouseDownOnOverlayRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (closeOnBackdrop && mouseDownOnOverlayRef.current && event.target === event.currentTarget) {
          onClose();
        }
        mouseDownOnOverlayRef.current = false;
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        data-gimerra-dialog="true"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={`w-full ${maxWidthClass} focus:outline-none ${panelClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
