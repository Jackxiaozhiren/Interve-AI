"use client";

/**
 * Demo-only tldraw canvas. Unlike the interview board it writes nothing to
 * localStorage: the public demo must leave no trace on the visitor's device.
 */
import { useEffect } from "react";
import { Tldraw, useEditor, type Editor } from "@tldraw/tldraw";
import "@tldraw/tldraw/tldraw.css";
import { extractSystemDesignText } from "@/lib/tldraw-extractor";

function SummaryListener({ onSummary }: { onSummary: (text: string) => void }) {
  const editor: Editor = useEditor();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const push = () => {
      try {
        onSummary(extractSystemDesignText(Array.from(editor.getCurrentPageShapes())));
      } catch {
        onSummary("");
      }
    };
    const unsubscribe = editor.store.listen(() => {
      clearTimeout(timer);
      timer = setTimeout(push, 400);
    }, { scope: "document" });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [editor, onSummary]);

  return null;
}

export default function DemoWhiteboard({ onSummary }: { onSummary: (text: string) => void }) {
  return (
    <div className="h-[420px] w-full overflow-hidden rounded-xl border border-slate-200 bg-white">
      <Tldraw>
        <SummaryListener onSummary={onSummary} />
      </Tldraw>
    </div>
  );
}
