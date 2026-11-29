import { useCallback, useEffect, useState } from 'react';
import { fetchItems, fetchNotifications, type AuthResponse, type AuthUser } from './api/client';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { BrowseCatalog } from './components/BrowseCatalog';
import { ItemDetailModal } from './components/ItemDetailModal';
import { Navbar, type ActiveView } from './components/Navbar';
import { ReportItemForm } from './components/ReportItemForm';
import { UserDashboard } from './components/UserDashboard';
import type { ItemFilterOptions, PortalItem } from './shared/portalLogic';

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('browse');
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [allItems, setAllItems] = useState<PortalItem[]>([]);
  const [filteredItems, setFilteredItems] = useState<PortalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<ItemFilterOptions>({
    keyword: '',
    type: 'all',
    category: 'all',
    status: 'all',
    sortBy: 'newest',
  });

  const [selectedItem, setSelectedItem] = useState<PortalItem | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allRes, filteredRes] = await Promise.all([
        fetchItems({}),
        fetchItems(filters),
      ]);
      setAllItems(allRes.items);
      setFilteredItems(filteredRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch campus listings.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (!authToken) {
      setUnreadNotifications(0);
      return;
    }
    fetchNotifications(authToken)
      .then((res) => {
        setUnreadNotifications(res.notifications.filter((n) => !n.isRead).length);
      })
      .catch(() => {
        // non-blocking
      });
  }, [authToken]);

  const handleAuthenticated = (auth: AuthResponse) => {
    setAuthToken(auth.token);
    setCurrentUser(auth.user);
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setUnreadNotifications(0);
    if (activeView === 'admin' || activeView === 'dashboard') {
      setActiveView('browse');
    }
  };

  const handleItemCreated = (newItem: PortalItem) => {
    setAllItems((prev) => [newItem, ...prev]);
    loadCatalog();
    setSelectedItem(newItem);
    setActiveView('browse');
  };

  const handleItemUpdated = (updated: PortalItem) => {
    setSelectedItem(updated);
    loadCatalog();
  };

  const handleItemDeleted = (deletedId: number) => {
    setAllItems((prev) => prev.filter((i) => i.id !== deletedId));
    setFilteredItems((prev) => prev.filter((i) => i.id !== deletedId));
    setSelectedItem(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        activeView={activeView}
        onNavigate={setActiveView}
        user={currentUser}
        unreadNotifications={unreadNotifications}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {activeView === 'browse' && (
          <BrowseCatalog
            items={filteredItems}
            totalCount={allItems.length}
            loading={loading}
            error={error}
            filters={filters}
            onFiltersChange={setFilters}
            onSelectItem={setSelectedItem}
            onGoToReport={() => setActiveView('report')}
          />
        )}

        {activeView === 'report' && (
          <ReportItemForm
            token={authToken}
            user={currentUser}
            existingItems={allItems}
            onOpenAuth={() => setAuthModalOpen(true)}
            onItemCreated={handleItemCreated}
            onInspectExistingItem={(item) => setSelectedItem(item)}
          />
        )}

        {activeView === 'dashboard' && (
          <UserDashboard
            token={authToken}
            user={currentUser}
            onOpenAuth={() => setAuthModalOpen(true)}
            onSelectItem={setSelectedItem}
            onGoToReport={() => setActiveView('report')}
            onCatalogMutated={loadCatalog}
            onNotificationsChange={setUnreadNotifications}
          />
        )}

        {activeView === 'admin' && (
          <AdminDashboard
            token={authToken}
            user={currentUser}
            onAdminAuthenticated={handleAuthenticated}
            onCatalogMutated={loadCatalog}
            onSelectItem={setSelectedItem}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>
            Sai University · School of Computing &amp; Data Science · Campus Lost &amp; Found
            Portal
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a
              href={`${import.meta.env.BASE_URL}project_report.html?edit=1`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-blue-700 hover:text-blue-900 underline"
            >
              Edit Report Online
            </a>
            <a
              href={`${import.meta.env.BASE_URL}BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.pdf`}
              download="BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.pdf"
              className="font-medium text-emerald-700 hover:text-emerald-900 underline"
            >
              Download PDF
            </a>
            <a
              href="/api/report/word"
              download="BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.doc"
              className="font-medium text-purple-700 hover:text-purple-900 underline"
            >
              Export Word (.doc)
            </a>
            <a
              href={`${import.meta.env.BASE_URL}project_report.html`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-900"
            >
              View Report (HTML)
            </a>
            <button
              type="button"
              onClick={() => setActiveView('browse')}
              className="hover:text-slate-900"
            >
              Browse Items
            </button>
            <button
              type="button"
              onClick={() => setActiveView('report')}
              className="hover:text-slate-900"
            >
              Report Item
            </button>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className="hover:text-slate-900"
            >
              Admin Console
            </button>
          </div>
        </div>
      </footer>

      {authModalOpen && (
        <AuthModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleAuthenticated}
          onSwitchToAdmin={() => setActiveView('admin')}
        />
      )}

      <ItemDetailModal
        item={selectedItem}
        token={authToken}
        user={currentUser}
        onClose={() => setSelectedItem(null)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onItemUpdated={handleItemUpdated}
        onItemDeleted={handleItemDeleted}
        onClaimSubmitted={loadCatalog}
      />
    </div>
  );
}
