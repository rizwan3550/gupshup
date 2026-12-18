import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { PushSetup } from "@/components/PushSetup";
import { StatusBarSetup } from "@/components/StatusBarSetup";
import { IncomingCallListener } from "@/components/IncomingCallListener";
import { E2eeSetup } from "@/components/E2eeSetup";
import { LanguageProvider } from "@/lib/i18n/LanguageContext";
import { AccessibilityProvider } from "@/lib/a11y/AccessibilityContext";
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
        <LanguageProvider>
          <AccessibilityProvider>
            {children}
            <PushSetup />
            <StatusBarSetup />
            <IncomingCallListener />
            <E2eeSetup />
            <Toaster position="top-center" richColors theme="dark" />
          </AccessibilityProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
