/** Edit Loading Component */
import {
  PageHeaderSkeleton,
  BackButtonSkeleton,
  FormSectionSkeleton,
} from "@/components/skeletons/skeleton-primitives";
import { Skeleton } from "@/components/ui/skeleton";

export default function EditProjectLoading() {
  return (
    <div className="space-y-6">
      <BackButtonSkeleton />
      <PageHeaderSkeleton />
      <FormSectionSkeleton fields={6} />
      <FormSectionSkeleton fields={4} />
      <FormSectionSkeleton fields={4} />
      <div className="flex justify-end gap-3">
        <Skeleton className="h-10 w-24 rounded-md" />
        <Skeleton className="h-10 w-32 rounded-md" />
      </div>
    </div>
  );
}
