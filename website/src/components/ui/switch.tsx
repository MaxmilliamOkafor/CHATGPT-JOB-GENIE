import * as React from "react";
import * as SwitchPrimitives from "@radix-ui/react-switch";

import { cn } from "@/lib/utils";

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, checked, defaultChecked, onCheckedChange, ...props }, ref) => {
  const [uncontrolledChecked, setUncontrolledChecked] = React.useState(defaultChecked === true);
  const isChecked = checked ?? uncontrolledChecked;
  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <SwitchPrimitives.Root
        className={cn(
          "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors data-[state=checked]:bg-primary data-[state=unchecked]:bg-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={(next) => {
          if (checked === undefined) setUncontrolledChecked(next);
          onCheckedChange?.(next);
        }}
        {...props}
        ref={ref}
      >
        <SwitchPrimitives.Thumb
          className="pointer-events-none block h-5 w-5 rounded-full bg-background shadow-lg ring-0 transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0"
        />
      </SwitchPrimitives.Root>
      <span className="text-xs font-medium text-muted-foreground" aria-hidden="true">
        {isChecked ? "On" : "Off"}
      </span>
    </span>
  );
});
Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch };
