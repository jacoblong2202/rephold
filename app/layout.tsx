import type { Metadata, Viewport } from "next";
import { Barlow_Semi_Condensed, Inter, Inter_Tight } from "next/font/google";
import { ServiceWorker } from "@/components/ServiceWorker";
import { Splash } from "@/components/Splash";
import { SITE_DESCRIPTION, SITE_TAGLINE, SITE_URL } from "@/lib/site";
import "./globals.css";

const barlow = Barlow_Semi_Condensed({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

// The app itself is set in the tighter cut. The landing page and sign-in keep Inter.
const interTight = Inter_Tight({
  variable: "--font-tight",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "RepHold", template: "%s · RepHold" },
  description: SITE_TAGLINE,
  // What a shared link shows. The picture comes from app/opengraph-image.tsx.
  openGraph: {
    type: "website",
    siteName: "RepHold",
    title: `RepHold · ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    url: "/waitlist",
    locale: "en_GB",
  },
  twitter: { card: "summary_large_image", title: `RepHold · ${SITE_TAGLINE}`, description: SITE_DESCRIPTION },
  applicationName: "RepHold",
  appleWebApp: { capable: true, title: "RepHold", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={`${barlow.variable} ${inter.variable} ${interTight.variable}`}>
      <body>
        <Splash />
        <div className="ambient" aria-hidden="true" />
        {/* The app and sign-in put themselves in a phone-width column. The landing page runs wide. */}
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
