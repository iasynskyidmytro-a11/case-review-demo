import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Case Review Demo",
  description:
    "A small demo of one screen from an accounting workflow. All data is invented.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="bg-page text-ink">{children}</body>
    </html>
  );
}
