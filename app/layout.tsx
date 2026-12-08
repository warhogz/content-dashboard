import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Cormorant_Garamond, Nunito_Sans } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { Topbar } from "@/components/topbar";
import { AccountProvider } from "@/components/account-context";
import { ACCOUNT_COOKIE } from "@/lib/account";

const sans = Nunito_Sans({ subsets: ["latin", "cyrillic"], variable: "--font-sans", display: "swap" });
const display = Cormorant_Garamond({ subsets: ["latin", "cyrillic"], weight: ["500", "600"], variable: "--font-display", display: "swap" });

export const metadata: Metadata = {
  title: "NOBÉL · Контент",
  description: "Контент NOBÉL: рилс, карусели, план и реклама",
  robots: { index: false, follow: false, nocache: true }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f4f0ea"
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const account = cookieStore.get(ACCOUNT_COOKIE)?.value === "mena" ? "mena" : "main";

  return (
    <html lang="ru" className={`${sans.variable} ${display.variable}`}>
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
