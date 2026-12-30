import type { ComponentProps } from 'react';
import { ChevronDown } from 'lucide-react';

/** Form/filter controls retain the real native select, border and focus behavior.
 * Suppress platform-specific bevels/arrows and use the same muted chevron as
 * other Erra controls. The wrapping Library inline control remains separate. */
export function FramedSelect({ compact = false, className, children, ...props }: ComponentProps<'select'> & { compact?: boolean }) {
  return (
    <span className="gimerra-framed-select" data-compact={compact || undefined}>
      <select {...props} className={className}>{children}</select>
      <ChevronDown className="gimerra-framed-select-chevron" aria-hidden="true" strokeWidth={1.75} />
    </span>
  );
}
