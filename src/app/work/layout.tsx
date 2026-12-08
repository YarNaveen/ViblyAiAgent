import type { ReactNode } from "react";
import { Aboreto, Bagel_Fat_One, Bricolage_Grotesque, Fredoka, Geist, Geist_Mono, Instrument_Serif, Inter_Tight, Onest } from "next/font/google";

/* Fonts used only by the sample websites, so the main app does not load them. */
const onest = Onest({ subsets: ["latin"], variable: "--w-onest", weight: ["300", "400", "500", "600"] });
const interTight = Inter_Tight({ subsets: ["latin"], variable: "--w-tight", weight: ["200", "300", "400", "500"] });
const geist = Geist({ subsets: ["latin"], variable: "--w-geist", weight: ["300", "400", "500"] });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--w-mono", weight: ["400", "500"] });
const aboreto = Aboreto({ subsets: ["latin"], variable: "--w-aboreto", weight: "400" });
const bagel = Bagel_Fat_One({ subsets: ["latin"], variable: "--w-bagel", weight: "400" });
const fredoka = Fredoka({ subsets: ["latin"], variable: "--w-fredoka", weight: ["400", "500", "600", "700"] });
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--w-brico", weight: ["300", "400", "500", "600", "700", "800"] });
const instrument = Instrument_Serif({ subsets: ["latin"], variable: "--w-serif", weight: "400", style: ["normal", "italic"] });

export default function WorkLayout({ children }: { children: ReactNode }) {
  const vars = [onest, interTight, geist, geistMono, aboreto, bagel, fredoka, bricolage, instrument].map((f) => f.variable).join(" ");
  return <div className={vars}>{children}</div>;
}
