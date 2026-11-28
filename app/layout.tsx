import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NextUp | Coursework, organized",
  description: "Turn course syllabi into a clear plan for what’s next.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
