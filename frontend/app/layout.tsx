import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { MainNav } from "@/components/layout/nav";

const inter = Inter({ subsets: ["latin"] });

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "FITNESS OS",
  description: "Personal fitness tracking operating system",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black",
    title: "FITNESS OS",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${inter.className} antialiased min-h-screen bg-black text-white flex flex-col md:flex-row`}
      >
        <MainNav />
        <main className="flex-1 pb-20 md:pb-0 h-screen overflow-y-auto">
          <div className="mx-auto max-w-4xl p-4 md:p-8">
            {children}
          </div>
        </main>
        <Script
          id="sw-register"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                if ("${process.env.NODE_ENV}" === "production") {
                  window.addEventListener('load', function() {
                    navigator.serviceWorker.register('/sw.js').then(function(registration) {
                      var apiUrl = "${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}";
                      var notifySw = function() {
                        var sw = registration.active || navigator.serviceWorker.controller;
                        if (sw) {
                          sw.postMessage({ type: 'SET_API_URL', apiUrl: apiUrl });
                        }
                      };
                      notifySw();
                      registration.onupdatefound = notifySw;
                    });
                  });
                } else {
                  navigator.serviceWorker.getRegistrations().then(function(registrations) {
                    for (var r of registrations) { r.unregister(); }
                  });
                }
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
