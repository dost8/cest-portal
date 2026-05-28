import {
  BackButtonSkeleton,
  FormSectionSkeleton,
  PageHeaderSkeleton,
} from "@/components/skeletons/skeleton-primitives";

export default function QrScanLoading() {
  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="mx-auto max-w-md space-y-4 pt-4">
        <BackButtonSkeleton />
        <PageHeaderSkeleton />
        <FormSectionSkeleton fields={1} />
        <FormSectionSkeleton fields={4} />
      </div>
    </div>
  );
}
