/**
 * Vibly's sample work: one demo website, posters and video reels for each kind of business.
 * The businesses are fictional samples. Photos and video footage are free stock from Pexels
 * (pexels.com/license: free to use, no attribution required); the designs, copy, posters
 * and reel edits are made with Vibly.
 */
import type { FormatId, PosterData } from "@/components/poster/engine";

export const px = (id: string, w = 1200) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${w}`;
export const pxVideo = (file: string) => `https://videos.pexels.com/video-files/${file}`;

export type WorkItem = { name: string; text: string; price?: string; photo: number };
export type WorkPoster = { template: string; format: FormatId; photo: number; data: Partial<PosterData> };
export type WorkReel = { video: number; hook: string; line: string; cta: string };

export type WorkSite = {
  slug: string;
  kind: string; // tab label
  name: string;
  label: string; // "Furniture store"
  city: string;
  /** Hero headline: [before, italic word, after] */
  title: [string, string, string];
  intro: string;
  cta: string;
  theme: { bg: string; ink: string; muted: string; accent: string; soft: string; dark: boolean; heading: string; body: string; italic: boolean; upper?: boolean };
  layout: "editorial" | "split" | "bold";
  photos: string[];
  videos: string[];
  marquee: string[];
  about: { title: string; text: string; stats: [string, string][] };
  itemsTitle: string;
  items: WorkItem[];
  quote: { text: string; who: string };
  contact: { address: string; hours: string; phone: string };
  posters: WorkPoster[];
  reels: WorkReel[];
};

const PLAYFAIR = "var(--font-playfair)", CORMORANT = "var(--font-cormorant)", JAKARTA = "var(--font-jakarta)", INTER = "var(--font-inter)",
  BEBAS = "var(--font-bebas)", POPPINS = "var(--font-poppins)", MONT = "var(--font-montserrat)", OUTFIT = "var(--font-outfit)";

