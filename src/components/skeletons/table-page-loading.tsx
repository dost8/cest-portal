import {
  PageHeaderSkeleton,
  ToolbarSkeleton,
  DataTableSkeleton,
} from "@/components/skeletons/skeleton-primitives";

export function TablePageLoading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <ToolbarSkeleton />
      <DataTableSkeleton rows={10} columns={5} />
    </div>
  );
}
