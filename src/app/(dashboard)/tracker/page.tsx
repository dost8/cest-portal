/** Tracker Page Component */
import { redirect } from "next/navigation";

export const metadata = {
  title: "Tracker",
};

export default async function TrackerPage() {
  redirect("/logbook");
}
