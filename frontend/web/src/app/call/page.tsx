"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import PreFlight from "./PreFlight";

// /call?room=<id> — a query parameter (not a path segment) so the site can be
// exported as static files and served from S3 + CloudFront.
function CallPage() {
  const room = useSearchParams().get("room");
  const router = useRouter();
  useEffect(() => {
    if (!room) router.replace(`/call?room=${crypto.randomUUID()}`);
  }, [room, router]);
  return room ? <PreFlight id={room} /> : null;
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CallPage />
    </Suspense>
  );
}
