import { connection } from "next/server";

export default async function ScanLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();

  return children;
}
