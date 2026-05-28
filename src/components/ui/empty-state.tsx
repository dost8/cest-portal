import { InboxIcon } from "lucide-react";
import { TableRow, TableCell } from "@/components/ui/table";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  title?: string;
  description?: string;
  className?: string;
}

/**
 * Standalone empty state – use inside Cards, chart wrappers, or any block-level container.
 */
export function EmptyState({
  title = "No data available",
  description = "There are no records to display for this chart.",
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center py-14 text-center select-none",
        className,
      )}
    >
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted mb-4">
        <InboxIcon className="h-8 w-8 text-muted-foreground/60" />
      </div>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground max-w-xs">
        {description}
      </p>
    </div>
  );
}

interface TableEmptyStateProps {
  /** Number of columns to span */
  colSpan: number;
  title?: string;
  description?: string;
}

/**
 * Table empty state – renders a full-width TableRow with the EmptyState inside.
 * Drop this directly inside a <TableBody> when your data array is empty.
 */
export function TableEmptyState({
  colSpan,
  title = "No data available",
  description = "There are no records to display for this table.",
}: TableEmptyStateProps) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan} className="p-0 border-0 w-full text-center">
        <EmptyState
          title={title}
          description={description}
          className="w-full"
        />
      </TableCell>
    </TableRow>
  );
}