export const WORK: WorkSite[] = [
  {
    slug: "home-interiors", kind: "Home", name: "Nestwell Interiors", label: "Home interiors", city: "Hyderabad",
    title: ["Homes that feel like a ", "deep breath", "."],
    intro: "Calm, light-filled interiors for apartments and villas. From the first sketch to the last cushion, we design and build it for you.",
    cta: "Book a free home visit",
    theme: { bg: "#f6f1ea", ink: "#2a241d", muted: "#7a6f62", accent: "#b0784a", soft: "#ece3d6", dark: false, heading: CORMORANT, body: JAKARTA, italic: true },
    layout: "editorial",
    photos: ["7061334", "29012619", "7836571", "10779189", "28905874", "7098014", "5998056", "12277020", "19836790", "7166645", "20348123", "4740488", "33724900", "6636254", "12488663", "29506646"],
    videos: ["5136026/5136026-sd_540_960_25fps.mp4", "5247150/5247150-sd_540_960_30fps.mp4", "7189826/7189826-sd_540_960_25fps.mp4", "7749268/7749268-sd_540_960_30fps.mp4"],
    marquee: ["Living rooms", "Modular kitchens", "Bedrooms", "Villas", "Turnkey projects", "3D walkthroughs"],
    about: { title: "Designed around the way you live", text: "We start with how your family spends a day, then plan light, storage and materials around it. You see every room in 3D before a single wall is touched.", stats: [["120+", "homes delivered"], ["45 days", "average handover"], ["10 yr", "warranty on work"]] },
    itemsTitle: "What we design",
    items: [
      { name: "Living rooms", text: "Warm, layered spaces for family evenings.", price: "From ₹2.4 L", photo: 2 },
      { name: "Modular kitchens", text: "Soft-close storage, quartz tops, task lighting.", price: "From ₹1.8 L", photo: 9 },
      { name: "Bedrooms", text: "Quiet palettes, wardrobes that fit everything.", price: "From ₹1.5 L", photo: 11 },
      { name: "Full home", text: "Turnkey design and build, one team, one bill.", price: "From ₹9 L", photo: 6 },
    ],
    quote: { text: "They listened more than they talked. Our 3 BHK finally feels like us, and it was ready a week early.", who: "Priya & Karthik · Gachibowli" },
    contact: { address: "Road No. 36, Jubilee Hills, Hyderabad", hours: "Mon–Sat · 10am–7pm", phone: "+91 90000 11111" },
    posters: [
      { template: "split", format: "4:5", photo: 2, data: { headline: "Your Dream Living Room", subheadline: "Design + build in 45 days", offer: "Free 3D design this month", cta: "Book a visit", badge: "Limited slots", colors: { primary: "#b0784a", secondary: "#2a241d", accent: "#f3d7b5" }, headingFont: "Cormorant Garamond" } },
      { template: "estate", format: "9:16", photo: 0, data: { headline: "Calm Homes, Done Right", subheadline: "Apartments · Villas · Kitchens", offer: "10-year warranty", cta: "Call today", badge: "New", colors: { primary: "#8a5a35", secondary: "#2a241d", accent: "#e9c46a" }, headingFont: "Playfair Display" } },
    ],
    reels: [
      { video: 0, hook: "Before → after in 45 days", line: "Turnkey interiors for your 3 BHK", cta: "Book a free visit" },
      { video: 1, hook: "Light. Space. Calm.", line: "Homes designed around your day", cta: "See our projects" },
      { video: 2, hook: "Your kitchen, upgraded", line: "Modular kitchens from ₹1.8 L", cta: "Get a quote" },
      { video: 3, hook: "Walk through it in 3D", line: "See every room before we build", cta: "Book now" },
    ],
  },
  {
    slug: "furniture", kind: "Furniture", name: "Oak & Ember", label: "Furniture store", city: "Bengaluru",
    title: ["Furniture made to be ", "lived with", "."],
    intro: "Solid wood sofas, chairs and tables, finished by hand in our Bengaluru workshop and delivered free across the city.",
    cta: "Shop the collection",
    theme: { bg: "#ffffff", ink: "#1b1b1b", muted: "#6b6b6b", accent: "#c4572b", soft: "#f2eee9", dark: false, heading: OUTFIT, body: INTER, italic: false, upper: false },
    layout: "bold",
    photos: ["8251544", "8251293", "8251242", "8251239", "14332475", "32710106", "35760083", "7193706", "14792098", "11474966", "7538106", "6748972", "9419359", "31658574", "17847524", "8251251"],
    videos: ["5330202/5330202-sd_540_960_25fps.mp4", "6599628/6599628-sd_540_960_25fps.mp4", "6801515/6801515-sd_540_960_30fps.mp4", "7210867/7210867-sd_540_960_24fps.mp4"],
    marquee: ["Solid teak", "Free delivery", "Made in Bengaluru", "5-year warranty", "Custom sizes", "EMI available"],
    about: { title: "Honest wood. Slow craft.", text: "Every piece starts as seasoned teak or sheesham, joined the old way and finished with natural oils. No veneer, no shortcuts, no surprises.", stats: [["8,000+", "pieces delivered"], ["4.8★", "average rating"], ["5 yr", "warranty"]] },
    itemsTitle: "Bestsellers",
    items: [
      { name: "Ember lounge chair", text: "Rust fabric, teak legs.", price: "₹18,900", photo: 5 },
      { name: "Kora dining chair", text: "Oiled ash, paper-cord seat.", price: "₹12,400", photo: 3 },
      { name: "Weave lounge pair", text: "Two cane-back lounge chairs.", price: "₹32,500", photo: 4 },
      { name: "Tide dining table", text: "Solid teak, seats six.", price: "₹46,000", photo: 11 },
    ],
    quote: { text: "The sofa is even better in person. Delivery team assembled it and took the packaging away.", who: "Ananya R. · Indiranagar" },
    contact: { address: "80 Feet Road, Koramangala, Bengaluru", hours: "Every day · 11am–9pm", phone: "+91 90000 22222" },
    posters: [
      { template: "minimal", format: "4:5", photo: 5, data: { headline: "The Ember Chair", subheadline: "Solid teak · Rust fabric", offer: "₹18,900 · Free delivery", cta: "Shop now", badge: "Bestseller", colors: { primary: "#c4572b", secondary: "#1b1b1b", accent: "#f2c9a0" }, headingFont: "Montserrat" } },
      { template: "bold", format: "9:16", photo: 1, data: { headline: "Big Sofa Sale", subheadline: "Sofas · Chairs · Tables", offer: "Up to 30% OFF", cta: "Visit store", badge: "This weekend", colors: { primary: "#c4572b", secondary: "#141414", accent: "#ffd43b" }, headingFont: "Bebas Neue" } },
    ],
    reels: [
      { video: 0, hook: "Made by hand, made to last", line: "Solid teak furniture from ₹9,900", cta: "Shop now" },
      { video: 1, hook: "Sofa sale is ON", line: "Up to 30% off this weekend", cta: "Visit store" },
      { video: 2, hook: "Your corner, upgraded", line: "Armchairs that fit any room", cta: "Browse chairs" },
      { video: 3, hook: "Delivered & assembled free", line: "Across Bengaluru in 5 days", cta: "Order today" },
    ],
  },
  {
    slug: "health-clinic", kind: "Health", name: "Sunrise Family Clinic", label: "Health clinic", city: "Pune",
    title: ["Care that starts with ", "listening", "."],
    intro: "Family doctors, paediatrics and preventive check-ups under one roof. Same-day appointments and reports on WhatsApp.",
    cta: "Book an appointment",
    theme: { bg: "#f2f7f5", ink: "#0f2e2a", muted: "#5a706c", accent: "#1f8a70", soft: "#dcebe6", dark: false, heading: JAKARTA, body: INTER, italic: false },
    layout: "split",
    photos: ["37695696", "7578797", "6129441", "39192333", "7789616", "14267573", "33857823", "9562136", "5738735", "6762869", "27298085", "38250867", "33525563", "8172601", "6923486", "12982208"],
    videos: ["4535113/4535113-sd_540_960_25fps.mp4", "4535145/4535145-sd_540_960_25fps.mp4", "5025988/5025988-sd_540_960_25fps.mp4", "6019963/6019963-sd_540_960_25fps.mp4"],
    marquee: ["Family medicine", "Paediatrics", "Health check-ups", "Dental care", "Diagnostics", "Teleconsults"],
    about: { title: "A clinic that knows your family", text: "The same doctor sees you every visit, keeps your history and calls back with results. Clear advice, fair prices and no rushing.", stats: [["15 yrs", "caring for Pune"], ["30 min", "average wait"], ["24 h", "report turnaround"]] },
    itemsTitle: "Our services",
    items: [
      { name: "General medicine", text: "Fevers, infections, BP, diabetes and follow-ups.", price: "₹500", photo: 9 },
      { name: "Heart & BP clinic", text: "ECG, BP tracking and cardiac risk checks.", price: "₹700", photo: 11 },
      { name: "Full body check-up", text: "60+ tests with a doctor review included.", price: "₹2,499", photo: 7 },
      { name: "Elder & physio care", text: "Home visits, mobility and pain care.", price: "From ₹800", photo: 12 },
    ],
    quote: { text: "Dr. Mehta explained everything to my mother in Marathi and followed up the next day. That is rare.", who: "Sneha K. · Kothrud" },
    contact: { address: "FC Road, Shivajinagar, Pune", hours: "Mon–Sat · 8am–9pm · Sun · 9am–1pm", phone: "+91 90000 33333" },
    posters: [
      { template: "split", format: "4:5", photo: 1, data: { headline: "Full Body Check-up", subheadline: "60+ tests · doctor review", offer: "₹2,499 only", cta: "Book today", badge: "Health month", colors: { primary: "#1f8a70", secondary: "#0f2e2a", accent: "#ffd166" }, headingFont: "Montserrat" } },
      { template: "story", format: "9:16", photo: 5, data: { headline: "Vaccines Due?", subheadline: "Child care clinic · same-day slots", offer: "Free growth check", cta: "WhatsApp us", badge: "", colors: { primary: "#1f8a70", secondary: "#082320", accent: "#7ee0a8" }, headingFont: "Poppins" } },
    ],
    reels: [
      { video: 0, hook: "Feel better, every day", line: "Yoga & wellness programs for families", cta: "Join a class" },
      { video: 1, hook: "Stretch. Breathe. Heal.", line: "Back pain physio from ₹700", cta: "Book a session" },
      { video: 2, hook: "Your yearly check-up", line: "60+ tests for ₹2,499", cta: "Book now" },
      { video: 3, hook: "Healthy starts here", line: "Same-day doctor appointments", cta: "Call the clinic" },
    ],
  },
  {
    slug: "portfolio", kind: "Portfolio", name: "Aarav Mehta", label: "Photographer portfolio", city: "Mumbai",
    title: ["I photograph people as they ", "really", " are."],
    intro: "Portrait, fashion and brand photographer based in Mumbai. Available for campaigns, editorials and weddings across India.",
    cta: "Check availability",
    theme: { bg: "#0d0d0d", ink: "#f4f1ec", muted: "#9a958d", accent: "#e8b04b", soft: "#1b1a18", dark: true, heading: PLAYFAIR, body: INTER, italic: true },
    layout: "editorial",
    photos: ["33273434", "27665348", "34921744", "31743090", "15649980", "32794666", "37148308", "17065356", "34867545", "19231623", "39283772", "30133734"],
    videos: ["4994145/4994145-sd_540_960_25fps.mp4", "6238401/6238401-sd_540_960_25fps.mp4", "7010276/7010276-sd_540_960_24fps.mp4", "7010293/7010293-sd_540_960_24fps.mp4"],
    marquee: ["Portraits", "Fashion editorials", "Brand campaigns", "Weddings", "Studio & location", "Mumbai · Worldwide"],
    about: { title: "Quiet direction, honest frames", text: "I keep shoots calm and unhurried, so people stop posing and start being themselves. That is where the best pictures come from.", stats: [["9 yrs", "behind the camera"], ["60+", "brands shot"], ["3", "magazine covers"]] },
    itemsTitle: "Selected work",
    items: [
      { name: "Monsoon editorial", text: "Fashion · 2026", photo: 1 },
      { name: "Studio portraits", text: "Portrait · 2026", photo: 2 },
      { name: "Street stories", text: "Personal · 2025", photo: 3 },
      { name: "Brand campaign", text: "Commercial · 2025", photo: 5 },
    ],
    quote: { text: "Aarav made our whole team relax in five minutes. The campaign images outperformed everything we've run.", who: "Marketing lead · D2C skincare brand" },
    contact: { address: "Studio 4, Bandra West, Mumbai", hours: "By appointment", phone: "+91 90000 44444" },
    posters: [
      { template: "minimal", format: "4:5", photo: 2, data: { headline: "Portrait Sessions", subheadline: "Studio · 1 hour · 10 edits", offer: "₹6,500 per session", cta: "Book a slot", badge: "Bookings open", colors: { primary: "#e8b04b", secondary: "#0d0d0d", accent: "#f4f1ec" }, headingFont: "Playfair Display" } },
      { template: "luxe", format: "9:16", photo: 1, data: { headline: "Wedding Season 2027", subheadline: "Candid · Portraits · Films", offer: "Early bird 15% off", cta: "DM to book", badge: "Limited dates", colors: { primary: "#e8b04b", secondary: "#0d0d0d", accent: "#e8b04b" }, headingFont: "Cormorant Garamond" } },
    ],
    reels: [
      { video: 0, hook: "Behind the shoot", line: "Studio portraits in Bandra", cta: "Book a session" },
      { video: 1, hook: "Light is everything", line: "Fashion & brand campaigns", cta: "See portfolio" },
      { video: 2, hook: "Be yourself. I'll do the rest.", line: "Portraits that feel like you", cta: "Check dates" },
      { video: 3, hook: "Wedding dates opening", line: "Candid photos + films", cta: "DM to book" },
    ],
  },
  {
    slug: "restaurant", kind: "Restaurant", name: "Saffron Table", label: "Restaurant", city: "Hyderabad",
    title: ["Slow food, ", "bold", " flavours."],
    intro: "Modern Indian plates built on old family recipes. Dinner, weekend brunch and a chef's table for eight.",
    cta: "Reserve a table",
    theme: { bg: "#140f0c", ink: "#f6ede3", muted: "#b5a491", accent: "#e0912f", soft: "#211915", dark: true, heading: CORMORANT, body: JAKARTA, italic: true },
    layout: "editorial",
    photos: ["34723813", "24245839", "24186303", "20150680", "31815435", "28616663", "27582699", "29320545", "27588118", "8112966", "18812048", "36430088", "19535906", "36747296", "36747300", "36701470", "18510834", "39700220", "11689788", "3338537"],
    videos: ["5708478/5708478-sd_540_960_25fps.mp4", "6221658/6221658-sd_540_960_24fps.mp4", "6222175/6222175-sd_540_960_24fps.mp4", "8765134/8765134-sd_540_960_25fps.mp4"],
    marquee: ["Chef's tasting menu", "Weekend brunch", "Private dining", "Cocktails", "Family recipes", "Jubilee Hills"],
    about: { title: "Recipes from three generations", text: "Our chef cooks the dishes her grandmother made in Lucknow, plated for today. Spices are ground every morning; nothing comes from a packet.", stats: [["2019", "since"], ["4.7★", "on Google"], ["8 seats", "chef's table"]] },
    itemsTitle: "From the menu",
    items: [
      { name: "Saffron prawns", text: "Kokum butter, curry leaf crumb.", price: "₹780", photo: 1 },
      { name: "Galouti on toast", text: "Smoked lamb, mint, onion pickle.", price: "₹690", photo: 2 },
      { name: "Lamb shank nihari", text: "Twelve-hour braise, sheermal.", price: "₹950", photo: 3 },
      { name: "Garden thali", text: "Seasonal greens, dal, pickles.", price: "₹620", photo: 4 },
    ],
    quote: { text: "The nihari alone is worth the drive across town. Service was warm without hovering.", who: "Food critic · Deccan weekly" },
    contact: { address: "Road No. 10, Jubilee Hills, Hyderabad", hours: "Tue–Sun · 12–3:30pm · 7–11:30pm", phone: "+91 90000 55555" },
    posters: [
      { template: "splash", format: "1:1", photo: 1, data: { headline: "Weekend Brunch", subheadline: "Live counters · bottomless chai", offer: "₹1,299 per person", cta: "Reserve now", badge: "Sat & Sun", colors: { primary: "#e0912f", secondary: "#140f0c", accent: "#ffd43b" }, headingFont: "Poppins", businessName: "Saffron Table" } },
      { template: "luxe", format: "4:5", photo: 0, data: { headline: "Chef's Table", subheadline: "8 courses · 8 seats · Fridays", offer: "₹3,500 per guest", cta: "Book your seat", badge: "Members first", colors: { primary: "#e0912f", secondary: "#140f0c", accent: "#e9c46a" }, headingFont: "Cormorant Garamond" } },
    ],
    reels: [
      { video: 0, hook: "Plated with patience", line: "Modern Indian, Jubilee Hills", cta: "Reserve a table" },
      { video: 1, hook: "Fresh from our kitchen", line: "Spices ground every morning", cta: "See the menu" },
      { video: 2, hook: "Weekend brunch is back", line: "₹1,299 · live counters", cta: "Book now" },
      { video: 3, hook: "Chef's table Fridays", line: "8 courses, 8 seats", cta: "Grab a seat" },
    ],
  },
  {
    slug: "cafe", kind: "Café", name: "Koki Coffee & Co.", label: "Café", city: "Chennai",
    title: ["Good coffee. ", "Slow", " mornings."],
    intro: "Specialty coffee from Chikmagalur estates, fresh bakes every morning and a sunny corner to sit as long as you like.",
    cta: "See the menu",
    theme: { bg: "#fbf3e6", ink: "#3a2316", muted: "#8a6a55", accent: "#d4622a", soft: "#f2e2c9", dark: false, heading: POPPINS, body: POPPINS, italic: false },
    layout: "split",
    photos: ["5047002", "8508779", "33333707", "36765306", "3943179", "9500259", "33217892", "5242835", "32927777", "9789456", "16541078", "5689498", "4927237", "35667656", "40408093", "29517896", "37174129", "8376471", "20825644", "26730484"],
    videos: ["7488723/7488723-sd_540_960_24fps.mp4", "20018950/20018950-hd_720_1280_24fps.mp4", "13737156/13737156-hd_720_1280_24fps.mp4", "13736673/13736673-hd_720_1280_24fps.mp4"],
    marquee: ["Single-origin pour-overs", "Cold brew", "Fresh croissants", "Free Wi-Fi", "Pet friendly", "Besant Nagar"],
    about: { title: "From the estate to your cup", text: "We buy directly from three family farms in Chikmagalur and roast in small batches every week, so every cup tastes like it should.", stats: [["3", "partner farms"], ["Weekly", "fresh roasts"], ["7am", "doors open"]] },
    itemsTitle: "Our menu",
    items: [
      { name: "Flat white", text: "Double shot, silky milk.", price: "₹220", photo: 10 },
      { name: "Iced latte", text: "House espresso, cold milk.", price: "₹240", photo: 6 },
      { name: "Vanilla cold foam", text: "Cold brew, sweet cream.", price: "₹260", photo: 7 },
      { name: "Café art special", text: "Ask the barista for today's pour.", price: "₹230", photo: 13 },
    ],
    quote: { text: "My favourite place to work from. Great coffee, kind people, and they never rush you out.", who: "Rahul S. · Besant Nagar" },
    contact: { address: "2nd Avenue, Besant Nagar, Chennai", hours: "Every day · 7am–10pm", phone: "+91 90000 66666" },
    posters: [
      { template: "story", format: "9:16", photo: 4, data: { headline: "Iced Latte Season", subheadline: "Cold brew · iced lattes · cold foam", offer: "2nd cup at 50%", cta: "Visit today", badge: "", colors: { primary: "#d4622a", secondary: "#3a2316", accent: "#ffd43b" }, headingFont: "Poppins" } },
      { template: "splash", format: "1:1", photo: 1, data: { headline: "Morning Combo", subheadline: "Flat white + butter croissant", offer: "₹299 till 11am", cta: "Grab yours", badge: "Daily", colors: { primary: "#d4622a", secondary: "#3a2316", accent: "#ffd43b" }, headingFont: "Poppins", businessName: "Koki Coffee & Co." } },
    ],
    reels: [
      { video: 0, hook: "Your 7am ritual", line: "Fresh roasts every week", cta: "Visit us" },
      { video: 1, hook: "Watch it pour", line: "Latte art by our baristas", cta: "See menu" },
      { video: 2, hook: "Order. Sip. Stay.", line: "Free Wi-Fi, all-day seats", cta: "Come over" },
      { video: 3, hook: "Ground fresh for you", line: "Chikmagalur single origins", cta: "Taste it" },
    ],
  },
  {
    slug: "fashion", kind: "Fashion", name: "Vastra Studio", label: "Fashion label", city: "Delhi",
    title: ["Wear it ", "like you mean it", "."],
    intro: "Contemporary Indian wear, cut in small batches. Statement co-ords, easy silks and tailoring that moves with you.",
    cta: "Shop new arrivals",
    theme: { bg: "#f3f0ec", ink: "#111111", muted: "#6d6a66", accent: "#a3123a", soft: "#e6e0d9", dark: false, heading: BEBAS, body: MONT, italic: false, upper: true },
    layout: "bold",
    photos: ["8151760", "6543905", "1036623", "8183939", "12629686", "16527214", "8152090", "8152390", "6543909", "11615593", "7515729", "8762181", "36581188", "1456733", "39316280", "35568697", "22432991", "36364968", "5706269", "17938771", "15557047", "267278", "4271576", "8453648"],
    videos: ["8031644/8031644-sd_540_960_24fps.mp4", "8047343/8047343-sd_540_960_25fps.mp4", "8478619/8478619-sd_540_960_24fps.mp4", "8478627/8478627-sd_540_960_24fps.mp4"],
    marquee: ["New season", "Small batches", "Made in Delhi", "Free returns", "Custom fits", "Cash on delivery"],
    about: { title: "Fewer pieces, better made", text: "We design two small collections a year and stitch them in our own Okhla studio, so every seam is checked and nothing ends up in landfill.", stats: [["2", "drops a year"], ["100%", "made in-house"], ["7 days", "free returns"]] },
    itemsTitle: "New arrivals",
    items: [
      { name: "Crimson power suit", text: "Wool blend, tailored fit.", price: "₹8,900", photo: 0 },
      { name: "Midnight co-ord", text: "Crepe, relaxed cut.", price: "₹5,400", photo: 1 },
      { name: "Monochrome set", text: "Black tailoring, wide leg.", price: "₹6,200", photo: 2 },
      { name: "Silk evening drape", text: "Pure silk, hand-finished.", price: "₹7,500", photo: 5 },
    ],
    quote: { text: "The fit is unreal and the fabric feels expensive. Got compliments all night.", who: "Meher A. · South Delhi" },
    contact: { address: "Shahpur Jat, New Delhi", hours: "Tue–Sun · 11am–8pm", phone: "+91 90000 77777" },
    posters: [
      { template: "bold", format: "9:16", photo: 0, data: { headline: "New Season Drop", subheadline: "Suits · Co-ords · Silks", offer: "Flat 20% off", cta: "Shop now", badge: "48 hours", colors: { primary: "#a3123a", secondary: "#111111", accent: "#ffd43b" }, headingFont: "Bebas Neue" } },
      { template: "split", format: "4:5", photo: 2, data: { headline: "Monochrome Edit", subheadline: "Tailoring that moves with you", offer: "From ₹5,400", cta: "Visit studio", badge: "Collection 2027", colors: { primary: "#111111", secondary: "#a3123a", accent: "#f3f0ec" }, headingFont: "Bebas Neue" } },
    ],
    reels: [
      { video: 0, hook: "The new drop is here", line: "Small batch · made in Delhi", cta: "Shop now" },
      { video: 1, hook: "Dress like you mean it", line: "Co-ords from ₹5,400", cta: "See the edit" },
      { video: 2, hook: "One look, three ways", line: "Styling the crimson suit", cta: "Shop the look" },
      { video: 3, hook: "48-hour sale", line: "Flat 20% off everything", cta: "Order today" },
    ],
  },
];

export const workBySlug = (slug: string) => WORK.find((w) => w.slug === slug);
