import CapacitorAuthBridge from "../components/CapacitorAuthBridge";
import ServerWakeupBanner from "@/components/ServerWakeupBanner";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "SkillBuild",
  description: "AI-powered R23 B.Tech study notes, practice quizzes, and guided tutor",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><ServerWakeupBanner />
        {children}        <CapacitorAuthBridge />
      </body>
    </html>
  );
}
