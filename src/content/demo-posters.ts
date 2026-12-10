/**
 * Sample posters and social media posts for every business type in the Demo tab. They are made
 * with Vibly's own poster templates on free Pexels photos (pexels.com/license: free for business
 * use, no credit needed). The studio page (/demos/studio, development only) renders them to PNG
 * files in public/demo-posters and registers them as demo media.
 * No prices anywhere: costs are discussed with each business personally.
 */
import type { FormatId, PosterData } from "@/components/poster/engine";

export type DemoPosterSpec = {
  file: string; // public/demo-posters/<file>.png
  title: string;
  industry: "jewellery" | "restaurant" | "fashion" | "real_estate" | "gym" | "salon" | "general";
  resource: "poster" | "post";
  format: FormatId;
  template: string;
  photo: string; // Pexels photo id
  data: Partial<PosterData>;
};

type Brand = Pick<PosterData, "businessName" | "contact" | "colors" | "headingFont" | "bodyFont">;
const BRAND: Record<DemoPosterSpec["industry"], Brand> = {
  jewellery: { businessName: "Swarna Jewellers", contact: "Abids, Hyderabad", colors: { primary: "#8C1D40", secondary: "#1A0F0A", accent: "#E9C46A" }, headingFont: "Playfair Display", bodyFont: "Inter" },
  restaurant: { businessName: "Spice Route Kitchen", contact: "Jubilee Hills, Hyderabad", colors: { primary: "#C2410C", secondary: "#2A0D02", accent: "#FBBF24" }, headingFont: "Poppins", bodyFont: "Inter" },
  fashion: { businessName: "Vastra Boutique", contact: "Banjara Hills, Hyderabad", colors: { primary: "#7C3AED", secondary: "#141021", accent: "#F472B6" }, headingFont: "Bebas Neue", bodyFont: "Montserrat" },
  real_estate: { businessName: "Skyline Homes", contact: "Gachibowli, Hyderabad", colors: { primary: "#1F4E79", secondary: "#0B1A2B", accent: "#7FB3D5" }, headingFont: "Montserrat", bodyFont: "Inter" },
  gym: { businessName: "Iron Pulse Fitness", contact: "Kondapur, Hyderabad", colors: { primary: "#E10600", secondary: "#0A0A0A", accent: "#FF7A00" }, headingFont: "Bebas Neue", bodyFont: "Poppins" },
  salon: { businessName: "Glow Studio Salon", contact: "Madhapur, Hyderabad", colors: { primary: "#B83280", secondary: "#2B0F1E", accent: "#F2A7C3" }, headingFont: "Cormorant Garamond", bodyFont: "Poppins" },
  general: { businessName: "Your Business", contact: "Hyderabad", colors: { primary: "#2563EB", secondary: "#0F1B2D", accent: "#38BDF8" }, headingFont: "Plus Jakarta Sans", bodyFont: "Inter" },
};

