"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";

/** Creates a fresh room id and opens the pre-call screen. */
export default function StartCall({
  className = "btn btn-accent",
  label = "Start a call",
}: {
  className?: string;
  label?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={() => {
        setBusy(true);
        router.push(`/call?room=${crypto.randomUUID()}`);
      }}
    >
      {busy ? <span className="spinner spinner-sm" aria-hidden /> : <Icon name="video" size={18} />}
      {busy ? "Opening…" : label}
    </button>
  );
}
