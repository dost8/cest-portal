/**
 * Root Layout
 *
 * The top-level layout for the entire application.
 * - Sets global HTML/Body structure
 * - Applies global fonts (Geist/Inter)
 * - Initializes global providers (Theme, Auth, Toast)
 * - Configures metadata
 */
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { headers } from "next/headers";
import "./globals.css";
import { Providers } from "@/components/providers";

const inter = localFont({
  src: "./fonts/GeistVF.woff",
  display: "swap",
  variable: "--font-inter",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "white" },
    { media: "(prefers-color-scheme: dark)", color: "black" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.AUTH_URL || "http://localhost:3000"),
  title: {
    default: "CEST Monitoring Portal",
    template: "%s | CEST Monitoring Portal",
  },
  description:
    "CEST Project Monitoring and Evaluation Portal for DOST Region VIII",
  openGraph: {
    // Open Graph metadata for social sharing
    type: "website",
    locale: "en_PH",
    url: "/",
    title: "CEST Monitoring Portal | DOST Region VIII",
    description:
      "CEST Project Monitoring and Evaluation Portal for DOST Region VIII",
    siteName: "CEST Portal",
    images: [
      {
        url: "/logo_cover.png",
        width: 1200,
        height: 630,
        alt: "CEST Portal Cover",
      },
    ],
  },
  twitter: {
    // Twitter card metadata
    card: "summary_large_image",
    title: "CEST Monitoring Portal | DOST Region VIII",
    description:
      "CEST Project Monitoring and Evaluation Portal for DOST Region VIII",
    images: ["/logo_cover.png"],
    creator: "@dost8",
  },
  icons: {
    icon: "/cest_logo.png",
    shortcut: "/cest_logo.png",
    apple: "/cest_logo.png",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get("x-nonce");

  return (
    // Sets root language and suppresses hydration warnings
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
      </head>
      <body
        suppressHydrationWarning
        className={`${inter.variable} font-sans antialiased`}
      >
        <Providers nonce={nonce}>{children}</Providers>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
