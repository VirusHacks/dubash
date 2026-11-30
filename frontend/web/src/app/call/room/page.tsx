"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import RoomClient from "./RoomClient";

function Room() {
  const room = useSearchParams().get("room");
  return room ? <RoomClient sessionId={room} /> : null;
}

export default function RoomPage() {
  return (
    <Suspense fallback={null}>
      <Room />
    </Suspense>
  );
}
