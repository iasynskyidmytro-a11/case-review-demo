"use client";

import { useEffect } from "react";
import { watchSessionEnd } from "@/lib/auth/session-end";

export function SessionEnd({ endsInMs }: { endsInMs: number }) {
  useEffect(() => watchSessionEnd(endsInMs), [endsInMs]);
  return null;
}
