import {
  FormSectionSkeleton,
  PageHeaderSkeleton,
} from "@/components/skeletons/skeleton-primitives";

export default function TrackerScanLoading() {
  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-md space-y-6">
        <PageHeaderSkeleton />
        <FormSectionSkeleton fields={5} />
      </div>
    </div>
  );
}
