import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const premiumButtonVariants = cva(
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
    {
        variants: {
            variant: {
                primary:
                    'bg-primary text-primary-foreground hover:bg-primary/90 shadow-none',
                secondary:
                    'bg-accent text-accent-foreground border border-primary/25 hover:bg-primary hover:text-primary-foreground shadow-none',
                ghost:
                    'text-foreground/85 hover:bg-accent hover:text-accent-foreground',
                outline:
                    'border border-border bg-card text-foreground hover:bg-accent hover:text-accent-foreground hover:border-primary/30 shadow-none',
            },
            size: {
                default: 'h-9 px-4 py-2 text-xs',
                sm: 'h-8 px-3 py-1.5 text-xs',
                lg: 'h-10 px-6 py-2.5 text-sm',
                xl: 'h-11 px-8 py-3 text-sm',
                icon: 'h-9 w-9',
            },
        },
        defaultVariants: {
            variant: 'primary',
            size: 'default',
        },
    }
)

export interface PremiumButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof premiumButtonVariants> {
    asChild?: boolean
}

const PremiumButton = React.forwardRef<HTMLButtonElement, PremiumButtonProps>(
    ({ className, variant, size, asChild = false, ...props }, ref) => {
        const Comp = asChild ? Slot : 'button'
        return (
            <Comp
                className={cn(premiumButtonVariants({ variant, size, className }))}
                ref={ref}
                {...props}
            />
        )
    }
)
PremiumButton.displayName = 'PremiumButton'

export { PremiumButton, premiumButtonVariants }
