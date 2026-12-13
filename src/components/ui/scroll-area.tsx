"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

const ScrollArea = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, children, ...props }, ref) => {
  return (
    <div
      ref={ref}
      className={cn("relative overflow-auto", className)}
      {...props}
    >
      {children}
    </div>
  );
});
ScrollArea.displayName = "ScrollArea";

const ScrollBar = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { orientation?: "horizontal" | "vertical" }
>(({ className, orientation = "vertical", ...props }, ref) => {
  return (
    <div
      ref={ref}
      className={cn(
        "flex touch-none select-none transition-opacity",
        orientation === "vertical" ? "w-2 h-full" : "h-2 w-full",
        className
      )}
      {...props}
    >
      <div
        className={cn(
          "bg-muted rounded-full transition-opacity",
          orientation === "vertical" ? "w-full" : "h-full"
        )}
      />
    </div>
  );
});
ScrollBar.displayName = "ScrollBar";

export { ScrollArea, ScrollBar };