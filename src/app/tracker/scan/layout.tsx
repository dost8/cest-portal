import { connection } from "next/server";

export const metadata = {
  title: "Tracker Scan",
};

export default async function TrackerScanLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();

  return children;
}
