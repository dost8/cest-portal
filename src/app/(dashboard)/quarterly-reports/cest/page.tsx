/** Cest Page Component */
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "CEST Quarterly Report",
};

export default async function CestPage() {
  redirect("/quarterly-reports?tab=cest");
}
