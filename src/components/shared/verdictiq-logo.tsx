import React from "react";
import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  size?: number;
  showWordmark?: boolean;
  showTagline?: boolean;
  variant?: "brand" | "mono" | "inverse";
}

export function VerdictIQLogo({
  className,
  size = 24,
  showWordmark = true,
  showTagline = false,
  variant = "brand",
}: LogoProps) {
  const isInverse = variant === "inverse";

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2.5 select-none",
        isInverse ? "text-[#FFFFFF]" : "text-[var(--text-primary)]",
        className,
      )}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="28"
          height="28"
          rx="6"
          fill="currentColor"
        />
        <path
          d="M11 11.8L7.8 16L11 20.2"
          stroke={isInverse ? "#000000" : "var(--bg-main)"}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M21 11.8L24.2 16L21 20.2"
          stroke={isInverse ? "#000000" : "var(--bg-main)"}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M13 16.3L15.1 18.5L19.3 13.7"
          stroke={isInverse ? "#000000" : "var(--bg-main)"}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <div className="flex flex-col leading-none">
          <span className="text-[15px] font-semibold tracking-[-0.02em]">
            VerdictIQ
          </span>
          {showTagline && (
            <span
              className={cn(
                "mt-1 text-[11px] font-normal",
                isInverse ? "text-[#B3B3B3]" : "text-[var(--text-muted)]",
              )}
            >
              Precision before publication
            </span>
          )}
        </div>
      )}
    </div>
  );
}
