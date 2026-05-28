import {
  FormSectionSkeleton,
  PageHeaderSkeleton,
} from "@/components/skeletons/skeleton-primitives";

export default function TrackLoading() {
  return (
    <div className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-6">
        <PageHeaderSkeleton />
        <FormSectionSkeleton fields={2} />
      </div>
    </div>
  );
}
