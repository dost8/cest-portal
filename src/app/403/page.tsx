import Link from "next/link";
import { Button } from "@/components/ui/button";
import { connection } from "next/server";

export const metadata = {
  title: "Access Denied",
};

export default async function ForbiddenPage() {
  await connection();

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md text-center">
        <h1 className="text-6xl font-bold tracking-tight text-foreground">
          403
        </h1>
        <p className="mt-4 text-xl font-semibold text-foreground">
          Access denied
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          You do not have permission to view this page.
        </p>

        <div className="mt-6 flex justify-center gap-3">
          <Button asChild>
            <Link href="/">Go home</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard">Dashboard</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
