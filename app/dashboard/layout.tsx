import type { ReactNode } from "react";
import type { Metadata } from "next";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";

export const metadata: Metadata = {
  title: {
    template: "%s | WireCut OS",
    default: "Multi-Wire Production Dashboard | WireCut OS",
  },
  description: "Real-time Operations & Multi-Wire Production ERP System",
};

export default function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-surface text-on-surface">
      <Sidebar />
      <Header />
      <div className="pl-[224px] pt-14 min-h-screen bg-surface">
        {children}
      </div>
    </div>
  );
}

