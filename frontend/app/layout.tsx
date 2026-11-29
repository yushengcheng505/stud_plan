import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { translate } from "./messages";
import { themeBootstrap } from "./preferences-config";
import { PreferencesProvider } from "./preferences";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: translate("ru", "pageTitle"),
  description: translate("ru", "pageDescription"),
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head><script dangerouslySetInnerHTML={{ __html: themeBootstrap }} /></head>
      <body className="flex min-h-full flex-col"><PreferencesProvider>{children}</PreferencesProvider></body>
    </html>
  );
}
