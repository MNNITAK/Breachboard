/**
 * Button. Variants follow the style guide (docs/UI_STYLE_GUIDE.md):
 * one primary action per view, secondary for the rest, ghost in toolbars.
 */

import React from 'react';
import { cn } from '../../utils/cn';

type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'success'
  // Older names, kept so existing call sites keep working
  | 'default'
  | 'destructive'
  | 'outline'
  | 'link';
type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm' | 'default';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-white shadow-[0_1px_0_0_rgb(255_255_255/0.15)_inset,0_1px_2px_rgb(0_0_0/0.4)] hover:bg-accent-hover',
  secondary:
    'border border-line-strong bg-surface-2 text-zinc-200 hover:bg-surface-3 hover:text-white',
  ghost: 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100',
  danger: 'bg-red-600 text-white hover:bg-red-500',
  success: 'bg-emerald-600 text-white hover:bg-emerald-500',
  default: '',
  destructive: '',
  outline: '',
  link: 'text-indigo-400 underline-offset-4 hover:underline',
};
VARIANTS.default = VARIANTS.primary;
VARIANTS.destructive = VARIANTS.danger;
VARIANTS.outline = VARIANTS.secondary;

const SIZES: Record<ButtonSize, string> = {
  xs: 'h-7 px-2 text-xs gap-1.5 rounded-md',
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-md',
  md: 'h-9 px-3.5 text-sm gap-2 rounded-lg',
  lg: 'h-11 px-5 text-sm gap-2 rounded-lg',
  icon: 'h-9 w-9 rounded-lg',
  'icon-sm': 'h-8 w-8 rounded-md',
  default: '',
};
SIZES.default = SIZES.md;

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-medium transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        'disabled:pointer-events-none disabled:opacity-40',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    />
  )
);

Button.displayName = 'Button';

export { Button };
