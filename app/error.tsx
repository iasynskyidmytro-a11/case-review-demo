"use client";

import type { ErrorInfo } from "next/error";
import { ErrorPage } from "@/components/ui/error-page";

export default function AppError({ retry }: ErrorInfo) {
  return <ErrorPage retry={retry} />;
}
