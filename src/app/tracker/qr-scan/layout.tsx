import { connection } from "next/server";

export const metadata = {
  title: "QR Scan",
};

export default async function TrackerQrScanLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();

  return children;
}
