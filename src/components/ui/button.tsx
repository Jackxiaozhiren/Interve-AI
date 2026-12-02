import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-colors duration-150 outline-none select-none focus-visible:border-[var(--interve-brand-accent)] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-[var(--interve-text-title)] text-white hover:bg-[#3A3630] active:bg-[#55504A]",
        // primary = the one emphasis color, used rarely (main action / selection).
        primary:
          "bg-[var(--interve-brand-accent)] text-white hover:bg-[#1B4B8F] active:bg-[#1B4B8F] disabled:bg-[var(--interve-bg-accent)] disabled:text-[var(--interve-text-disabled)]",
        text: "bg-transparent text-[var(--interve-brand-accent)] hover:bg-[var(--interve-bg-accent)] disabled:text-[var(--interve-text-disabled)]",
        outline:
          "bg-white text-[var(--interve-text-title)] border border-[var(--interve-border)] hover:bg-[var(--interve-bg-secondary)]",
        secondary:
          "bg-[var(--interve-bg-secondary)] text-[var(--interve-text-title)] border border-[var(--interve-border)] hover:bg-[var(--interve-bg-accent)]",
        ghost:
          "hover:bg-[var(--interve-bg-secondary)] text-[var(--interve-text-body)]",
        destructive:
          "bg-[var(--interve-danger-text)] text-white hover:bg-[#8E1B21]",
        link: "text-[var(--interve-brand-accent)] underline-offset-4 hover:underline",
        glass: "interve-glass-heavy text-[var(--interve-text-title)] hover:bg-[var(--interve-bg-secondary)]",
      },
      size: {
        default:
          "h-9 gap-1.5 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 rounded-[min(var(--radius-md),12px)] px-3 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 px-6 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4 text-base",
        icon: "size-9",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-8 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants }
