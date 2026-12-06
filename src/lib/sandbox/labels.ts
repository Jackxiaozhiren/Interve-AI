/** Display labels for the engines — one owner, so the badge and the report agree. */
import type { QueryResult } from "@/lib/code-check/types";

export const ENGINE_LABEL: Record<QueryResult["engine"], string> = {
  "duckdb-wasm": "DuckDB-Wasm · 真实 SQL",
  "pyodide-wasm": "Pyodide · 真实 Python",
  "browser-select-subset": "轻量校验器（回退）",
};

export const ENGINE_IS_REAL: Record<QueryResult["engine"], boolean> = {
  "duckdb-wasm": true,
  "pyodide-wasm": true,
  "browser-select-subset": false,
};
