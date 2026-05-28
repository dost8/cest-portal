/** Epahp Page Component */
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "EPAHP Quarterly Report",
};

export default async function EpahpPage() {
  redirect("/quarterly-reports?tab=epahp");
}
