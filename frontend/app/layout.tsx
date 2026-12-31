import type { Metadata } from "next";
import "leaflet/dist/leaflet.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import "./atlas.css";
import "./flight.css";
import "./cinema.css";
import "./battir.css";
import { AuthProvider } from "@/lib/auth-context";
import Navbar from "@/components/layout/Navbar";

export const metadata: Metadata = {
  title: "BaladVerse — Stories of Palestine",
  description:
    "An interactive storytelling map of Palestine. Explore cities, share memories, and discover stories tied to real places.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="font-body">
        <AuthProvider>
          <Navbar />
          <main className="min-h-screen">{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
