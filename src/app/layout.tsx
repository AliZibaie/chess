import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "شطرنج | کلاسیک آنلاین و آفلاین",
  description: "بازی شطرنج کلاسیک دونفره آنلاین و آفلاین مقابل هوش مصنوعی",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" className="h-full antialiased">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/Vazirmatn-font-face.css"
        />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
