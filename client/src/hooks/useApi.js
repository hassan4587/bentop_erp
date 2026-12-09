import { useCallback, useEffect, useState } from "react";
import api from "../lib/api";

// Ignore late responses when switching pages; refresh keeps mutations separate from reads.
export default function useApi(path, allPages = false) {
  const [result, setResult] = useState({ path: null, data: null, error: null });
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => {
    setResult({ path: null, data: null, error: null });
    setRevision((value) => value + 1);
  }, []);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    async function load() {
      try {
        let data;
        if (allPages) {
          data = [];
          for (let page = 1; ; page++) {
            const response = await api.get(path, { params: { page, pageSize: 100 }, signal: controller.signal });
            data.push(...response.data.data);
            if (response.data.data.length < 100) break;
          }
        } else {
          data = (await api.get(path, { signal: controller.signal })).data;
        }
        if (!controller.signal.aborted) setResult({ path, data, error: null });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ path, data: null, error });
      }
    }
    load();
    return () => controller.abort();
  }, [path, allPages, revision]);
  return {
    data: result.path === path ? result.data : null,
    error: result.path === path ? result.error : null,
    loading: Boolean(path && result.path !== path),
    reload,
  };
}
