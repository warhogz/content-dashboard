import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Inter_Tight } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { Topbar } from "@/components/topbar";
import { AccountProvider } from "@/components/account-context";
import { ACCOUNT_COOKIE } from "@/lib/account";

const sans = Inter_Tight({ subsets: ["latin", "cyrillic"], weight: ["400", "500", "600", "700"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: "NOBÉL · Контент",
  description: "Контент NOBÉL: рилс, карусели, план и реклама",
  robots: { index: false, follow: false, nocache: true }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#eceef0"
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const account = cookieStore.get(ACCOUNT_COOKIE)?.value === "mena" ? "mena" : "main";

  return (
    <html lang="ru" className={sans.variable}>
      <body>
        <AccountProvider initial={account}>
          <ToastProvider>
            <Topbar />
            {children}
          </ToastProvider>
        </AccountProvider>
      </body>
    </html>
  );
}
