import { cn } from "@/lib/utils"
import { ButtonHTMLAttributes, forwardRef } from "react"

const VARIANTS = {
  primary: "bg-vermilion text-white hover:bg-[#b02118]",
  ink: "bg-sumi text-white hover:bg-[#34333a]",
  outline: "border border-current hover:bg-black/5",
  plain: "underline-offset-4 hover:underline",
}

const SIZES = {
  default: "min-h-14 px-5 text-[17px]",
  sm: "min-h-11 px-4 text-[15px]",
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS
  size?: keyof typeof SIZES
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "default", ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center py-2 text-center font-bold leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    />
  )
)
Button.displayName = "Button"

export { Button }
