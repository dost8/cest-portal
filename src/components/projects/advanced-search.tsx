"use client";

import { useState, useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Search, X, Clock, MapPin, User, Building } from "lucide-react";
import { cn } from "@/lib/utils";
import { logger } from "@/lib/logger";

interface SearchSuggestion {
  id: string;
  type: "cest" | "title" | "leader" | "agency";
  value: string;
  label: string;
  metadata?: {
    province?: string;
    year?: number;
    status?: string;
  };
}

interface AdvancedSearchProps {
  value: string;
  onChange: (value: string) => void;
  onSearch: () => void;
  placeholder?: string;
  className?: string;
}

export function AdvancedSearch({
  value,
  onChange,
  onSearch,
  placeholder = "Search projects...",
  className,
}: AdvancedSearchProps) {
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const debouncedValue = useRef("");

  useEffect(() => {
    const saved = localStorage.getItem("recent-project-searches");
    if (saved) {
      setRecentSearches(JSON.parse(saved));
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (value !== debouncedValue.current) {
        debouncedValue.current = value;
        if (value.length >= 2) {
          fetchSuggestions(value);
        } else {
          setSuggestions([]);
          setIsOpen(false);
        }
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [value]);

  const fetchSuggestions = async (query: string) => {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/projects/search-suggestions?q=${encodeURIComponent(query)}`,
      );
      if (response.ok) {
        const data = await response.json();
        setSuggestions(data.suggestions || []);
        setIsOpen(data.suggestions?.length > 0 || recentSearches.length > 0);
      }
    } catch (error) {
      logger.error("Failed to fetch suggestions:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (suggestion: SearchSuggestion) => {
    onChange(suggestion.value);
    setIsOpen(false);
    addToRecent(suggestion.value);
    onSearch();
  };

  const handleRecentSelect = (query: string) => {
    onChange(query);
    setIsOpen(false);
    onSearch();
  };

  const addToRecent = (query: string) => {
    const updated = [query, ...recentSearches.filter((r) => r !== query)].slice(
      0,
      5,
    );
    setRecentSearches(updated);
    localStorage.setItem("recent-project-searches", JSON.stringify(updated));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (value.trim()) {
        addToRecent(value);
        onSearch();
        setIsOpen(false);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case "cest":
        return <Clock className="h-3 w-3" />;
      case "leader":
        return <User className="h-3 w-3" />;
      case "agency":
        return <Building className="h-3 w-3" />;
      default:
        return <Search className="h-3 w-3" />;
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case "cest":
        return "bg-blue-100 text-blue-800";
      case "leader":
        return "bg-green-100 text-green-800";
      case "agency":
        return "bg-purple-100 text-purple-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  return (
    <div className={cn("relative", className)}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          ref={inputRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsOpen(true)}
          placeholder={placeholder}
          className="pl-10 pr-10"
        />
        {value && (
          <Button
            variant="ghost"
            size="sm"
            className="absolute right-1 top-1/2 transform -translate-y-1/2 h-6 w-6 p-0"
            onClick={() => {
              onChange("");
              setIsOpen(false);
            }}
          >
            <X className="h-3 w-3" />
          </Button>
        )}
      </div>

      {isOpen && (
        <Card className="absolute top-full left-0 right-0 z-50 mt-1 shadow-lg">
          <CardContent className="p-0 max-h-80 overflow-y-auto">
            {loading && (
              <div className="p-3 text-sm text-muted-foreground">
                Searching...
              </div>
            )}

            {!loading &&
              suggestions.length === 0 &&
              recentSearches.length > 0 && (
                <div className="p-2">
                  <div className="px-2 py-1 text-xs font-medium text-muted-foreground mb-1">
                    Recent Searches
                  </div>
                  {recentSearches.map((search, index) => (
                    <button
                      key={index}
                      onClick={() => handleRecentSelect(search)}
                      className="w-full text-left px-2 py-1.5 text-sm hover:bg-muted rounded flex items-center gap-2"
                    >
                      <Clock className="h-3 w-3 text-muted-foreground" />
                      {search}
                    </button>
                  ))}
                </div>
              )}

            {suggestions.length > 0 && (
              <div className="p-2">
                <div className="px-2 py-1 text-xs font-medium text-muted-foreground mb-1">
                  Suggestions
                </div>
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion.id}
                    onClick={() => handleSelect(suggestion)}
                    className="w-full text-left px-2 py-2 text-sm hover:bg-muted rounded"
                  >
                    <div className="flex items-center gap-2">
                      {getIcon(suggestion.type)}
                      <span className="flex-1">{suggestion.label}</span>
                      <Badge
                        variant="secondary"
                        className={cn("text-xs", getTypeColor(suggestion.type))}
                      >
                        {suggestion.type}
                      </Badge>
                    </div>
                    {suggestion.metadata && (
                      <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground ml-5">
                        {suggestion.metadata.province && (
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {suggestion.metadata.province}
                          </span>
                        )}
                        {suggestion.metadata.year && (
                          <span>{suggestion.metadata.year}</span>
                        )}
                        {suggestion.metadata.status && (
                          <Badge variant="outline" className="text-xs">
                            {suggestion.metadata.status}
                          </Badge>
                        )}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {isOpen && (
        <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
      )}
    </div>
  );
}
