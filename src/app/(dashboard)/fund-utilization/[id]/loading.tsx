import {
  BackButtonSkeleton,
  DataTableSkeleton,
  DetailSectionSkeleton,
  KpiGridSkeleton,
  PageHeaderSkeleton,
  TabsSkeleton,
} from "@/components/skeletons/skeleton-primitives";

export default function FundUtilizationDetailLoading() {
  return (
    <div className="space-y-6">
      <BackButtonSkeleton />
      <PageHeaderSkeleton />
      <KpiGridSkeleton count={4} />
      <TabsSkeleton tabs={3} />
      <DetailSectionSkeleton rows={6} />
      <DataTableSkeleton rows={6} columns={5} />
    </div>
  );
}
