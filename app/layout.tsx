import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import RegisterSW from "@/components/RegisterSW";

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-manrope",
});

export const metadata: Metadata = {
  title: "Aura",
  description: "Live trading dashboard for the DREA expert advisor",
  applicationName: "Aura",
  appleWebApp: { capable: true, title: "Aura", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0b",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={manrope.variable}>
      <body className="min-h-screen antialiased font-sans">
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
