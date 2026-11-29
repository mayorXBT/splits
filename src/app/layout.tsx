import type { Metadata } from "next";
import { Archivo, Barlow_Condensed, IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-ui-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const archivo = Archivo({
  variable: "--font-poster-grotesque",
  subsets: ["latin"],
  weight: ["700", "800", "900"],
});

const barlowCondensed = Barlow_Condensed({
  variable: "--font-poster-display",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-poster-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "SplitPress — Custom Race Splits Poster Builder",
  description:
    "Drop a FIT, TCX, GPX, or Garmin ZIP file to generate a print-ready 300 DPI race splits poster right in your browser.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${archivo.variable} ${barlowCondensed.variable} ${ibmPlexMono.variable} h-full antialiased`}
    >
      <body className="min-h-[100dvh] bg-[#F5F2EB] text-stone-900 flex flex-col font-sans">
        {children}
      </body>
    </html>
  );
}
