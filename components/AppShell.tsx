"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  FolderOpen,
  ClipboardCheck,
  Settings,
  ShieldCheck,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { supabase } from "@/lib/api";

interface AppShellProps {
  children: React.ReactNode;
  isAdmin?: boolean;
}

const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard", icon: Home },
  { label: "My Files", href: "/files", icon: FolderOpen },
  { label: "Mock Tests", href: "/mock-test", icon: ClipboardCheck },
  { label: "Settings", href: "/settings", icon: Settings },
];

export default function AppShell({ children, isAdmin = false }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/");
  }

  const navLinks = isAdmin
    ? [...NAV_ITEMS, { label: "Admin", href: "/admin", icon: ShieldCheck }]
    : NAV_ITEMS;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between px-4 py-6">
      <div>
        {/* Brand Logo */}
        <Link
          href="/dashboard"
          onClick={() => setMobileOpen(false)}
          className="mb-8 flex items-center gap-2.5 px-2"
        >
          <svg className="h-9 w-9 shrink-0" viewBox="0 0 64 64" fill="none">
            <path d="M32 10L6 23L32 36L58 23L32 10Z" fill="url(#sbCap)" />
            <path
              d="M16 31V43C16 47 23 51 32 51C41 51 48 47 48 43V31L32 39L16 31Z"
              fill="#5B21B6"
            />
            <path
              d="M52 26V44"
              stroke="#7C3AED"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <circle cx="52" cy="46" r="3.5" fill="#7C3AED" />
            <defs>
              <linearGradient
                id="sbCap"
                x1="6"
                y1="10"
                x2="58"
                y2="36"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#9333EA" />
                <stop offset="1" stopColor="#4C1D95" />
              </linearGradient>
            </defs>
          </svg>
          <span className="text-2xl font-extrabold tracking-tight text-[#140d29]">
            Skill<span className="text-[#6d28d9]">Build</span>
          </span>
        </Link>

        {/* Nav Links */}
        <nav className="space-y-1.5">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname?.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-full px-4 py-3 text-sm font-semibold transition ${
                  active
                    ? "bg-gradient-to-r from-[#5b21b6] via-[#7c3aed] to-[#9333ea] text-white shadow-md shadow-purple-600/30"
                    : "text-slate-600 hover:bg-purple-50 hover:text-purple-800"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Sign Out */}
      <button
        type="button"
        onClick={handleSignOut}
        className="flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-red-50 hover:text-red-600"
      >
        <LogOut className="h-4 w-4 shrink-0" />
        <span>Sign Out</span>
      </button>
    </div>
  );

  return (
    <div className="relative flex min-h-screen bg-gradient-to-br from-[#f4f0ff] via-[#faf8ff] to-[#ede7ff] text-[#140d29]">
      {/* Subtle Top-Right & Bottom-Right Decorative Waves */}
      <svg
        className="pointer-events-none fixed right-0 top-0 h-44 w-72 opacity-65"
        viewBox="0 0 300 180"
        fill="none"
      >
        <path d="M300 0H40C95 85 185 135 300 155V0Z" fill="#DDD6FE" />
      </svg>
      <svg
        className="pointer-events-none fixed bottom-0 right-0 h-36 w-80 opacity-55"
        viewBox="0 0 320 150"
        fill="none"
      >
        <path d="M320 35C220 70 150 115 60 150H320V35Z" fill="#C4B5FD" />
      </svg>

      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-purple-100/90 bg-white/95 shadow-sm backdrop-blur lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 bg-white shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 rounded-full p-2 text-slate-500 hover:bg-purple-50"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="flex items-center justify-between border-b border-purple-100 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            className="rounded-xl p-2 text-purple-800 hover:bg-purple-50"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-lg font-extrabold text-[#140d29]">
            Skill<span className="text-[#6d28d9]">Build</span>
          </span>
          <div className="w-9" />
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-7 sm:px-8 lg:py-9">
          {children}
        </main>
      </div>
    </div>
  );
}