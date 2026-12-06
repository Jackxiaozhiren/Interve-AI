/**
 * Pyodide execution worker (static file — deliberately outside the app bundle).
 *
 * Runs the candidate's Python verbatim in a Web Worker with real NumPy / Pandas
 * / SciPy, injecting the case's sample tables as DataFrames (`df_<table>`, and
 * the bare table name) so a statistics answer can actually be executed instead
 * of regex-matched.
 *
 * Isolation is the whole design: Pyodide has no filesystem, no network and no
 * Node bindings, the worker has no access to the DOM, and the app thread kills
 * the worker after 5s (see src/lib/sandbox/client.ts) — a `while True:` costs
 * one worker, never the tab or the interview.
 *
 * Engine bytes stay on the CDN and load only on the first Run press, so no page
 * chunk grows. If the CDN is unreachable the run reports `unavailable` and the
 * caller falls back to the structural validator.
 */
const PYODIDE_VERSION = "0.29.5";
const PYODIDE_BASE = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
const PYODIDE_ESM = `${PYODIDE_BASE}pyodide.mjs`;

/** @type {any} */
let pyodide = null;
/** @type {Promise<any> | null} */
let loading = null;
/** @type {Set<string>} */
const loadedPackages = new Set(["stdlib"]);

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

async function ensureRuntime(requestId) {
  if (pyodide) return pyodide;
  if (!loading) {
    loading = (async () => {
      progress(requestId, "loading-engine", "正在加载 Pyodide 运行时…");
      const mod = await import(/* @vite-ignore */ PYODIDE_ESM);
      const instance = await mod.loadPyodide({ indexURL: PYODIDE_BASE });
      pyodide = instance;
      return instance;
    })();
    loading.catch(() => {
      loading = null;
      pyodide = null;
    });
  }
  return loading;
}

/** Load only the scientific stack the candidate's code actually names. */
async function ensurePackages(runtime, requestId, code) {
  const wanted = [];
  if (/\bnumpy\b|\bnp\./.test(code)) wanted.push("numpy");
  if (/\bpandas\b|\bpd\.|DataFrame/.test(code)) wanted.push("pandas");
  if (/\bscipy\b|\bstats\./.test(code)) wanted.push("scipy");
  const missing = wanted.filter((p) => !loadedPackages.has(p));
  if (missing.length === 0) return;
  progress(requestId, "loading-packages", `正在加载 ${missing.join(" / ")}…`);
  await runtime.loadPackage(missing, { messageCallback: () => {} });
  for (const p of missing) loadedPackages.add(p);
}

const TABLE_BOOTSTRAP = `
import json as _json
try:
    import pandas as _pd
    for _t in _json.loads(__interve_tables_json):
        _cols = [c["name"] for c in _t["columns"]]
        _rows = [[r.get(c) for c in _cols] for r in _t["rows"]]
        _df = _pd.DataFrame(_rows, columns=_cols)
        globals()["df_" + _t["name"]] = _df
        globals()[_t["name"]] = _df
        globals()["DF_" + _t["name"].upper()] = _df
except Exception:
    pass
`;

function buildWrapper(code) {
  // The candidate's source is embedded as a JSON string so quotes, newlines and
  // unicode cannot break out of the literal.
  return `
import io as _io, json as _json, traceback as _traceback, contextlib as _contextlib

_out, _err = _io.StringIO(), _io.StringIO()
_ok, _tb, _value = True, "", None
__interve_source = ${JSON.stringify(code)}
try:
    with _contextlib.redirect_stdout(_out), _contextlib.redirect_stderr(_err):
        exec(compile(__interve_source, "<candidate>", "exec"), globals())
except BaseException:
    _ok = False
    _tb = _traceback.format_exc(limit=4)

for _name in ("result", "answer", "out"):
    if _name in globals():
        try:
            _value = repr(globals()[_name])[:4000]
        except Exception:
            _value = None
        break

_json.dumps({"ok": _ok, "stdout": _out.getvalue()[:8000], "stderr": _err.getvalue()[:8000],
             "traceback": _tb[:1500], "value": _value})
`;
}

self.onmessage = async (event) => {
  const request = event.data;
  if (!request || request.kind !== "run") return;
  const requestId = String(request.requestId || "");
  const started = Date.now();
  const code = String(request.code || "");
  const assertions = runAssertions(code, request.checks);

  if (!code.trim()) {
    post({
      kind: "result",
      requestId,
      ok: false,
      engine: "pyodide-wasm",
      error: "请先写一段 Python。",
      assertions,
      durationMs: 0,
    });
    return;
  }

  try {
    const runtime = await ensureRuntime(requestId);
    await ensurePackages(runtime, requestId, code);
    progress(requestId, "running", "正在真实执行 Python…");

    runtime.globals.set("__interve_tables_json", JSON.stringify(request.tables || []));
    await runtime.runPythonAsync(TABLE_BOOTSTRAP);

    const t0 = performance.now();
    const raw = await runtime.runPythonAsync(buildWrapper(code));
    const durationMs = performance.now() - t0;
    const parsed = JSON.parse(String(raw));

    post({
      kind: "result",
      requestId,
      ok: Boolean(parsed.ok),
      engine: "pyodide-wasm",
      columns: ["stdout", "value"],
      rows: [String(parsed.stdout || ""), parsed.value === null ? null : String(parsed.value)],
      rowCount: 1,
      columnCount: 2,
      durationMs: Math.round(durationMs),
      stdout: String(parsed.stdout || ""),
      stderr: [parsed.stderr, parsed.traceback].filter(Boolean).join("\n").slice(0, 8000),
      error: parsed.ok ? undefined : "Python 执行抛出异常。",
      detail: parsed.ok ? undefined : String(parsed.traceback || parsed.stderr || "").slice(0, 1500),
      assertions,
    });
  } catch (error) {
    post({
      kind: "result",
      requestId,
      ok: false,
      engine: "pyodide-wasm",
      error:
        pyodide === null
          ? "Pyodide 运行时未能加载（离线或被安全策略拦截），已回退到结构化校验。"
          : "Python 执行失败。",
      detail: errorText(error),
      unavailable: pyodide === null,
      assertions,
      durationMs: Date.now() - started,
    });
  }
};
