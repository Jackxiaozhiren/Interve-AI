/**
 * React binding for the sandbox. One run at a time, progress in state, and a
 * stale-response guard: a candidate who hits Run twice must not see the first
 * (slower) engine answer overwrite the second.
 */
import { useCallback, useRef, useState } from "react";
import type { CodeChallenge, DataTable } from "@/lib/code-check/types";
import type { SandboxProgress } from "@/lib/sandbox/protocol";
import type { ChallengeRun } from "@/lib/sandbox/run";

export function useSandboxRun() {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<SandboxProgress | null>(null);
  const [run, setRun] = useState<ChallengeRun | null>(null);
  const seq = useRef(0);

  const execute = useCallback(
    async (code: string, challenge: CodeChallenge | undefined, tables: DataTable[] = []) => {
      if (!challenge) {
        setRun(null);
        return null;
      }
      const id = ++seq.current;
      setRunning(true);
      setProgress(null);
      try {
        // Loaded on first Run, never before: the engine client (and the URL table
        // it posts to a worker) is a separate chunk, so /demo and /interview keep
        // shipping exactly what they shipped before this feature existed.
        const { runChallenge } = await import("@/lib/sandbox/run");
        const next = await runChallenge(code, challenge, tables, {
          onProgress: (p) => {
            if (seq.current === id) setProgress(p);
          },
        });
        if (seq.current === id) setRun(next);
        return next;
      } finally {
        if (seq.current === id) {
          setRunning(false);
          setProgress(null);
        }
      }
    },
    []
  );

  const reset = useCallback(() => {
    seq.current += 1;
    setRun(null);
    setProgress(null);
    setRunning(false);
  }, []);

  return { running, progress, run, execute, reset };
}
