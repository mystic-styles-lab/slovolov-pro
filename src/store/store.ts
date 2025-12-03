import { create } from 'zustand';
import type { Cluster, Filter, Query, SearchModel } from '@/types';

interface StoreState {
  // Data
  clusters: Cluster[];
  filters: Filter[];
  queries: Query[];
  searchModels: SearchModel[];
  
  // Selection
  selectedCluster: string | null;
  selectedType: string | null;
  selectedFilter: string | null;
  selectedQueries: string[];
  
  // Loading
  isLoading: boolean;
  error: string | null;
  
  // Actions
  loadData: () => Promise<void>;
  setSelectedCluster: (id: string | null) => void;
  setSelectedType: (id: string | null) => void;
  setSelectedFilter: (id: string | null) => void;
  toggleQuerySelection: (id: string) => void;
  selectAllQueries: () => void;
  clearQuerySelection: () => void;
  addFilter: (filter: Filter) => void;
  updateFilter: (id: string, items: string[]) => void;
  removeFilter: (id: string) => void;
  addQuery: (query: Query) => void;
  removeQueries: (ids: string[]) => void;
}

export const useStore = create<StoreState>((set, get) => ({
  // Initial state
  clusters: [],
  filters: [],
  queries: [],
  searchModels: [],
  selectedCluster: null,
  selectedType: null,
  selectedFilter: null,
  selectedQueries: [],
  isLoading: false,
  error: null,

  // Load data from API
  loadData: async () => {
    set({ isLoading: true, error: null });
    try {
      const [clustersRes, filtersRes, queriesRes, modelsRes] = await Promise.all([
        fetch('/api/clusters'),
        fetch('/api/filters'),
        fetch('/api/queries'),
        fetch('/api/models'),
      ]);
      
      const clusters = clustersRes.ok ? await clustersRes.json() : [];
      const filters = filtersRes.ok ? await filtersRes.json() : [];
      const queries = queriesRes.ok ? await queriesRes.json() : [];
      const searchModels = modelsRes.ok ? await modelsRes.json() : [];
      
      set({ 
        clusters, 
        filters, 
        queries,
        searchModels,
        isLoading: false 
      });
    } catch (error) {
      set({ 
        error: error instanceof Error ? error.message : 'Ошибка загрузки',
        isLoading: false 
      });
    }
  },

  // Selection
  setSelectedCluster: (id) => set({ selectedCluster: id, selectedType: null }),
  setSelectedType: (id) => set({ selectedType: id }),
  setSelectedFilter: (id) => set({ selectedFilter: id }),
  
  toggleQuerySelection: (id) => set((state) => ({
    selectedQueries: state.selectedQueries.includes(id)
      ? state.selectedQueries.filter((qid) => qid !== id)
      : [...state.selectedQueries, id]
  })),
  
  selectAllQueries: () => set((state) => ({
    selectedQueries: state.queries.map((q) => q.id)
  })),
  
  clearQuerySelection: () => set({ selectedQueries: [] }),

  // Filter operations
  addFilter: (filter) => set((state) => ({
    filters: [...state.filters, filter]
  })),
  
  updateFilter: (id, items) => set((state) => ({
    filters: state.filters.map((f) => 
      f.id === id ? { ...f, items } : f
    )
  })),
  
  removeFilter: (id) => set((state) => ({
    filters: state.filters.filter((f) => f.id !== id)
  })),

  // Query operations
  addQuery: (query) => set((state) => ({
    queries: [...state.queries, query]
  })),
  
  removeQueries: (ids) => set((state) => ({
    queries: state.queries.filter((q) => !ids.includes(q.id)),
    selectedQueries: state.selectedQueries.filter((id) => !ids.includes(id))
  })),
}));
