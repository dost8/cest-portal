import { create } from "zustand";

interface FilterState {
  province: string;
  year: string;
  status: string;
  technology: string;
  cestEntryPoint: string;
  liquidationStatus: string;
  search: string;
  setFilter: (key: string, value: string) => void;
  resetFilters: () => void;
}

const defaultFilters = {
  province: "",
  year: "",
  status: "",
  technology: "",
  cestEntryPoint: "",
  liquidationStatus: "",
  search: "",
};

export const useFilterStore = create<FilterState>((set) => ({
  ...defaultFilters,
  setFilter: (key, value) => set({ [key]: value }),
  resetFilters: () => set(defaultFilters),
}));

interface SidebarState {
  isOpen: boolean;
  toggle: () => void;
  setOpen: (open: boolean) => void;
}

export const useSidebarStore = create<SidebarState>((set, get) => ({
  isOpen: false,
  toggle: () => set((state) => ({ isOpen: !state.isOpen })),
  setOpen: (open) => set({ isOpen: open }),
}));

interface MapState {
  center: [number, number];
  zoom: number;
  selectedProjectId: string | null;
  showClusters: boolean;
  yearRange: [number, number];
  setCenter: (center: [number, number]) => void;
  setZoom: (zoom: number) => void;
  setSelectedProject: (id: string | null) => void;
  toggleClusters: () => void;
  setYearRange: (range: [number, number]) => void;
}

export const useMapStore = create<MapState>((set) => ({
  center: [11.25, 124.96],
  zoom: 8,
  selectedProjectId: null,
  showClusters: true,
  yearRange: [2021, 2026],
  setCenter: (center) => set({ center }),
  setZoom: (zoom) => set({ zoom }),
  setSelectedProject: (id) => set({ selectedProjectId: id }),
  toggleClusters: () => set((s) => ({ showClusters: !s.showClusters })),
  setYearRange: (range) => set({ yearRange: range }),
}));