type Row = [file: string, industry: DemoPosterSpec["industry"], resource: DemoPosterSpec["resource"], template: string, photo: string, headline: string, subheadline: string, offer: string, cta: string, badge: string];
const ROWS: Row[] = [
  // Jewellery
  ["jewellery-bridal", "jewellery", "poster", "luxe", "1458867", "Bridal Gold Collection", "Handcrafted heirlooms for your big day", "New designs in store", "Visit Today", "Wedding Season"],
  ["jewellery-festive", "jewellery", "poster", "festive", "1616096", "Festive Jewellery Week", "Gold, silver and temple jewellery", "Free cleaning with every visit", "Explore Now", "Festival Special"],
  ["jewellery-diamonds", "jewellery", "poster", "minimal", "10983780", "Everyday Diamonds", "Light, elegant pieces for daily wear", "Certified diamonds", "Book a Viewing", "New Arrivals"],
  ["jewellery-rings", "jewellery", "post", "luxe", "3266703", "Engagement Rings", "Find the one that says forever", "Custom sizing available", "DM to Book", "Love Edit"],
  ["jewellery-studs", "jewellery", "post", "split", "2735970", "Diamond Studs", "Simple sparkle, every day", "Gift-ready packaging", "Shop Now", "Bestseller"],
  ["jewellery-bangles", "jewellery", "post", "festive", "1191531", "Bangles & Bracelets", "Stack them, gift them, love them", "Many designs to choose from", "Visit Us", "Trending"],
  // Restaurant & cafe
  ["restaurant-feast", "restaurant", "poster", "splash", "34723813", "Weekend Family Feast", "Slow-cooked favourites, served hot", "Table booking open", "Reserve Now", "This Weekend"],
  ["restaurant-dinner", "restaurant", "poster", "festive", "24245839", "Dinner Nights", "Live music every Friday", "Family seating available", "Book a Table", "Every Friday"],
  ["restaurant-chef", "restaurant", "poster", "split", "24186303", "Chef's Specials", "New dishes every week", "Fresh, local ingredients", "Taste Today", "New Menu"],
  ["restaurant-fresh", "restaurant", "post", "splash", "20150680", "Fresh From Our Kitchen", "Made the moment you order", "Order on WhatsApp", "Order Now", "Hot & Fresh"],
  ["restaurant-coffee", "restaurant", "post", "minimal", "5047002", "Coffee & Conversations", "Your neighbourhood café", "Freshly roasted beans", "Drop In", "Open Daily"],
  ["restaurant-order", "restaurant", "post", "bold", "31815435", "Order on WhatsApp", "Home delivery in your area", "Quick, hot delivery", "Message Us", "Delivery"],
  // Fashion
  ["fashion-season", "fashion", "poster", "bold", "8151760", "New Season Edit", "Fresh styles just landed", "Limited pieces", "Shop the Edit", "Just In"],
  ["fashion-festive", "fashion", "poster", "split", "6543905", "Festive Collection", "Sarees, lehengas and more", "Custom fittings", "Visit Store", "Festive"],
  ["fashion-elegance", "fashion", "poster", "minimal", "1036623", "Everyday Elegance", "Comfort that looks good", "Sizes XS to 3XL", "Shop Now", "Essentials"],
  ["fashion-wedding", "fashion", "post", "bold", "8183939", "Wedding Wear", "Look your best on the big day", "Book a styling session", "DM Us", "Bridal"],
  ["fashion-designer", "fashion", "post", "luxe", "12629686", "Designer Wear", "Handpicked pieces for you", "Exclusive designs", "Explore", "Premium"],
  ["fashion-tailoring", "fashion", "post", "split", "16527214", "Custom Tailoring", "Made to your measurements", "Ready in days", "Book a Fitting", "Made for You"],
  // Real estate & interiors
  ["realestate-homes", "real_estate", "poster", "estate", "7061334", "2 & 3 BHK Homes", "Spacious homes near the IT hub", "Site visits every day", "Book a Visit", "Now Selling"],
  ["realestate-ready", "real_estate", "poster", "split", "29012619", "Ready to Move In", "Bright homes, great location", "Home loan help available", "Call Today", "Ready Homes"],
  ["realestate-interiors", "real_estate", "poster", "minimal", "7836571", "Design Your Dream Home", "Interiors planned room by room", "Free design consultation", "Get Started", "Interiors"],
  ["realestate-visit", "real_estate", "post", "estate", "10779189", "Site Visit This Weekend", "See the homes in person", "Free pick-up and drop", "Book Now", "This Weekend"],
  ["realestate-living", "real_estate", "post", "split", "8251544", "Modern Living Spaces", "Furniture that fits your home", "Made to order", "Explore", "New Designs"],
  ["realestate-villas", "real_estate", "post", "luxe", "28905874", "Luxury Villas", "Private, peaceful, premium", "Limited units", "Enquire Now", "Premium"],
  // Gym & fitness
  ["gym-strength", "gym", "poster", "bold", "841130", "Get Stronger", "Coached strength training", "Free trial session", "Join Today", "New Batch"],
  ["gym-transform", "gym", "poster", "story", "1229356", "12-Week Transformation", "Training plus diet guidance", "Personal coaching", "Start Now", "Limited Seats"],
  ["gym-classes", "gym", "poster", "split", "1552242", "Group Classes", "HIIT, battle ropes and more", "Morning and evening slots", "Book a Class", "Every Day"],
  ["gym-trial", "gym", "post", "bold", "2261477", "Free Trial Week", "Try the gym before you join", "All equipment access", "Claim Now", "Free Trial"],
  ["gym-women", "gym", "post", "minimal", "3076509", "Women's Fitness", "Friendly coaches, safe space", "Yoga and strength", "Join Us", "Women Only"],
  ["gym-weights", "gym", "post", "split", "949126", "Lift With Us", "Modern equipment, expert trainers", "Open early till late", "Visit Today", "Open 5am"],
  // Salon & spa
  ["salon-bridal", "salon", "poster", "luxe", "3065171", "Bridal Glow", "Hair and makeup for your big day", "Trial session available", "Book Now", "Wedding Season"],
  ["salon-spa", "salon", "poster", "minimal", "3997993", "Relax & Unwind", "Spa and massage therapies", "Couples packages", "Book a Session", "Self Care"],
  ["salon-hair", "salon", "poster", "split", "3993467", "Hair Makeovers", "Cuts, colour and styling", "Expert stylists", "Book Today", "New Look"],
  ["salon-cut", "salon", "post", "minimal", "7755216", "Fresh Cut Friday", "Walk in, walk out confident", "No waiting with booking", "Book a Slot", "Every Friday"],
  ["salon-care", "salon", "post", "luxe", "3993449", "Hair Spa Ritual", "Deep care for healthy hair", "Organic products", "Pamper Yourself", "Bestseller"],
  ["salon-grooming", "salon", "post", "bold", "1813272", "Men's Grooming", "Haircut, beard and styling", "Open 7 days", "Walk In", "For Him"],
  // Any business
  ["general-online", "general", "poster", "split", "33273434", "Now Online", "Find us, call us, order on WhatsApp", "Open 7 days a week", "Visit Us", "We're Live"],
  ["general-grand", "general", "poster", "festive", "27665348", "Grand Opening", "Come celebrate with us", "Special welcome gifts", "See You There", "Opening Soon"],
  ["general-care", "general", "poster", "minimal", "37695696", "Care You Can Trust", "Friendly experts near you", "Book an appointment", "Call Today", "Trusted"],
  ["general-thanks", "general", "post", "splash", "34921744", "Thank You, Customers", "We are grateful for every visit", "Your support means everything", "Visit Again", "Thank You"],
  ["general-festival", "general", "post", "festive", "31743090", "Festival Greetings", "Wishing you joy and prosperity", "From our family to yours", "Celebrate", "Festive"],
  ["general-review", "general", "post", "bold", "15649980", "Loved by Locals", "See why customers keep coming back", "Read our reviews", "Find Us", "Top Rated"],
];

