/** Reusable industry marketing playbooks. The strategist and copywriter agents read these so
 *  a jewellery shop and a gym never get the same advertisement. */
export type Playbook = {
  id: string; label: string; campaigns: string[]; visualStyle: string; tone: string; mustPreserve: string;
  restrictions: string; videoBeats: string[]; hashtags: string[]; defaultTemplate: string;
};

export const PLAYBOOKS: Playbook[] = [
  {
    id: "jewellery", label: "Jewellery", defaultTemplate: "luxe",
    campaigns: ["New collection launch", "Bridal collection", "Festival promotion (Diwali, Akshaya Tritiya, Dhanteras)", "Gold & diamond showcase", "Making-charge offer"],
    visualStyle: "Luxury cinematic: dark velvet or champagne backgrounds, warm gold rim light, macro close-ups, slow camera moves, elegant serif type.",
    tone: "Premium, elegant, trustworthy", mustPreserve: "Never alter the jewellery design, stones, metal colour or weight. Use the real product photo as hero.",
    restrictions: "Do not claim purity/hallmark/certification unless the vendor provided it. Gold rate claims must be vendor-confirmed.",
    videoBeats: ["Hero product reveal with light sweep", "Macro detail close-up", "Lifestyle / bridal mood", "Offer motion graphic", "Shop name, location and CTA end card"],
    hashtags: ["#Jewellery", "#GoldJewellery", "#BridalJewellery", "#JewelleryDesign", "#Diamonds"],
  },
  {
    id: "restaurant", label: "Restaurant & Cafe", defaultTemplate: "splash",
    campaigns: ["New menu launch", "Weekend offer", "Festival menu", "Delivery promotion", "Chef's special"],
    visualStyle: "Warm, appetising, high-contrast food photography, steam and motion, bold friendly type.",
    tone: "Warm, inviting, mouth-watering", mustPreserve: "Food must look like the real dish; never add ingredients that are not in it.",
    restrictions: "Prices and delivery areas must be vendor-confirmed. No health claims.",
    videoBeats: ["Sizzle hook close-up", "Dish hero shot", "Ambience / happy customers", "Offer / price card", "Order now CTA with location"],
    hashtags: ["#Foodie", "#FoodLovers", "#Restaurant", "#Instafood", "#WeekendVibes"],
  },
  {
    id: "fashion", label: "Clothing & Fashion", defaultTemplate: "bold",
    campaigns: ["New arrivals", "Seasonal collection", "Sale campaign", "Fashion reel", "Wedding wear"],
    visualStyle: "Editorial fashion, clean studio or street backgrounds, dynamic cuts, modern sans type.",
    tone: "Trendy, confident", mustPreserve: "Do not change garment colour, print or fit.", restrictions: "Discounts must be vendor-confirmed.",
    videoBeats: ["Trend hook", "Outfit showcase", "Detail shots", "Sale / price card", "Shop CTA"],
    hashtags: ["#Fashion", "#NewArrivals", "#OOTD", "#StyleInspo", "#ShopLocal"],
  },
  {
    id: "real_estate", label: "Real Estate", defaultTemplate: "estate",
    campaigns: ["Project launch", "Property showcase", "Apartment walkthrough", "Location highlights", "Site-visit lead generation"],
    visualStyle: "Bright, airy, architectural, golden-hour exteriors, smooth drone-like moves, clean corporate type.",
    tone: "Aspirational, credible", mustPreserve: "Never invent amenities, views or features. Use real property photos.",
    restrictions: "RERA number, price, possession date and sizes must be vendor-provided. Add 'T&C apply' to offers.",
    videoBeats: ["Aerial / exterior hook", "Interior highlights", "Amenities", "Location & connectivity", "Price / site visit CTA"],
    hashtags: ["#RealEstate", "#DreamHome", "#Property", "#NewLaunch", "#HomeBuyers"],
  },
  {
    id: "gym", label: "Gym & Fitness", defaultTemplate: "bold",
    campaigns: ["Membership offer", "Transformation campaign", "Trainer introduction", "New year / summer membership"],
    visualStyle: "High energy, dark backgrounds with red/orange accents, fast cuts, heavy condensed type.",
    tone: "Energetic, motivating", mustPreserve: "Do not fabricate transformation results.",
    restrictions: "Before/after content only with written customer consent. No medical claims.",
    videoBeats: ["Energy hook", "Workout montage", "Trainers & equipment", "Membership offer", "Join now CTA"],
    hashtags: ["#Fitness", "#Gym", "#Workout", "#FitnessMotivation", "#HealthyLifestyle"],
  },
  {
    id: "salon", label: "Salon & Beauty", defaultTemplate: "minimal",
    campaigns: ["Service promotion", "New service launch", "Seasonal / bridal packages", "Appointment booking push"],
    visualStyle: "Soft pastel, glowing skin tones, elegant minimal layouts.",
    tone: "Pampering, elegant", mustPreserve: "No altered skin/body results.", restrictions: "Before/after only with customer consent.",
    videoBeats: ["Glow hook", "Service in action", "Results (consented)", "Package offer", "Book now CTA"],
    hashtags: ["#Salon", "#Beauty", "#BridalMakeup", "#SelfCare", "#Glow"],
  },
  {
    id: "general", label: "Other business", defaultTemplate: "minimal",
    campaigns: ["Product launch", "Seasonal offer", "Festival greeting", "Brand awareness", "Customer testimonial"],
    visualStyle: "Clean, modern, brand-coloured.", tone: "Friendly, professional", mustPreserve: "Keep products exactly as photographed.",
    restrictions: "Only use vendor-confirmed prices, offers, addresses and phone numbers.",
    videoBeats: ["Hook", "Product / service", "Benefit", "Offer", "CTA"],
    hashtags: ["#SmallBusiness", "#ShopLocal", "#Offer", "#NewLaunch"],
  },
];

export const INDUSTRIES = PLAYBOOKS.map((p) => ({ id: p.id, label: p.label }));
export const playbookFor = (industry: string) => PLAYBOOKS.find((p) => p.id === industry) ?? PLAYBOOKS[PLAYBOOKS.length - 1];

export function detectIndustry(text: string): string | null {
  const t = text.toLowerCase();
  if (/jewel|gold|diamond|necklace|bridal set/.test(t)) return "jewellery";
  if (/restaurant|cafe|food|biryani|kitchen|bakery|hotel/.test(t)) return "restaurant";
  if (/cloth|fashion|boutique|saree|apparel|garment/.test(t)) return "fashion";
  if (/real estate|property|apartment|builder|villa|plot/.test(t)) return "real_estate";
  if (/gym|fitness|yoga|crossfit/.test(t)) return "gym";
  if (/salon|beauty|spa|parlour|parlor|makeup/.test(t)) return "salon";
  return null;
}
