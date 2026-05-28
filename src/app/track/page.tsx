import { TrackSearchClient } from "@/components/tracker/track-search-client";
import { auth } from "@/lib/auth";

export const metadata = {
  title: "Document Tracking",
};

export default async function TrackSearchPage() {
  const session = await auth();

  return (
    <TrackSearchClient
      backHref={session ? "/logbook" : "/login"}
      backLabel={session ? "Back to E-Logbook" : "Back to Login"}
    />
  );
}
