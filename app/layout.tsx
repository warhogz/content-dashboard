import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Inter } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { Topbar } from "@/components/topbar";
import { AccountProvider } from "@/components/account-context";
import { ACCOUNT_COOKIE } from "@/lib/account";
import { Atmosphere } from "@/components/atmosphere";
import { TimeZoneSync } from "@/components/time-zone-sync";
import { serverTimeZone } from "@/lib/time.server";

const sans = Inter({ subsets: ["latin", "cyrillic"], axes: ["opsz"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: "NOBÉL · Контент",
  description: "Контент NOBÉL: рилс, карусели, план и реклама",
  robots: { index: false, follow: false, nocache: true }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#efedea"
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const account = cookieStore.get(ACCOUNT_COOKIE)?.value === "mena" ? "mena" : "main";
  const zone = await serverTimeZone();

  return (
    <html lang="ru" className={sans.variable}>
      <body>
        <TimeZoneSync zone={zone} />
        <AccountProvider initial={account}>
          <ToastProvider>
            <Atmosphere />
            <Topbar />
            {children}
          </ToastProvider>
        </AccountProvider>
      </body>
    </html>
  );
}
