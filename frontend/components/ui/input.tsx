import * as React from "react"

// Intentionally extends all standard HTML input attributes.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={[
          "flex h-11 w-full rounded-lg border border-neutral-700/80 bg-neutral-900/90 px-3.5 py-2.5 text-sm",
          "ring-offset-background placeholder:text-neutral-500 font-medium",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/80 focus-visible:border-blue-500",
          "disabled:cursor-not-allowed disabled:opacity-50 text-white transition-colors",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
