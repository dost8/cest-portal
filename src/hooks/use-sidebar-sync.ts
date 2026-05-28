"use client";

import { useEffect } from "react";
import { useSidebarStore } from "@/lib/store";

export function useSidebarSync() {
  const { isOpen, setOpen } = useSidebarStore();

  useEffect(() => {
    const handleResize = () => {
      const isDesktop = window.innerWidth >= 1024;

      if (isDesktop && !isOpen) {
        setOpen(true);
      } else if (!isDesktop && isOpen) {
        setOpen(false);
      }
    };

    // Sync initial and resized viewport state.
    handleResize();
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, [isOpen, setOpen]);
}
