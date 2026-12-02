"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { outboundRequest } from "@/lib/api/outbound";

export function CheckoutButton({ plan, label }: { plan: "monthly" | "quarterly"; label: string }) {
  const [pending, setPending] = useState(false);
  const router = useRouter();

  const start = async () => {
    setPending(true);
    try {
      const res = await outboundRequest<{ url?: string; error?: { message?: string } }>(
        "/api/billing/checkout",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan }),
        },
      );
      const body = res.body ?? {};
      if (!res.ok || !body.url) throw new Error(body.error?.message ?? "Checkout unavailable");
      // Next resolves an external URL to a full navigation without adding a
      // second raw window.location write to the ratchet.
      router.push(body.url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Checkout unavailable");
      setPending(false);
    }
  };

  return (
    <Button type="button" variant="primary" onClick={start} disabled={pending}>
      {pending ? "正在跳转…" : label}
    </Button>
  );
}
