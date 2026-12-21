import type { Metadata } from "next";

// Four faces, each with one job: script for the mark, slab for the sign,
// Archivo for reading, Courier for anything the kitchen typed. Self-hosted
// through fontsource, so a build never depends on a font CDN.
import "@fontsource/pacifico/400.css";
import "@fontsource/alfa-slab-one/400.css";
import "@fontsource-variable/archivo/wght.css";
import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/700.css";
import "./globals.css";

import { AppHeader } from "@/components/app-header";
import { ToastProvider } from "@/components/ui/toast";

export const metadata: Metadata = {
  title: { default: "Pretty Print", template: "%s · Pretty Print" },
  description: "Send a model to the printers, and follow it until it is printed.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="plate flex min-h-screen flex-col bg-cream text-ink antialiased">
        <ToastProvider>
          <AppHeader />
          <div className="flex-1">{children}</div>
          <footer className="mx-auto w-full max-w-[1180px] px-[16px] pb-[22px] sm:px-[26px]">
            <p className="m-0 border-t-2 border-dashed border-rule pt-[10px] font-mono text-[11px] uppercase tracking-[0.08em] text-ink-3">
              Pretty Print · test mode, no sign-in yet
            </p>
          </footer>
        </ToastProvider>
      </body>
    </html>
  );
}
