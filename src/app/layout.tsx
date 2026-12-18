import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";
import SiteFooter from "@/components/SiteFooter";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Let's Sesh",
  description: "The strain journal social space for adults 21 and over.",
  robots: { index: false, follow: false }, // hidden from search engines until launch
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={poppins.variable}>
      <body>
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
