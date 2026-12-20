import type { Metadata, Viewport } from "next";
import { Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";

const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-devanagari",
});

export const metadata: Metadata = {
  title: "आय प्रमाण सहायक",
  description: "तहसील कर्मियों के लिए आय प्रमाण पत्र आवेदनों का कार्य-प्रवाह",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#11443f" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi" className={devanagari.variable}>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
