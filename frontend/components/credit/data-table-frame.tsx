"use client"
import * as React from "react"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { TableCell } from "@/components/ui/table"
import { cn } from "@/lib/utils"

interface DataTableFrameProps {
  children: React.ReactNode
  minWidthClassName?: string
  scrollClassName?: string
}

export const DataTableFrame = React.forwardRef<HTMLDivElement, DataTableFrameProps>(function DataTableFrame({
  children,
  minWidthClassName = "min-w-full",
  scrollClassName,
}, ref) {
  return (
    <div className="border border-dashed shadow-none rounded-lg overflow-hidden">
      <ScrollArea ref={ref} className={cn("w-full whitespace-nowrap", scrollClassName)}>
        <table className={cn("w-full caption-bottom text-sm", minWidthClassName)}>
          {children}
        </table>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  )
})

export function DataTableActionCell({
  children,
  highlighted,
  className,
}: {
  children: React.ReactNode
  highlighted?: boolean
  className?: string
}) {
  return (
    <TableCell
      className={cn(
        "sticky right-0 whitespace-nowrap text-center shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.1)] py-1 z-20",
        "bg-background after:absolute after:inset-0 after:z-[-1] after:content-[''] after:pointer-events-none after:transition-colors",
        highlighted
          ? "after:bg-yellow-50 dark:after:bg-yellow-900/20 group-hover:after:bg-yellow-100/50 dark:group-hover:after:bg-yellow-900/30"
          : "group-hover:after:bg-muted/50",
        className
      )}
    >
      {children}
    </TableCell>
  )
}

