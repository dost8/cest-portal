"use client";

import {
  memo,
  useState,
  useEffect,
  useRef,
  useCallback,
  useDeferredValue,
  useMemo,
} from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { MapProject } from "./map-types";

/** Remove HTML tags and decode common entities from stored title text */
function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

interface SearchAutocompleteProps {
  projects: MapProject[];
  value: string;
  onChange: (value: string) => void;
  /** Called when user picks a specific project from the dropdown */
  onSelectProject: (project: MapProject) => void;
  placeholder?: string;
}

/**
 * Search input with autocomplete dropdown that shows matching projects.
 * Selecting a project triggers a fly-to on the map.
 */
export const SearchAutocomplete = memo(function SearchAutocomplete({
  projects,
  value,
  onChange,
  onSelectProject,
  placeholder = "Search CEST code, title, leader, agency...",
}: SearchAutocompleteProps) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const deferredValue = useDeferredValue(value);

  const suggestions = useMemo(() => {
    const q = deferredValue.toLowerCase().trim();
    if (!q) return [];
    return projects
      .filter(
        (p) =>
          p.cestCode.toLowerCase().includes(q) ||
          p.title.toLowerCase().includes(q) ||
          p.projectLeader.toLowerCase().includes(q) ||
          (p.implementingAgency || "").toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [deferredValue, projects]);

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = useCallback(
    (project: MapProject) => {
      onChange(project.cestCode);
      setShowSuggestions(false);
      onSelectProject(project);
    },
    [onChange, onSelectProject],
  );

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative bg-white/95 dark:bg-gray-900/95 backdrop-blur-sm rounded-lg shadow-lg border border-gray-200 dark:border-gray-700">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
        <Input
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setShowSuggestions(true);
          }}
          onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
          placeholder={placeholder}
          className="pl-9 border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 shadow-none h-9"
        />
      </div>

      {showSuggestions && suggestions.length > 0 && (
        <div className="absolute top-full left-0 right-0 z-50 mt-1 max-h-64 overflow-auto rounded-md border bg-white dark:bg-gray-900 shadow-lg">
          {suggestions.map((p) => (
            <button
              key={p.id}
              type="button"
              className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-800 border-b last:border-b-0 border-gray-100 dark:border-gray-800"
              onClick={() => handleSelect(p)}
            >
              <span className="font-medium text-xs text-primary">
                {p.cestCode}
              </span>
              <span className="block text-xs text-muted-foreground truncate">
                {stripHtml(p.title)}
              </span>
              <span className="text-[10px] text-muted-foreground">
                {p.municipality || "—"} · {p.status}
                {p.latitude && p.longitude ? " · 📍" : ""}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
