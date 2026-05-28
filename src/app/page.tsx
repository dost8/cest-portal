/**
 * Root Page (Index)
 *
 * Acts as a traffic controller:
 * - Redirects authenticated users to `/dashboard`
 * - Redirects guests to `/login`
 */
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Home",
};

export default async function RootPage() {
  const session = await auth();
  if (session) {
    redirect("/dashboard");
  }
  redirect("/login");
}
