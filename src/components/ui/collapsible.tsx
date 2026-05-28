"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";

interface CollapsibleProps {
  children: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

interface CollapsibleTriggerProps {
  children: React.ReactNode;
  className?: string;
  asChild?: boolean;
  onClick?: () => void;
}

interface CollapsibleContentProps extends React.HTMLAttributes<HTMLDivElement> {
  "data-state"?: string;
}

const Collapsible = React.forwardRef<HTMLDivElement, CollapsibleProps>(
  ({ children, open, onOpenChange, className, ...props }, ref) => {
    const [internalOpen, setInternalOpen] = React.useState(open || false);
    const isOpen = open !== undefined ? open : internalOpen;

    const handleOpenChange = React.useCallback(
      (newOpen: boolean) => {
        if (onOpenChange) {
          onOpenChange(newOpen);
        } else {
          setInternalOpen(newOpen);
        }
      },
      [onOpenChange],
    );

    return (
      <div
        ref={ref}
        className={cn(className)}
        data-state={isOpen ? "open" : "closed"}
        {...props}
      >
        {React.Children.map(children, (child) => {
          if (React.isValidElement(child)) {
            if (child.type === CollapsibleTrigger) {
              return React.cloneElement(
                child as React.ReactElement<CollapsibleTriggerProps>,
                {
                  onClick: () => handleOpenChange(!isOpen),
                },
              );
            }
            if (child.type === CollapsibleContent) {
              return React.cloneElement(
                child as React.ReactElement<CollapsibleContentProps>,
                {
                  "data-state": isOpen ? "open" : "closed",
                  className: cn(child.props.className, !isOpen && "hidden"),
                },
              );
            }
          }
          return child;
        })}
      </div>
    );
  },
);
Collapsible.displayName = "Collapsible";

const CollapsibleTrigger = React.forwardRef<
  HTMLButtonElement,
  CollapsibleTriggerProps
>(({ children, className, asChild = false, onClick, ...props }, ref) => {
  const Comp = asChild ? "span" : "button";
  return (
    <Comp
      ref={ref}
      className={cn(
        "flex w-full items-center justify-between py-4 text-sm font-medium transition-all hover:underline",
        className,
      )}
      onClick={onClick}
      {...props}
    >
      {children}
      <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200" />
    </Comp>
  );
});
CollapsibleTrigger.displayName = "CollapsibleTrigger";

const CollapsibleContent = React.forwardRef<
  HTMLDivElement,
  CollapsibleContentProps
>(({ children, className, ...props }, ref) => {
  return (
    <div
      ref={ref}
      className={cn("overflow-hidden text-sm transition-all", className)}
      {...props}
    >
      <div className="pb-4 pt-0">{children}</div>
    </div>
  );
});
CollapsibleContent.displayName = "CollapsibleContent";

export { Collapsible, CollapsibleTrigger, CollapsibleContent };
