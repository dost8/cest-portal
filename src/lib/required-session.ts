import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export const getRequiredSession = cache(async () => {
  const session = await auth();
  if (!session) {
    redirect("/login");
  }
  return session;
});