export const DEMO_POSTERS: DemoPosterSpec[] = ROWS.map(([file, industry, resource, template, photo, headline, subheadline, offer, cta, badge]) => ({
  file, title: headline, industry, resource, template, photo, format: resource === "poster" ? "4:5" : "1:1",
  data: { ...BRAND[industry], headline, subheadline, offer, cta, badge },
}));

/** The 7 sample websites, shown in the Demo tab under Websites. */
export const DEMO_WEBSITES: { slug: string; title: string; industry: string }[] = [
  { slug: "restaurant", title: "Saffron Table · Restaurant", industry: "restaurant" },
  { slug: "cafe", title: "Koki Coffee & Co. · Café", industry: "cafe" },
  { slug: "fashion", title: "Vastra Studio · Fashion label", industry: "fashion" },
  { slug: "home-interiors", title: "Nestwell Interiors · Home interiors", industry: "furniture" },
  { slug: "furniture", title: "Oak & Ember · Furniture store", industry: "furniture" },
  { slug: "health-clinic", title: "Sunrise Family Clinic · Health clinic", industry: "healthcare" },
  { slug: "portfolio", title: "Aarav Mehta · Photographer portfolio", industry: "general" },
  { slug: "jewellery", title: "Swarnika Fine Jewellery · Jewellery", industry: "jewellery" },
  { slug: "school", title: "Brightwings School · School", industry: "education" },
  { slug: "fitness", title: "Forge Fitness Club · Gym & fitness", industry: "gym" },
];
