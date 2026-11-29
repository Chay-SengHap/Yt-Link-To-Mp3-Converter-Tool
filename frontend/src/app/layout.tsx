import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "YT2MP3",
  description: "Convert YouTube links to MP3 audio.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAF8F5] text-[#18181B] antialiased">
        {children}
      </body>
    </html>
  );
}
