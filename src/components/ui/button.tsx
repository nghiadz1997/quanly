import React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary:
        'bg-[#0145C9] text-white hover:bg-[#0136A0] focus-visible:ring-[#0145C9]/40 shadow-xs',
      secondary:
        'bg-[#10243A] text-white hover:bg-[#193554] focus-visible:ring-[#10243A]/40 shadow-xs',
      outline:
        'border border-[#E5E7EB] bg-white text-[#10243A] hover:bg-slate-50 focus-visible:ring-slate-300',
      ghost: 'text-slate-700 hover:bg-slate-100 hover:text-[#10243A]',
      danger: 'bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500/40 shadow-xs',
    };

    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-8 px-3 text-xs rounded-md',
      md: 'h-9 px-4 text-sm rounded-md',
      lg: 'h-10 px-5 text-sm rounded-md',
      icon: 'h-9 w-9 rounded-md',
    };

    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center gap-2 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
