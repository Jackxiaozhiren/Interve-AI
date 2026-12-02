/**
 * A tiny, read-only SQL interpreter for benchmark sample tables.
 *
 * Scope is intentionally narrow: SELECT <items> FROM <one table> [WHERE ...]
 * [GROUP BY col] [ORDER BY col [ASC|DESC]] [LIMIT n]. Anything else is rejected
 * before evaluation. This is a *teaching* runner — it gives candidates real
 * feedback on grain/aggregation mistakes without opening an arbitrary-code
 * execution surface. It never sees a real database or a network call.
 */
import type { DataTable, QueryResult, SqlValue } from "./types";

type Aggregate = "count" | "count_distinct" | "sum" | "avg";
type Projection =
  | { kind: "column"; column: string; alias: string }
  | { kind: "aggregate"; fn: Aggregate; column: string | null; alias: string };

interface Condition {
  column: string;
  op: "=" | "!=" | ">" | "<" | ">=" | "<=" | "like";
  value: SqlValue;
}

const FORBIDDEN = /\b(insert|update|delete|drop|alter|create|truncate|union|join|with|pragma|attach|exec|execute)\b/i;

function compare(left: SqlValue, op: Condition["op"], right: SqlValue): boolean {
  if (op === "like") {
    if (left === null || right === null) return false;
    const pattern = String(right)
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/%/g, ".*")
      .replace(/_/g, ".");
    return new RegExp(`^${pattern}$`, "i").test(String(left));
  }
  if (left === null || right === null) return op === "!=" && left !== right;
  if (op === "=" || op === "!=") {
    const equal = String(left) === String(right);
    return op === "=" ? equal : !equal;
  }
  const l = typeof left === "number" ? left : Number(left);
  const r = typeof right === "number" ? right : Number(right);
  if (Number.isNaN(l) || Number.isNaN(r)) return false;
  if (op === ">") return l > r;
  if (op === "<") return l < r;
  if (op === ">=") return l >= r;
  return l <= r;
}

function parseLiteral(raw: string): SqlValue {
  const token = raw.trim();
  if (/^null$/i.test(token)) return null;
  if (/^'[\s\S]*'$/.test(token) || /^"[\s\S]*"$/.test(token)) return token.slice(1, -1);
  if (/^-?\d+(\.\d+)?$/.test(token)) return Number(token);
  throw new Error(`只支持字符串、数字或 NULL 字面量：${token.slice(0, 40)}`);
}

function parseProjection(raw: string): Projection {
  const text = raw.trim();
  const asMatch = /^(.+?)\s+as\s+([a-z_][\w]*)$/i.exec(text);
  const body = (asMatch ? asMatch[1] : text).trim();
  const alias = asMatch?.[2] ?? body.replace(/[^\w]/g, "_");

  const countDistinct = /^count\s*\(\s*distinct\s+([a-z_][\w]*)\s*\)$/i.exec(body);
  if (countDistinct) return { kind: "aggregate", fn: "count_distinct", column: countDistinct[1], alias };

  const aggregate = /^(count|sum|avg)\s*\(\s*(\*|[a-z_][\w]*)\s*\)$/i.exec(body);
  if (aggregate) {
    const fn = aggregate[1].toLowerCase() as Aggregate;
    const column = aggregate[2] === "*" ? null : aggregate[2];
    return { kind: "aggregate", fn, column, alias };
  }
  if (/^[a-z_][\w]*$/.test(body)) return { kind: "column", column: body, alias };
  throw new Error(`不支持的 SELECT 表达式：${body.slice(0, 60)}`);
}

function parseConditions(raw: string | undefined): Condition[] {
  if (!raw) return [];
  return raw.split(/\s+and\s+/i).map((part) => {
    const m = /^([a-z_][\w]*)\s*(>=|<=|!=|<>|=|>|<|like)\s*(.+)$/i.exec(part.trim());
    if (!m) throw new Error(`只支持 "字段 比较符 字面量" 形式的 WHERE：${part.trim().slice(0, 60)}`);
    const op = m[2].toLowerCase() === "<>" ? "!=" : (m[2].toLowerCase() as Condition["op"]);
    return { column: m[1], op, value: parseLiteral(m[3]) };
  });
}

function aggregateValue(fn: Aggregate, rows: Record<string, SqlValue>[], column: string | null): SqlValue {
  if (fn === "count") return rows.length;
  if (!column) throw new Error("SUM/AVG 需要指定字段");
  // COUNT(DISTINCT ...) counts identifiers as strings; coercing them to numbers
  // would drop every non-numeric key and silently return NULL.
  if (fn === "count_distinct") {
    return new Set(rows.map((r) => r[column]).filter((v) => v !== null && v !== undefined)).size;
  }
  const values = rows
    .map((r) => r[column])
    .filter((v): v is number | string => v !== null && v !== undefined)
    .map((v) => (typeof v === "number" ? v : Number(v)))
    .filter((v) => !Number.isNaN(v));
  if (values.length === 0) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  if (fn === "sum") return Math.round(sum * 1000) / 1000;
  if (fn === "avg") return Math.round((sum / values.length) * 1000) / 1000;
  return new Set(values).size;
}

