import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
const styles = cva("button", {
  variants: {
    variant: {
      primary: "primary",
      outline: "outline",
      quiet: "quiet",
      danger: "danger",
    },
  },
  defaultVariants: { variant: "outline" },
});
export function Button({
  asChild,
  variant,
  className,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof styles> & { asChild?: boolean }) {
  const Component = asChild ? Slot : "button";
  return (
    <Component className={cn(styles({ variant }), className)} {...props} />
  );
}
