import { QueryProvider } from "@/app/cases/query-provider";

// The cache of API answers belongs to the pages behind the sign-in only.
export default function CasesLayout({ children }: LayoutProps<"/cases">) {
  return <QueryProvider>{children}</QueryProvider>;
}
