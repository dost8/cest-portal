"use client";

import { ReactNode, useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  Search,
  Filter,
  Download,
  Columns,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";
import { ResponsiveActionButtons } from "@/components/layout/responsive";

interface DataTableFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  onSearch?: (value: string) => void;
  showFilters: boolean;
  onToggleFilters: () => void;
  filterContent?: ReactNode;
  exportUrl?: string;
  visibleColumns?: Record<string, boolean>;
  onToggleColumn?: (column: string) => void;
  columnLabels?: Record<string, string>;
  searchPlaceholder?: string;
  children?: ReactNode;
  extraActions?: ReactNode;
  filterGridClassName?: string;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
}

export function DataTableFilters({
  search,
  onSearchChange,
  onSearch,
  showFilters,
  onToggleFilters,
  filterContent,
  exportUrl,
  visibleColumns,
  onToggleColumn,
  columnLabels,
  searchPlaceholder = "Search...",
  children,
  extraActions,
  filterGridClassName,
  hasActiveFilters = false,
  onClearFilters,
}: DataTableFiltersProps) {
  // Local input state — only syncs to parent on explicit Search action
  const [inputValue, setInputValue] = useState(search);

  // Sync local state when parent resets search externally (e.g. filter clear)
  useEffect(() => {
    setInputValue(search);
  }, [search]);

  const handleSearchSubmit = () => {
    onSearchChange(inputValue);
    onSearch?.(inputValue);
  };

  return (
    <Card>
      <CardContent className="p-2.5 sm:p-4">
        {/* Search + action buttons row */}
        <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={searchPlaceholder}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleSearchSubmit();
                }
              }}
              className="pl-9 w-full"
            />
          </div>
          <ResponsiveActionButtons className="lg:shrink-0">
            <Button onClick={handleSearchSubmit} className="w-full sm:w-auto">
              <Search className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Search</span>
              <span className="sm:hidden">Search</span>
            </Button>
            <Button
              variant="outline"
              onClick={onToggleFilters}
              className={cn(
                "w-full sm:w-auto",
                showFilters && "border-primary/40 bg-primary/5 text-primary",
              )}
            >
              <Filter className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Filters</span>
              <span className="sm:hidden">Filters</span>
            </Button>
            {exportUrl && (
              <Button variant="outline" asChild className="w-full sm:w-auto">
                <a href={exportUrl} download>
                  <Download className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Export</span>
                  <span className="sm:hidden">Export</span>
                </a>
              </Button>
            )}
            {children}
            {visibleColumns && onToggleColumn && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="w-full sm:w-10"
                  >
                    <Columns className="h-4 w-4" />
                    <span className="ml-2 sm:hidden">Columns</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {Object.entries(visibleColumns).map(([key, visible]) => (
                    <DropdownMenuCheckboxItem
                      key={key}
                      checked={visible}
                      onCheckedChange={() => onToggleColumn(key)}
                    >
                      {columnLabels?.[key] || key}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </ResponsiveActionButtons>
        </div>

        {extraActions && (
          <div className="mt-2 border-t pt-2.5 sm:mt-3 sm:pt-3">
            {extraActions}
          </div>
        )}

        {showFilters && filterContent && (
          <div className="mt-2 border-t pt-2.5 sm:mt-3 sm:pt-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-border/60 bg-muted/30 px-2.5 py-2 sm:mb-3 sm:gap-2 sm:px-3">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Filter options
                </p>
                <p className="text-xs text-muted-foreground">
                  Refine the list using the fields below.
                </p>
              </div>
              {onClearFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-2 bg-background"
                  onClick={onClearFilters}
                  disabled={!hasActiveFilters}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear filters
                </Button>
              )}
            </div>
            <div
              className={cn(
                "grid min-w-0 grid-cols-1 gap-2 sm:gap-3",
                filterGridClassName ??
                  "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
              )}
            >
              {filterContent}
              {onClearFilters && (
                <div className="flex items-end sm:hidden">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full gap-2 bg-background"
                    onClick={onClearFilters}
                    disabled={!hasActiveFilters}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Clear filters
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface FilterFieldProps {
  label: string;
  children: ReactNode;
  className?: string;
}

export function FilterField({ label, children, className }: FilterFieldProps) {
  return (
    <div
      className={cn(
        "space-y-1.5 rounded-lg border border-border/60 bg-background/80 p-2.5 shadow-sm sm:space-y-2 sm:p-3",
        className,
      )}
    >
      <Label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

interface DataTableCardProps {
  children: ReactNode;
  className?: string;
}

export function DataTableCard({ children, className }: DataTableCardProps) {
  return (
    <Card
      className={cn("w-full min-w-0 max-w-full overflow-hidden", className)}
    >
      <CardContent className="!p-0">{children}</CardContent>
    </Card>
  );
}

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalCount?: number;
  pageSize?: number;
  onPageSizeChange?: (pageSize: number) => void;
  availablePageSizes?: number[];
  recordName?: string;
}

export function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  totalCount,
  pageSize,
  onPageSizeChange,
  availablePageSizes = [10, 25, 50, 100],
  recordName = "entries",
}: PaginationProps) {
  if (totalPages <= 0) return null;

  const getPageNumbers = (): (number | "...")[] => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | "...")[] = [1];
    if (currentPage > 3) pages.push("...");
    for (
      let i = Math.max(2, currentPage - 1);
      i <= Math.min(totalPages - 1, currentPage + 1);
      i++
    ) {
      pages.push(i);
    }
    if (currentPage < totalPages - 2) pages.push("...");
    pages.push(totalPages);
    return pages;
  };

  return (
    <div className="flex flex-col gap-2 px-3 sm:px-4 py-3 border-t sm:flex-row sm:items-center sm:justify-between">
      {/* Mobile - Centered pagination controls */}
      <div className="flex flex-col items-center gap-2 sm:hidden">
        {/* Show entries selector */}
        {pageSize !== undefined && onPageSizeChange && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>Show</span>
            <Select
              value={pageSize.toString()}
              onValueChange={(value) => onPageSizeChange(parseInt(value))}
            >
              <SelectTrigger className="w-14 h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {availablePageSizes.map((size) => (
                  <SelectItem key={size} value={size.toString()}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span>entries</span>
          </div>
        )}

        {/* Page numbers */}
        <div className="flex items-center gap-1 justify-center">
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
            className="h-7 px-2 text-xs"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          {getPageNumbers().map((page, i) =>
            page === "..." ? (
              <span
                key={`ellipsis-${i}`}
                className="px-1 text-sm text-muted-foreground"
              >
                ...
              </span>
            ) : (
              <Button
                key={page}
                variant={page === currentPage ? "default" : "outline"}
                size="sm"
                className={cn("h-7 w-7 text-xs")}
                onClick={() => onPageChange(page as number)}
              >
                {page}
              </Button>
            ),
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(currentPage + 1)}
            className="h-7 px-2 text-xs"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Range display */}
        {totalCount !== undefined && pageSize && (
          <div className="text-xs text-muted-foreground">
            {totalCount === 0
              ? `Showing 0 ${recordName}`
              : `Showing ${(currentPage - 1) * pageSize + 1}-${Math.min(currentPage * pageSize, totalCount)} of ${totalCount} ${recordName}`}
          </div>
        )}
      </div>

      {/* Desktop - Three-section layout */}
      <div className="hidden sm:flex sm:items-center sm:gap-2">
        {pageSize !== undefined && onPageSizeChange && (
          <div className="flex items-center gap-1.5 text-xs sm:text-sm text-muted-foreground">
            <span>Show</span>
            <Select
              value={pageSize.toString()}
              onValueChange={(value) => onPageSizeChange(parseInt(value))}
            >
              <SelectTrigger className="w-14 h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {availablePageSizes.map((size) => (
                  <SelectItem key={size} value={size.toString()}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span>entries</span>
          </div>
        )}
      </div>

      <div className="hidden sm:flex sm:items-center sm:gap-1 sm:justify-center">
        <Button
          variant="outline"
          size="sm"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="h-7 px-2 sm:px-3 text-xs sm:text-sm"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline ml-1">Previous</span>
        </Button>
        {getPageNumbers().map((page, i) =>
          page === "..." ? (
            <span
              key={`ellipsis-${i}`}
              className="hidden sm:inline px-1 text-sm text-muted-foreground"
            >
              ...
            </span>
          ) : (
            <Button
              key={page}
              variant={page === currentPage ? "default" : "outline"}
              size="sm"
              className={cn(
                "h-7 w-7 text-xs",
                page !== currentPage && page !== 1 && page !== totalPages
                  ? "hidden sm:flex"
                  : "",
              )}
              onClick={() => onPageChange(page as number)}
            >
              {page}
            </Button>
          ),
        )}
        <Button
          variant="outline"
          size="sm"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="h-7 px-2 sm:px-3 text-xs sm:text-sm"
        >
          <span className="hidden sm:inline mr-1">Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="hidden sm:flex sm:items-center sm:gap-2 sm:justify-end">
        {totalCount !== undefined && pageSize ? (
          <div className="text-xs sm:text-sm text-muted-foreground">
            {totalCount === 0 ? (
              <span>Showing 0 {recordName}</span>
            ) : (
              <>
                <span className="hidden sm:inline">
                  Showing {(currentPage - 1) * pageSize + 1}-
                  {Math.min(currentPage * pageSize, totalCount)} of {totalCount}{" "}
                  {recordName}
                </span>
                <span className="sm:hidden">
                  Showing {Math.min(currentPage * pageSize, totalCount)} of{" "}
                  {totalCount} {recordName}
                </span>
              </>
            )}
          </div>
        ) : (
          <p className="text-xs sm:text-sm text-muted-foreground">
            Page {currentPage} of {totalPages}
          </p>
        )}
      </div>
    </div>
  );
}
