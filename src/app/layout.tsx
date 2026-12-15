import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { PushSetup } from "@/components/PushSetup";
import "./globals.css";

export const metadata: Metadata = {
  title: "GupShup",
  description: "Village and committee chat for Dhab Pari",
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/favicon-32.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#111b21",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen">
        {children}
        <PushSetup />
        <Toaster position="top-center" richColors theme="dark" />
      </body>
    </html>
  );
}
