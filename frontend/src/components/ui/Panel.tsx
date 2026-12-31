import React, { forwardRef, HTMLAttributes, ReactNode } from 'react';
import { clsx } from 'clsx';
import { X, ChevronDown, ChevronUp, Maximize2, Minimize2 } from 'lucide-react';
import { Button } from './Button';

interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  icon?: ReactNode;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  closable?: boolean;
  onClose?: () => void;
  actions?: ReactNode;
  className?: string;
}

export const Panel = forwardRef<HTMLDivElement, PanelProps>(
  ({ className, title, icon, collapsible = true, defaultCollapsed = false, closable = false, onClose, actions, children, ...props }, ref) => {
    const [collapsed, setCollapsed] = React.useState(defaultCollapsed);

    return (
      <div
        ref={ref}
        className={clsx('spatial-panel spatial-panel-hover flex flex-col', className)}
        {...props}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-spatial-border">
          <div className="flex items-center gap-2">
            {icon && <span className="text-spatial-accent">{icon}</span>}
            <h3 className="text-sm font-semibold text-spatial-text truncate">{title}</h3>
          </div>
          <div className="flex items-center gap-1">
            {actions}
            {collapsible && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCollapsed(!collapsed)}
                aria-label={collapsed ? 'Expand panel' : 'Collapse panel'}
                aria-expanded={!collapsed}
              >
                {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </Button>
            )}
            {closable && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                aria-label="Close panel"
              >
                <X className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
        {!collapsed && (
          <div className="flex-1 overflow-auto p-3">
            {children}
          </div>
        )}
      </div>
    );
  }
);

Panel.displayName = 'Panel';

interface CollapsibleSectionProps {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
  onToggle?: (open: boolean) => void;
}

export function CollapsibleSection({ title, defaultOpen = true, children, className, onToggle }: CollapsibleSectionProps) {
  const [open, setOpen] = React.useState(defaultOpen);

  const handleToggle = () => {
    const newOpen = !open;
    setOpen(newOpen);
    onToggle?.(newOpen);
  };

  return (
    <div className={clsx('border-b border-spatial-border last:border-0', className)}>
      <button
        onClick={handleToggle}
        className="w-full flex items-center justify-between px-2 py-2 text-left text-sm font-medium text-spatial-text-secondary hover:text-spatial-text transition-colors"
        aria-expanded={open}
      >
        <span>{title}</span>
        <ChevronDown className={clsx('w-4 h-4 flex-shrink-0 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="px-2 pb-3 pt-1 animate-slide-down">
          {children}
        </div>
      )}
    </div>
  );
}

interface ToolbarProps {
  children: ReactNode;
  className?: string;
}

export function Toolbar({ children, className }: ToolbarProps) {
  return (
    <div className={clsx('flex flex-wrap items-center gap-2 p-2', className)}>
      {children}
    </div>
  );
}

interface StatusBarProps {
  children: ReactNode;
  className?: string;
}

export function StatusBar({ children, className }: StatusBarProps) {
  return (
    <div className={clsx('flex items-center justify-between px-3 py-1.5 bg-spatial-bg-tertiary border-t border-spatial-border text-xs text-spatial-text-muted', className)}>
      {children}
    </div>
  );
}