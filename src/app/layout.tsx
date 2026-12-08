import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "شطرنج",
  description: "بازی شطرنج کلاسیک دونفره با قواعد کامل",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
