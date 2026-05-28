/** Four ps Page Component */
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "4Ps Quarterly Report",
};

export default async function FourPsPage() {
  redirect("/quarterly-reports?tab=four-ps");
}
