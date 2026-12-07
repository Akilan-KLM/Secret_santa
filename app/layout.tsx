import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, Mountains_of_Christmas } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { Snowfall } from "@/components/Snowfall";
import { Header } from "@/components/Header";
import { KeyProvider } from "@/components/KeyProvider";
import "./globals.css";

const body = Inter({ variable: "--font-body", subsets: ["latin"] });
const display = Fraunces({ variable: "--font-display", subsets: ["latin"], weight: ["600", "800"] });
const festive = Mountains_of_Christmas({ variable: "--font-festive", subsets: ["latin"], weight: ["700"] });

export const metadata: Metadata = {
  title: "KLM Secret Santa",
  description: "Our office Secret Santa — wishlists, a secret draw, and a little Christmas magic.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#c8102e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable} ${festive.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <ClerkProvider
          appearance={{
            variables: {
              colorPrimary: "#c8102e",
              colorForeground: "#2a1215",
              borderRadius: "0.9rem",
              fontFamily: "var(--font-body)",
            },
          }}
        >
          <KeyProvider>
            <Snowfall />
            <Header />
            <main className="relative z-10 mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-6 sm:px-6">{children}</main>
            <footer className="relative z-10 pb-8 text-center text-xs text-ink-soft">
              Made with ❤️ for the KLM family · Nobody — not even the admin — can see who your Santa is.
            </footer>
          </KeyProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
