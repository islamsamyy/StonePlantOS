import type { ReactNode } from "react";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";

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

