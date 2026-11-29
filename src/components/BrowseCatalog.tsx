import { Search, SlidersHorizontal, ArrowUpRight, RotateCcw } from 'lucide-react';
import {
  ITEM_CATEGORIES,
  formatDisplayDate,
  type ItemFilterOptions,
  type PortalItem,
} from '../shared/portalLogic';
import { ItemVisual } from './ItemVisual';

interface BrowseCatalogProps {
  items: PortalItem[];
  totalCount: number;
  loading: boolean;
  error: string | null;
  filters: ItemFilterOptions;
  onFiltersChange: (next: ItemFilterOptions) => void;
  onSelectItem: (item: PortalItem) => void;
  onGoToReport: () => void;
}

export function BrowseCatalog({
  items,
  totalCount,
  loading,
  error,
  filters,
  onFiltersChange,
  onSelectItem,
  onGoToReport,
}: BrowseCatalogProps) {
  const hasActiveFilters =
    Boolean(filters.keyword?.trim()) ||
    (filters.type && filters.type !== 'all') ||
    (filters.category && filters.category !== 'all') ||
    (filters.status && filters.status !== 'all') ||
    filters.sortBy === 'oldest';

  const resetFilters = () => {
    onFiltersChange({
      keyword: '',
      type: 'all',
      category: 'all',
      status: 'all',
      sortBy: 'newest',
    });
  };

  const activeLostCount = items.filter((i) => i.type === 'lost' && i.status === 'active').length;
  const activeFoundCount = items.filter((i) => i.type === 'found' && i.status === 'active').length;

  return (
    <div className="space-y-10">
      {/* Hero Split Section */}
      <section className="grid grid-cols-1 gap-6 lg:gap-8 lg:grid-cols-12 lg:items-stretch">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7 lg:p-10">
          <div className="space-y-4 sm:space-y-5">
            <p className="text-xs font-medium tracking-wide text-slate-500">
              Sai University · School of Computing &amp; Data Science
            </p>
            <h1
              className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              Campus Lost &amp; Found Recovery Portal
            </h1>
            <p className="max-w-xl text-sm sm:text-base leading-relaxed text-slate-600">
              Report misplaced belongings, search verified campus finds by category and date, and
              submit ownership claims directly through university recovery workflows.
            </p>
          </div>

          <div className="mt-6 sm:mt-8 flex flex-wrap items-center gap-3 pt-5 sm:pt-6 border-t border-slate-100">
            <button
              type="button"
              onClick={onGoToReport}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
            >
              Report Lost or Found Item
              <ArrowUpRight className="h-4 w-4" />
            </button>
            <a
              href="#campus-listings"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Browse Recent Listings
            </a>
          </div>
        </div>

        <div className="relative min-h-[220px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 lg:col-span-5">
          <img
            src={`${import.meta.env.BASE_URL}src/assets/images/campus_hero_desk_1795888452545.jpg`}
            alt="Sai University sunlit campus student commons atrium"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6 text-white">
            <p className="text-xs font-medium text-slate-200">Campus Recovery Ledger</p>
            <div className="mt-2 grid grid-cols-3 gap-4 border-t border-white/20 pt-3">
              <div>
                <p className="font-mono text-xl font-medium tabular-nums">{totalCount}</p>
                <p className="text-xs text-slate-300">Total Reports</p>
              </div>
              <div>
                <p className="font-mono text-xl font-medium tabular-nums">{activeFoundCount}</p>
                <p className="text-xs text-slate-300">Active Finds</p>
              </div>
              <div>
                <p className="font-mono text-xl font-medium tabular-nums">{activeLostCount}</p>
                <p className="text-xs text-slate-300">Open Lost</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <section id="campus-listings" className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 min-w-[220px]">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={filters.keyword ?? ''}
                onChange={(e) =>
                  onFiltersChange({ ...filters, keyword: e.target.value })
                }
                aria-label="Search lost and found items"
                placeholder="Search item name, brand, or description..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
              />
            </div>

            <div
              role="group"
              aria-label="Filter by listing type"
              className="inline-flex items-center rounded-lg bg-slate-100 p-1 shrink-0"
            >
              {(['all', 'lost', 'found'] as const).map((typeOpt) => {
                const active = (filters.type ?? 'all') === typeOpt;
                const label =
                  typeOpt === 'all' ? 'All Items' : typeOpt === 'lost' ? 'Lost' : 'Found';
                return (
                  <button
                    key={typeOpt}
                    type="button"
                    onClick={() => onFiltersChange({ ...filters, type: typeOpt })}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="filter-category"
                className="block text-xs font-medium text-slate-500 mb-1"
              >
                Category
              </label>
              <select
                id="filter-category"
                value={filters.category ?? 'all'}
                onChange={(e) =>
                  onFiltersChange({ ...filters, category: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-700 focus:outline-none"
              >
                <option value="all">All Categories</option>
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-status"
                className="block text-xs font-medium text-slate-500 mb-1"
              >
                Recovery Status
              </label>
              <select
                id="filter-status"
                value={filters.status ?? 'all'}
                onChange={(e) =>
                  onFiltersChange({
                    ...filters,
                    status: e.target.value as ItemFilterOptions['status'],
                  })
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-700 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="claimed">Claimed</option>
                <option value="returned">Returned</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-sort"
                className="block text-xs font-medium text-slate-500 mb-1"
              >
                Sort by Date
              </label>
              <select
                id="filter-sort"
                value={filters.sortBy ?? 'newest'}
                onChange={(e) =>
                  onFiltersChange({
                    ...filters,
                    sortBy: e.target.value === 'oldest' ? 'oldest' : 'newest',
                  })
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-700 focus:outline-none"
              >
                <option value="newest">Newest Reported First</option>
                <option value="oldest">Oldest Reported First</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Recently Reported Items
            </h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              ({items.length} shown)
            </span>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filters
            </button>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        {loading && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-200" />
                <div className="space-y-3 p-5">
                  <div className="h-3 w-28 rounded bg-slate-200" />
                  <div className="h-5 w-4/5 rounded bg-slate-200" />
                  <div className="h-4 w-full rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
            <p className="font-display text-lg font-semibold text-slate-900">
              No campus items match these filters
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
              Try clearing your keyword or category filter, or submit a new lost or found report to
              notify the campus community.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Reset Filters
                </button>
              )}
              <button
                type="button"
                onClick={onGoToReport}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Report New Item
              </button>
            </div>
          </div>
        )}

        {!loading && items.length > 0 && (
          <div
            data-testid="items-grid"
            className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
          >
            {items.map((item) => {
              const typeColor =
                item.type === 'found' ? 'text-emerald-700' : 'text-red-700';
              const statusLabel =
                item.status.charAt(0).toUpperCase() + item.status.slice(1);

              return (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:border-slate-300"
                >
                  <ItemVisual
                    imageUrl={item.imageUrl}
                    title={item.title}
                    category={item.category}
                    type={item.type}
                  />

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                        <span className={typeColor}>
                          {item.type === 'found' ? 'Found Item' : 'Lost Item'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>Status: {statusLabel}</span>
                      </div>

                      <h3 className="mt-2 font-display text-base font-semibold leading-snug text-slate-900">
                        {item.title}
                      </h3>

                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                      <div className="min-w-0 text-xs text-slate-500">
                        <span className="truncate block font-medium text-slate-700">
                          {item.reporterName}
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatDisplayDate(item.eventDate)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectItem(item)}
                        aria-label={`View and claim ${item.title}`}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-blue-700 hover:border-blue-700 hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
