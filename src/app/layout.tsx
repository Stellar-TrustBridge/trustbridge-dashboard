import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { cookies } from "next/headers";

import { Providers } from "@/components/Providers";
import { getActiveLocale } from "@/lib/locale";

import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: {
    default: "TrustBridge Dashboard",
    template: "%s | TrustBridge",
  },
  description:
    "Register your Stellar address for TrustBridge Wave payouts. Maintainers track contributor readiness across GitHub and Stellar.",
  keywords: [
    "TrustBridge",
    "Stellar",
    "USDC",
    "open source",
    "contributor payouts",
    "GitHub",
  ],
  openGraph: {
    title: "TrustBridge Dashboard",
    description:
      "GitHub → Stellar address mapping with live trustline validation for Wave payouts.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = getActiveLocale(cookies().get("NEXT_LOCALE")?.value);

  return (
    <html lang={locale} suppressHydrationWarning>
      <body className={`${inter.variable} font-sans min-h-screen`}>
        <a
          href="#main-content"
          className="sr-only z-[100] rounded-md bg-background px-4 py-2 text-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
