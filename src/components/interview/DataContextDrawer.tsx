/** Collapsible sample-data panel shared by the demo and the practice room. */
import { CaretDown, Table } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import type { CaseBankCase } from "@/lib/case-bank";

interface Props {
  caseItem: CaseBankCase;
  open: boolean;
  onToggle: () => void;
}

export function DataContextDrawer({ caseItem, open, onToggle }: Props) {
  const tables = caseItem.tables ?? [];
  if (tables.length === 0) return null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white" data-testid="data-context-drawer">
      <Button
        type="button"
        variant="ghost"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls="data-context-body"
        className="flex h-auto w-full items-center justify-between gap-3 rounded-2xl px-5 py-4 text-left"
      >
        <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Table className="h-4 w-4 text-indigo-500" aria-hidden="true" />
          数据上下文面板 · {tables.length} 张样本表
        </span>
        <CaretDown className={`h-4 w-4 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </Button>
      {open && (
        <div id="data-context-body" className="space-y-6 border-t border-slate-100 px-5 py-5">
          <p className="text-xs leading-relaxed text-slate-500">{caseItem.context.dataSummary}</p>
          {tables.map((table) => (
            <div key={table.name}>
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="font-mono text-sm font-bold text-indigo-700">{table.name}</h4>
                <span className="text-xs text-slate-500">{table.description}</span>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      {table.columns.map((col) => (
                        <th key={col.name} scope="col" className="whitespace-nowrap px-3 py-2 font-mono font-bold">
                          {col.name}
                          <span className="ml-1 font-sans font-normal text-slate-500">{col.type}</span>
                          {col.description && (
                            <span className="mt-0.5 block max-w-[180px] font-sans font-normal normal-case text-slate-500">
                              {col.description}
                            </span>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row, i) => (
                      <tr key={i} className="border-t border-slate-100">
                        {table.columns.map((col) => (
                          <td key={col.name} className="whitespace-nowrap px-3 py-1.5 font-mono text-slate-700">
                            {row[col.name] === null ? "NULL" : String(row[col.name])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {table.metricNote && (
                <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
                  口径提醒：{table.metricNote}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
