import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "NutriScan AI - Smart Food Scanner",
  description: "Instantly identify foods and get nutritional information using AI-powered scanning technology. Scan fresh foods or barcodes for accurate nutrition data.",
  keywords: ["food scanner", "nutrition tracker", "calorie counter", "AI food recognition", "barcode scanner"],
  authors: [{ name: "NutriScan AI" }],
  creator: "NutriScan AI",
  openGraph: {
    type: "website",
    title: "NutriScan AI - Smart Food Scanner",
    description: "Instantly identify foods and get nutritional information using AI-powered scanning technology.",
    siteName: "NutriScan AI",
  },
  twitter: {
    card: "summary_large_image",
    title: "NutriScan AI - Smart Food Scanner",
    description: "AI-powered food recognition and nutrition tracking",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "NutriScan AI",
  },
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0a0a0c",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`dark ${inter.variable}`}>
      <body className={`${inter.className} antialiased`}>
        {children}
      </body>
    </html>
  );
}