/**
 * Execute one bounded SELECT. Throws a candidate-facing Chinese error on any
 * unsupported syntax so the error itself becomes useful debrief feedback.
 */
export function runLocalSql(query: string, tables: DataTable[]): QueryResult {
  const sql = query
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .trim()
    .replace(/;\s*$/, "")
    .trim();
  if (!sql) throw new Error("请先写一条 SQL 查询。");
  if (FORBIDDEN.test(sql)) throw new Error("本沙盒只接受只读 SELECT，不支持写入或连接查询。");
  if (/;/.test(sql)) throw new Error("一次只能执行一条查询。");

  const m = /^select\s+([\s\S]+?)\s+from\s+([a-z_][\w]*)(?:\s+where\s+([\s\S]+?))?(?:\s+group\s+by\s+([a-z_][\w]*))?(?:\s+order\s+by\s+([a-z_][\w]*)(?:\s+(asc|desc))?)?(?:\s+limit\s+(\d+))?$/i.exec(sql);
  if (!m) throw new Error("支持格式：SELECT ... FROM <table> [WHERE ...] [GROUP BY ...] [ORDER BY ...] [LIMIT n]");

  const table = tables.find((t) => t.name.toLowerCase() === m[2].toLowerCase());
  if (!table) throw new Error(`样本数据里没有表 ${m[2]}。`);
  const projections = m[1].split(",").map(parseProjection);
  const conditions = parseConditions(m[3]);
  const groupBy = m[4] ?? null;
  const orderBy = m[5] ?? null;
  const direction = (m[6] ?? "asc").toLowerCase();
  const limit = m[7] ? Math.min(Number(m[7]), 100) : 100;

  for (const p of [...projections, ...conditions.map((c) => ({ column: c.column }))]) {
    if (!table.columns.some((c) => c.name.toLowerCase() === p.column?.toLowerCase())) {
      throw new Error(`字段 ${p.column} 不在 ${table.name} 的样本表中。`);
    }
  }
  if (orderBy && !table.columns.some((c) => c.name.toLowerCase() === orderBy.toLowerCase())) {
    throw new Error(`ORDER BY 字段 ${orderBy} 不在样本表中。`);
  }

  const columns = new Set(table.columns.map((c) => c.name));
  const filtered = table.rows.filter((row) => {
    const read = (name: string): SqlValue => {
      const key = [...columns].find((c) => c.toLowerCase() === name.toLowerCase()) ?? name;
      return row[key] ?? null;
    };
    return conditions.every((c) => compare(read(c.column), c.op, c.value));
  });

  const hasAggregate = projections.some((p) => p.kind === "aggregate");
  const groups = groupBy
    ? Array.from(new Set(filtered.map((r) => r[groupBy]))).map((key) => ({
        key,
        rows: filtered.filter((r) => r[groupBy] === key),
      }))
    : [{ key: null, rows: filtered }];

  const readValue = (row: Record<string, SqlValue>, name: string): SqlValue => {
    const key = [...columns].find((c) => c.toLowerCase() === name.toLowerCase()) ?? name;
    return row[key] ?? null;
  };

  let rows: SqlValue[][] = groups
    .filter((g) => !groupBy || g.rows.length > 0)
    .map((group) =>
      projections.map((p) => {
        if (p.kind === "aggregate") {
          return aggregateValue(p.fn, group.rows, p.column);
        }
        if (groupBy && p.column.toLowerCase() !== groupBy.toLowerCase()) {
          throw new Error(`GROUP BY ${groupBy} 时只能直接选择 ${groupBy} 或聚合表达式。`);
        }
        return readValue(group.rows[0] ?? {}, p.column);
      })
    );

  if (hasAggregate && !groupBy && rows.length === 0) {
    rows = [projections.map((p) => (p.kind === "aggregate" && p.fn === "count" ? 0 : null))];
  }

  if (orderBy) {
    const idx = projections.findIndex(
      (p) => p.alias.toLowerCase() === orderBy.toLowerCase() ||
        (p.kind === "column" && p.column.toLowerCase() === orderBy.toLowerCase())
    );
    if (idx < 0) throw new Error(`ORDER BY 字段 ${orderBy} 必须出现在 SELECT 中。`);
    rows = [...rows].sort((a, b) => {
      const av = a[idx];
      const bv = b[idx];
      if (av === null) return 1;
      if (bv === null) return -1;
      const cmp = typeof av === "number" && typeof bv === "number"
        ? av - bv
        : String(av).localeCompare(String(bv));
      return direction === "desc" ? -cmp : cmp;
    });
  }

  return {
    columns: projections.map((p) => p.alias),
    rows: rows.slice(0, limit),
    engine: "browser-select-subset",
  };
}

export function sameQueryResult(a: QueryResult | undefined, b: QueryResult): boolean {
  if (!a) return b.rows.length > 0;
  return JSON.stringify({ columns: a.columns, rows: a.rows }) === JSON.stringify({ columns: b.columns, rows: b.rows });
}
