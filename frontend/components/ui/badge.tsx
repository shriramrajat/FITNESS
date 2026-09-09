import * as React from "react"
import { cn } from "@/lib/utils"

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'outline' | 'neutral';
}

function Badge({ className, variant = "default", ...props }: BadgeProps) {
  const variants = {
    default: "bg-blue-600/20 text-blue-400 border-blue-600/20",
    success: "bg-green-600/20 text-green-400 border-green-600/20",
    warning: "bg-yellow-600/20 text-yellow-400 border-yellow-600/20",
    danger: "bg-red-600/20 text-red-400 border-red-600/20",
    neutral: "bg-neutral-800 text-neutral-300 border-neutral-700",
    outline: "border-neutral-700 text-neutral-300",
  }

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
        variants[variant],
        className
      )}
      {...props}
    />
  )
}

export { Badge }
