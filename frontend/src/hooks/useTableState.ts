import { useMemo, useState } from 'react';

export type SortDirection = 'asc' | 'desc';

export interface UseTableStateOptions<T> {
  items: T[];
  initialSortKey?: keyof T;
  initialSortDir?: SortDirection;
  pageSize?: number;
  searchPredicate?: (item: T, query: string) => boolean;
}

export function useTableState<T extends Record<string, unknown> | object>({
  items,
  initialSortKey,
  initialSortDir = 'desc',
  pageSize = 8,
  searchPredicate,
}: UseTableStateOptions<T>) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<keyof T | undefined>(initialSortKey);
  const [sortDir, setSortDir] = useState<SortDirection>(initialSortDir);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    if (searchPredicate) return items.filter((item) => searchPredicate(item, q));
    return items.filter((item) =>
      Object.values(item as Record<string, unknown>).some((v) =>
        String(v ?? '')
          .toLowerCase()
          .includes(q)
      )
    );
  }, [items, search, searchPredicate]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const copy = [...filtered];
    copy.sort((a, b) => {
      const va = (a as Record<string, unknown>)[String(sortKey)];
      const vb = (b as Record<string, unknown>)[String(sortKey)];
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortDir === 'asc' ? va - vb : vb - va;
      }
      const sa = String(va ?? '');
      const sb = String(vb ?? '');
      return sortDir === 'asc' ? sa.localeCompare(sb) : sb.localeCompare(sa);
    });
    return copy;
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paged = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [sorted, safePage, pageSize]);

  const toggleSort = (key: keyof T) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
    setPage(1);
  };

  const updateSearch = (next: string) => {
    setSearch(next);
    setPage(1);
  };

  return {
    search,
    setSearch: updateSearch,
    sortKey,
    sortDir,
    toggleSort,
    page: safePage,
    setPage,
    totalPages,
    totalItems: sorted.length,
    pagedItems: paged,
    filteredItems: sorted,
  };
}
