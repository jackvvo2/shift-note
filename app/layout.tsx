import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Shift Note",
  description:
    "Turn a closing manager's voice memo and photos into tomorrow's prep, order, and repair lists.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
