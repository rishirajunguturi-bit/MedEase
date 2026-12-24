import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar';

export default function DashboardLayout() {
  const [sidebarExpanded, setSidebarExpanded] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-linen text-ink overflow-x-hidden">
      <Navbar
        expanded={sidebarExpanded}
        onExpandChange={setSidebarExpanded}
      />
      <div
        className={`flex-1 min-w-0 flex flex-col transition-[padding-left] duration-[250ms] ease-in-out ${
          sidebarExpanded ? 'lg:pl-[250px]' : 'lg:pl-[72px]'
        }`}
      >
        <main className="flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
