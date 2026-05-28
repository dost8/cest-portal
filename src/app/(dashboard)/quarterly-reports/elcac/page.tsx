/** Elcac Page Component */
import { redirect } from "next/navigation";

export const metadata = {
  title: "ELCAC Quarterly Report",
};

export default async function ElcacPage() {
  redirect("/quarterly-reports?tab=elcac");
}
