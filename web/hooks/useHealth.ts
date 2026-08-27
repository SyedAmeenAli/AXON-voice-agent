"use client";

import { useEffect, useState } from "react";
import { ApiError, getHealth, type HealthResponse } from "@/lib/api";

interface HealthState {
  data: HealthResponse | null;
  loading: boolean;
  error: string | null;
}

/** Polls GET /health every 15s so the shell's status pill reflects backend reality, not a snapshot. */
export function useHealth() {
  const [state, setState] = useState<HealthState>({ data: null, loading: true, error: null });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await getHealth();
        if (!cancelled) setState({ data, loading: false, error: null });
      } catch (err) {
        if (!cancelled) {
          const message = err instanceof ApiError ? err.message : "Unknown error";
          setState({ data: null, loading: false, error: message });
        }
      }
    }

    load();
    const interval = setInterval(load, 15000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  return state;
}
