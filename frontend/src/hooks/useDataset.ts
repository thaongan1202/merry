import { useCallback, useEffect, useState } from "react";
import { loadMerryMetricsDataset } from "../services/dataService";
import type { MerryMetricsDataset } from "../types";

interface UseDatasetResult {
  dataset: MerryMetricsDataset | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useDataset(): UseDatasetResult {
  const [dataset, setDataset] = useState<MerryMetricsDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const reload = useCallback(() => {
    setReloadToken((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    loadMerryMetricsDataset()
      .then((data) => {
        if (active) {
          setDataset(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load datasets.",
          );
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [reloadToken]);

  return { dataset, loading, error, reload };
}
