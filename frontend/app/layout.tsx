import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "opensearchAnything — search any media",
  description: "Ask any video, audio, or image you own. Jump to the moment.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
