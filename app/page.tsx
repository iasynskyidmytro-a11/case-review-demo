import { redirect } from "next/navigation";
import { DEMO_CASE_PATH } from "@/lib/routes";

export default function HomePage(): never {
  redirect(DEMO_CASE_PATH);
}
