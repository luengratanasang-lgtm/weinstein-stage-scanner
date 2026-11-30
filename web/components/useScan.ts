"use client";

import { useEffect, useState } from "react";
import { loadScan, type Scan } from "@/lib/data";

export function useScan() {
  const [scan, setScan] = useState<Scan | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    loadScan()
      .then(setScan)
      .catch((e: Error) => setError(e.message));
  }, []);
  return { scan, error };
}
