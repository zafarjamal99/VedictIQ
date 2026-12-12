import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[6px] text-sm font-medium transition-[border-color,opacity,transform] duration-150 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-main)] disabled:pointer-events-none disabled:text-[var(--text-disabled)] disabled:opacity-60 cursor-pointer",
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] hover:bg-[var(--btn-primary-hover)]",
        secondary:
          "bg-[var(--bg-sidebar)] text-[var(--text-primary)] border border-[var(--border-standard)] hover:bg-[var(--bg-hover)]",
        outline:
          "border border-[var(--border-standard)] bg-[var(--bg-main)] text-[var(--text-primary)] hover:bg-[var(--bg-sidebar)]",
        ghost:
          "bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]",
        danger:
          "border border-[rgba(220,38,38,0.35)] bg-[rgba(220,38,38,0.06)] text-[var(--semantic-critical)] hover:bg-[rgba(220,38,38,0.12)]",
        indigo:
          "border border-[var(--border-standard)] bg-[var(--bg-sidebar)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]",
      },
      size: {
        sm: "h-9 px-3.5 text-xs",
        md: "h-11 px-4 text-sm",
        lg: "h-12 px-6 text-sm",
        icon: "h-9 w-9 p-0",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading = false, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {loading && (
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
        )}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";
