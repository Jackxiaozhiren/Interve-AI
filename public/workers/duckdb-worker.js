/**
 * DuckDB-Wasm execution worker (static file — deliberately outside the app bundle).
 *
 * Why a static worker instead of a bundled module:
 * - **First paint is untouched.** `/`, `/cases` and every non-coding interview
 *   must not pay for an analytics engine they never use. This file is served as
 *   a plain asset and only fetched when the candidate presses Run.
 * - The engine itself is pinned on jsDelivr and imported at run time, so the
 *   Next build output does not grow by a single byte of WASM.
 *
 * What it does: create the case's sample tables as *real* DuckDB tables, run the
 * candidate's SQL verbatim (CTEs, window functions, multi-table joins — all of
 * it), and post back the actual result grid, the wall-clock execution time, and
 * the structural assertions. Writes are refused on purpose: the sample tables are
 * the shared fixture for every later run in this session.
 *
 * CSP: `script-src` already allows cdn.jsdelivr.net (Monaco) and `worker-src`
 * allows `blob:` (the DuckDB runtime spawns its own worker from a blob).
 */
const DUCKDB_VERSION = "1.32.0";
const DUCKDB_ESM = `https://cdn.jsdelivr.net/npm/@duckdb/duckdb-wasm@${DUCKDB_VERSION}/+esm`;

const WRITE_STATEMENT = /^(insert|update|delete|drop|alter|create|truncate|attach|detach|copy|pragma|vacuum|call|export|import)\b/i;

/** @type {{ mod: any, db: any, conn: any, tables: Set<string> } | null} */
let runtime = null;
/** @type {Promise<void> | null} */
let loading = null;

function post(message) {
  self.postMessage(message);
}

function progress(requestId, phase, message) {
  post({ kind: "progress", requestId, phase, message });
}

function errorText(error) {
  const raw = error && error.message ? String(error.message) : String(error);
  return raw.replace(/\s+/g, " ").trim().slice(0, 600);
}

function runAssertions(code, checks) {
  return (checks || []).map((check) => {
    let passed = false;
    try {
      passed = new RegExp(check.pattern, "i").test(code);
    } catch {
      passed = false;
    }
    return {
      id: String(check.id || "").slice(0, 64),
      label: String(check.label || "").slice(0, 200),
      passed,
      detail: passed ? "已命中" : String(check.hint || "未命中"),
    };
  });
}

function duckType(declared) {
  const t = String(declared || "").toLowerCase();
  if (/int|bigint|long|smallint/.test(t)) return "BIGINT";
  if (/double|float|real|decimal|numeric|number/.test(t)) return "DOUBLE";
  if (/bool/.test(t)) return "BOOLEAN";
  return "VARCHAR";
}

function literal(value, duck) {
  if (value === null || value === undefined) return "NULL";
  if (duck === "BOOLEAN") return value ? "TRUE" : "FALSE";
  if (duck === "BIGINT" || duck === "DOUBLE") {
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? String(n) : "NULL";
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

async function ensureRuntime(requestId) {
  if (runtime) return runtime;
  if (!loading) {
    loading = (async () => {
      progress(requestId, "loading-engine", "正在加载 DuckDB-Wasm 引擎…");
      const mod = await import(/* @vite-ignore */ DUCKDB_ESM);
      const bundle = await mod.selectBundle(mod.getJsDelivrBundles());
      const workerUrl = URL.createObjectURL(
        new Blob([`importScripts("${bundle.mainWorker}");`], { type: "text/javascript" })
      );
      const engineWorker = new Worker(workerUrl);
      const db = new mod.AsyncDuckDB(new mod.VoidLogger(), engineWorker);
      await db.instantiate(bundle.mainModule, bundle.pthreadWorker || null);
      const conn = await db.connect();
      runtime = { mod, db, conn, tables: new Set() };
      return runtime;
    })();
    loading.catch(() => {
      loading = null;
      runtime = null;
    });
  }
  return loading;
}

/** Create each sample table once per worker; later runs reuse the fixture. */
async function ensureTables(rt, requestId, tables) {
  const pending = (tables || []).filter((t) => t && t.name && !rt.tables.has(t.name));
  if (pending.length === 0) return;
  progress(requestId, "building-tables", "正在把样本数据装载为 DuckDB 内存表…");
  for (const table of pending) {
    const name = String(table.name);
    const cols = (table.columns || []).map((c) => ({
      name: String(c.name),
      duck: duckType(c.type),
    }));
    if (cols.length === 0) continue;
    await rt.conn.query(
      `CREATE TABLE "${name}" (${cols.map((c) => `"${c.name}" ${c.duck}`).join(", ")})`
    );
    const rows = (table.rows || []).slice(0, 5000);
    if (rows.length > 0) {
      const values = rows
        .map((row) => `(${cols.map((c) => literal(row[c.name], c.duck)).join(", ")})`)
        .join(", ");
      await rt.conn.query(`INSERT INTO "${name}" VALUES ${values}`);
    }
    rt.tables.add(name);
  }
}

function cellValue(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && typeof value.toString === "function") {
    const text = value.toString();
    return text === "[object Object]" ? JSON.stringify(value).slice(0, 400) : text.slice(0, 400);
  }
  return String(value).slice(0, 400);
}

function stripComments(sql) {
  return sql
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .trim();
}

self.onmessage = async (event) => {
  const request = event.data;
  if (!request || request.kind !== "run") return;
  const requestId = String(request.requestId || "");
  const started = Date.now();
  const assertions = runAssertions(request.code, request.checks);

  const sql = stripComments(String(request.code || ""));
  if (!sql) {
    post({
      kind: "result",
      requestId,
      ok: false,
      engine: "duckdb-wasm",
      error: "请先写一条 SQL 查询。",
      assertions,
      durationMs: 0,
    });
    return;
  }
  if (WRITE_STATEMENT.test(sql)) {
    post({
      kind: "result",
      requestId,
      ok: false,
      engine: "duckdb-wasm",
      error: "沙盒接受完整只读 SQL（CTE、窗口函数、多表 JOIN），但写操作会被拒绝：样本表是本场后续运行的共享 fixture。",
      assertions,
      durationMs: Date.now() - started,
      refused: true,
    });
    return;
  }

  try {
    const rt = await ensureRuntime(requestId);
    await ensureTables(rt, requestId, request.tables);
    progress(requestId, "running", "正在真实执行 SQL…");

    const t0 = performance.now();
    const arrowTable = await rt.conn.query(sql);
    const durationMs = performance.now() - t0;

    const columns = arrowTable.schema.fields.map((f) => f.name).slice(0, 40);
    const rows = arrowTable.toArray();
    const columnCount = columns.length;
    const rowCount = Math.min(rows.length, 500);
    const cells = [];
    for (let r = 0; r < rowCount; r++) {
      const json = rows[r].toJSON();
      for (let c = 0; c < columnCount; c++) {
        cells.push(cellValue(json[columns[c]]));
      }
    }

    post({
      kind: "result",
      requestId,
      ok: true,
      engine: "duckdb-wasm",
      columns,
      rows: cells,
      rowCount,
      columnCount,
      durationMs: Math.round(durationMs),
      assertions,
    });
  } catch (error) {
    post({
      kind: "result",
      requestId,
      ok: false,
      engine: "duckdb-wasm",
      error:
        runtime === null
          ? "DuckDB 引擎未能加载（离线或被安全策略拦截），已回退到轻量校验。"
          : "SQL 执行失败，请检查字段名、聚合口径与语法。",
      detail: errorText(error),
      unavailable: runtime === null,
      assertions,
      durationMs: Date.now() - started,
    });
  }
};
