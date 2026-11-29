import { useState } from 'react';
import { Edit3, FileText, Menu, X } from 'lucide-react';
import type { AuthUser } from '../api/client';

export type ActiveView = 'browse' | 'report' | 'dashboard' | 'admin';

interface NavbarProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  user: AuthUser | null;
  unreadNotifications: number;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export function Navbar({
  activeView,
  onNavigate,
  user,
  unreadNotifications,
  onOpenAuth,
  onLogout,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: 'browse', label: 'Browse Items' },
    { id: 'report', label: 'Report Item' },
    { id: 'dashboard', label: 'My Dashboard' },
    { id: 'admin', label: 'Admin Console' },
  ];

  const handleNav = (view: ActiveView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2.5 sm:gap-6 px-4 py-3 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => handleNav('browse')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-blue-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
        >
          Sai University Portal
        </button>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 pb-0.5 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                  isActive
                    ? 'border-blue-700 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
                {item.id === 'dashboard' && unreadNotifications > 0 && (
                  <span className="sr-only"> ({unreadNotifications} unread)</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <a
            href={`${import.meta.env.BASE_URL}project_report.html?edit=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            title="Edit Report text, insert screenshots, and update PDF online"
          >
            <Edit3 className="h-3.5 w-3.5 text-blue-700" />
            <span className="hidden sm:inline">Edit Report</span>
            <span className="sm:hidden">Edit</span>
          </a>

          <a
            href={`${import.meta.env.BASE_URL}BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.pdf`}
            download="BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.pdf"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            title="Download complete B.Tech 3rd Sem Project Report PDF"
          >
            <FileText className="h-3.5 w-3.5 text-emerald-700" />
            <span className="hidden lg:inline">PDF</span>
            <span className="lg:hidden">PDF</span>
          </a>

          {user ? (
            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
            >
              Sign Out · {user.role === 'admin' ? 'Admin' : user.name.split(' ')[0]}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex md:hidden items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 min-h-[40px] min-w-[40px]"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-slate-200 bg-white px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {navItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`w-full text-left rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <a
              href={`${import.meta.env.BASE_URL}project_report.html?edit=1`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 flex items-center gap-2 rounded-lg bg-blue-50 border border-blue-200 px-3 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-100 transition-colors"
            >
              <Edit3 className="h-4 w-4 text-blue-700" />
              <span>Edit Project Report (Online Editor)</span>
            </a>
            <a
              href={`${import.meta.env.BASE_URL}BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.pdf`}
              download="BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.pdf"
              className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
            >
              <FileText className="h-4 w-4 text-emerald-700" />
              <span>Download Project Report (PDF)</span>
            </a>
            <a
              href="/api/report/word"
              download="BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.doc"
              className="flex items-center gap-2 rounded-lg bg-purple-50 border border-purple-200 px-3 py-2.5 text-sm font-semibold text-purple-800 hover:bg-purple-100 transition-colors"
            >
              <FileText className="h-4 w-4 text-purple-700" />
              <span>Export as Word Document (.doc)</span>
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
