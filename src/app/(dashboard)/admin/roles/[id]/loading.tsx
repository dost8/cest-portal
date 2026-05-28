import {
  BackButtonSkeleton,
  FormSectionSkeleton,
  PageHeaderSkeleton,
} from "@/components/skeletons/skeleton-primitives";
import { Skeleton } from "@/components/ui/skeleton";

export default function RoleDetailLoading() {
  return (
    <div className="space-y-6">
      <BackButtonSkeleton />
      <PageHeaderSkeleton />
      <FormSectionSkeleton fields={2} />
      <FormSectionSkeleton fields={8} />
      <div className="flex justify-end gap-3">
        <Skeleton className="h-10 w-24 rounded-md" />
        <Skeleton className="h-10 w-32 rounded-md" />
      </div>
    </div>
  );
}
