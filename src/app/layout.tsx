import type { Metadata, Viewport } from "next";
import { Inter, Manrope, Outfit, Plus_Jakarta_Sans, Playfair_Display, Poppins, Bebas_Neue, Cormorant_Garamond, Montserrat } from "next/font/google";
import "./globals.css";
import { DemoBoot } from "@/demo/boot";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit", weight: ["300", "400", "500", "600", "700"] });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", weight: ["400", "500", "600", "700"] });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", weight: ["300", "400", "500", "600", "700", "800"] });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", weight: ["400", "600", "700", "800"] });
const poppins = Poppins({ subsets: ["latin"], variable: "--font-poppins", weight: ["400", "500", "600", "700", "800"] });
const bebas = Bebas_Neue({ subsets: ["latin"], variable: "--font-bebas", weight: "400" });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], variable: "--font-cormorant", weight: ["400", "500", "600", "700"] });
const montserrat = Montserrat({ subsets: ["latin"], variable: "--font-montserrat", weight: ["400", "500", "600", "700", "800"] });

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  title: "Vibly · Your AI Marketing Team",
  description: "Find local businesses, reach out with AI and collect their details.",
  robots: { index: false, follow: false },
  applicationName: "Vibly",
  // Home-screen app on iPhone/iPad (the manifest is added by the team app and login page only).
  appleWebApp: { capable: true, title: "Vibly", statusBarStyle: "default" },
  icons: {
    icon: [{ url: `${BASE}/favicon.ico` }, { url: `${BASE}/icons/icon-192.png`, type: "image/png", sizes: "192x192" }],
    apple: [{ url: `${BASE}/icons/apple-touch-icon.png`, sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#eef2f9" }, { media: "(prefers-color-scheme: dark)", color: "#0f1b2d" }],
};

const themeScript = `try{var t=localStorage.getItem('theme');if(t==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={[inter, outfit, manrope, jakarta, playfair, poppins, bebas, cormorant, montserrat].map((f) => f.variable).join(" ")}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body><DemoBoot />{children}</body>
    </html>
  );
}
