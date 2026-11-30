"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Creates a fresh room id and opens the pre-call screen. */
export default function StartCall({ className = "btn btn-call" }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className={className}
      disabled={busy}
      onClick={() => {
        setBusy(true);
        router.push(`/call?room=${crypto.randomUUID()}`);
      }}
    >
      {busy ? "Opening…" : "Start a call"}
    </button>
  );
}
