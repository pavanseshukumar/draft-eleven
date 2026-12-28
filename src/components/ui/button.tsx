import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";

const button = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-[background-color,opacity,scale] duration-150 select-none active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-[1.15em] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        /** The next thing to do. One per screen. */
        solid: "bg-ink text-white hover:bg-ink/90",
        /** On the tint. */
        white: "bg-white text-ink hover:bg-white/75",
        /** On the white sheet. */
        soft: "bg-mist text-ink hover:bg-tint",
        danger: "bg-bad text-white hover:bg-bad/90",
      },
      size: {
        md: "h-12 px-5 text-base",
        lg: "h-14 w-full px-6 text-lg sm:w-auto sm:min-w-56",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "solid", size: "md" },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  type = "button",
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof button> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(button({ variant, size }), className)} {...(asChild ? {} : { type })} {...props} />;
}
