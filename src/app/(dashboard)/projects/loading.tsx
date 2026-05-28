/** Projects Loading Component */
import {
  PageHeaderSkeleton,
  KpiGridSkeleton,
  ToolbarSkeleton,
  DataTableSkeleton,
} from "@/components/skeletons/skeleton-primitives";

export default function ProjectsLoading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <KpiGridSkeleton count={4} />
      <ToolbarSkeleton />
      <DataTableSkeleton rows={10} columns={5} />
    </div>
  );
}
