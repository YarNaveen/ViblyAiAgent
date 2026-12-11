import { websiteMatch, OUR_WEBSITE, websiteLinks } from "./websites";

/**
 * The first outreach email, in the house style (approved format):
 *   1. Right at the top: the matching sample website and Vibly's own website.
 *   2. A short, friendly story about how a customer finds a business like theirs.
 *   3. Why a website matters and why short videos matter (with one light joke).
 *   4. What Vibly can do, how it works.
 *   5. More websites we built (related to their business), the closing and signature.
 * The structure is fixed here. The story and closing are written by the AI for each business when
 * it is on (so no two emails are the same), or come from the industry preset below. Never contains
 * prices, invented facts or numbers.
 */

export type Industry = {
  key: string; emoji: string; noun: string; plural: string;
  /** "Tonight someone in Kokapet is hungry…": how a customer looks for a business like this. */
  story: (n: string, area: string) => string;
  /** The light joke in "It's open 24/7. …". */
  funny: string;
  /** What fits in the one link they can share. */
  oneLink: string;
  /** "People scroll fast, but …" */
  videoStop: string;
  /** "A video shows what a photo can't: …" */
  videoShows: string;
  services: { poster: string; video: string; website: string; ideas: string };
  closing: (n: string) => string;
};

const P = (key: string, emoji: string, noun: string, plural: string, o: Omit<Industry, "key" | "emoji" | "noun" | "plural">): Industry => ({ key, emoji, noun, plural, ...o });
const where = (area: string) => (area ? ` in ${area}` : " nearby");

export const INDUSTRIES: [RegExp, Industry][] = [
  [/cafe|café|coffee|tea|juice|dessert|ice ?cream/i, P("cafe", "☕", "café", "cafés", {
    story: (n, a) => `This evening someone${where(a)} is craving a good coffee. They pick up their phone, type *"café near me"*, and choose from what they can **see**. If ${n} isn't there with your menu, photos and a cosy video, they may end up at another café, even if your coffee is the best around!`,
    funny: "No coffee breaks needed ☕😄",
    oneLink: "menu, photos, location and WhatsApp button",
    videoStop: `a latte being poured or a cosy corner on screen makes them stop and say, *"Let's go there this evening!"*`,
    videoShows: "the aroma, the music, the cosy vibe",
    services: { poster: "new drinks, offers and festive specials", video: "your coffee, food and café vibe", website: "menu, location and one-tap contact", ideas: "weekends, festivals and new launches" },
    closing: (n) => `Let's help more people discover ${n}, and give them one more reason to stop by for their favourite cup ☕`,
  })],
  [/bakery|cake|sweet|confection|patisserie/i, P("bakery", "🎂", "bakery", "bakeries", {
    story: (n, a) => `Someone${where(a)} has a birthday tomorrow and needs a cake, fast! They search *"cake shop near me"* and choose from what they can **see**. If ${n} isn't there with photos of your fresh bakes and an easy way to order, they may order from someone else, even if your cakes are the tastiest in town!`,
    funny: "It takes cake orders even while your oven is busy 🎂😄",
    oneLink: "cakes, menu, photos, location and WhatsApp ordering",
    videoStop: `a cake being decorated on screen makes them stop and say, *"I want that one!"*`,
    videoShows: "the freshness, the colours, the care that goes into every bake",
    services: { poster: "new flavours, festival specials and celebrations", video: "fresh bakes, decorating and your shop", website: "menu, photos and one-tap WhatsApp orders", ideas: "birthdays, festivals and seasonal specials" },
    closing: (n) => `Let's help more people discover ${n}, and make you their first choice for every celebration 🎂`,
  })],
  [/restaurant|food|biryani|dhaba|hotel|kitchen|meal|tiffin|dining|eatery|mess/i, P("restaurant", "🍽️", "restaurant", "restaurants", {
    story: (n, a) => `Tonight someone${where(a)} is hungry. They pick up their phone, type *"restaurants near me"*, and choose from what they can **see**. If ${n} isn't there with a menu, photos and a video, they may walk into someone else's restaurant, even if your food is the best on the street!`,
    funny: "It never takes a day off, and it never burns the biryani 😄",
    oneLink: "menu, photos, location and WhatsApp button",
    videoStop: `a sizzling dish on screen makes them stop and say, *"Let's eat there today!"*`,
    videoShows: "the taste, the buzz, the vibe",
    services: { poster: "offers, new dishes and festival menus", video: "your dishes, kitchen and dining experience", website: "menu, location and one-tap contact", ideas: "weekends, festivals and new launches" },
    closing: (n) => `Let's help more people discover ${n}, and give them one more reason to come hungry 🍛`,
  })],
  [/jewel|gold|silver|diamond|ornament|pearl/i, P("jewellery", "💍", "jewellery store", "jewellery stores", {
    story: (n, a) => `A family${where(a)} is planning a wedding. Before visiting any store, they browse collections on their phone and shortlist the ones they like. If ${n} isn't there with your designs and a showcase video, they may walk into another store first, even if your collection is the most beautiful!`,
    funny: "It shines 24/7, no polishing needed ✨😄",
    oneLink: "collections, photos, location and WhatsApp button",
    videoStop: `a close-up of the sparkle makes them stop and say, *"I have to see this in person!"*`,
    videoShows: "the shine, the detail, the craftsmanship",
    services: { poster: "new arrivals, wedding season and festival collections", video: "showcase videos that bring out the shine", website: "a premium catalogue with easy WhatsApp enquiries", ideas: "Akshaya Tritiya, Diwali, wedding season and more" },
    closing: (n) => `Let's help more families discover ${n}, and choose you for their most special moments 💍`,
  })],
  [/salon|beauty|spa|parlour|parlor|makeup|bridal|nail|hair/i, P("salon", "💇", "salon", "salons", {
    story: (n, a) => `Someone${where(a)} has a wedding next week and needs a trusted salon, fast! They search on their phone, look at photos of the work, and book the one they trust. If ${n} isn't there with your services and your work, they may book somewhere else, even if your team is the best in town!`,
    funny: "It takes bookings while your team is busy making someone look fabulous 💇😄",
    oneLink: "services, photos of your work, location and WhatsApp booking",
    videoStop: `a short transformation reel (with client permission) makes them stop and say, *"I want that look!"*`,
    videoShows: "the skill, the care, the final look",
    services: { poster: "packages, bridal specials and festive offers", video: "your services, studio and team (with client permission)", website: "services and one-tap WhatsApp booking", ideas: "weddings, festivals and new services" },
    closing: (n) => `Let's help more people discover ${n}, and book their next visit with confidence 💇`,
  })],
  [/clinic|doctor|hospital|dental|dentist|health|pharma|medical|physio|diagnostic|lab|eye|skin/i, P("clinic", "🩺", "clinic", "clinics", {
    story: (n, a) => `A family${where(a)} needs a doctor this evening. They check on their phone which clinic is close, what it offers and when it is open. If ${n} isn't there with clear services and timings, they may go somewhere else, even if your care is the best around.`,
    funny: `It answers *"Is the doctor in today?"* before the phone even rings 😄`,
    oneLink: "services, doctors, timings, location and call button",
    videoStop: `a calm, friendly introduction to your clinic helps families feel, *"We can trust this place."*`,
    videoShows: "the people, the care, the calm",
    services: { poster: "health awareness days, services and timings", video: "short, reassuring introductions to your clinic and doctors", website: "services, timings and one-tap appointments", ideas: "awareness campaigns that build trust" },
    closing: (n) => `Let's help more families find ${n}, and feel confident choosing you for their care 🩺`,
  })],
  [/gym|fitness|yoga|crossfit|zumba|martial|boxing|sports|pilates/i, P("fitness", "💪", "fitness centre", "gyms and studios", {
    story: (n, a) => `Someone${where(a)} has finally decided, *"This month I'll get fit!"* They search on their phone, compare trainers and facilities, and walk into the one that feels right. If ${n} isn't there with your classes, trainers and a workout video, they may join somewhere else!`,
    funny: "It works out 24/7, so your front desk doesn't have to 💪😄",
    oneLink: "classes, trainers, timings, location and WhatsApp button",
    videoStop: `an energetic workout video makes them stop and say, *"This is my sign to start!"*`,
    videoShows: "the energy, the trainers, the community",
    services: { poster: "new batches, challenges and events", video: "workout and facility videos that motivate", website: "programmes, timings and trial booking", ideas: "New Year, summer and fitness challenges" },
    closing: (n) => `Let's help more people discover ${n}, and take their first step towards a fitter life 💪`,
  })],
  [/fashion|cloth|boutique|saree|tailor|garment|apparel|textile|footwear|shoe|wear/i, P("fashion", "👗", "store", "fashion stores", {
    story: (n, a) => `Someone${where(a)} needs a festival outfit, and fast! They scroll on their phone, save the looks they love, and visit the store that has them. If ${n} isn't there with your latest collection, they may shop somewhere else, even if your designs are the best!`,
    funny: "It shows your new collection even after the shutters are down 👗😄",
    oneLink: "collections, photos, location and WhatsApp button",
    videoStop: `a quick styling video makes them stop and say, *"I need this!"*`,
    videoShows: "the fabric, the fit, the style",
    services: { poster: "new arrivals, sales and festive collections", video: "styling videos of your outfits and fabrics", website: "an online catalogue with easy WhatsApp enquiries", ideas: "collection launches, festivals and seasons" },
    closing: (n) => `Let's help more people discover ${n}, and make your store their favourite place to shop 👗`,
  })],
  [/real ?estate|property|builder|construction|realty/i, P("realestate", "🏡", "business", "property businesses", {
    story: (n, a) => `A family${where(a)} is searching for their next home. They spend evenings on their phone comparing projects, photos and locations. If ${n} isn't there with your listings and a walkthrough video, they may call someone else first!`,
    funny: "It gives site tours 24/7, without anyone driving there 🏡😄",
    oneLink: "projects, photos, locations and WhatsApp button",
    videoStop: `a smooth walkthrough video makes them stop and say, *"Let's go see this place!"*`,
    videoShows: "the space, the light, the neighbourhood",
    services: { poster: "launches, site visits and project highlights", video: "walkthrough and project videos", website: "listings and one-tap enquiries", ideas: "launches, festive bookings and site-visit weekends" },
    closing: (n) => `Let's help more families find ${n}, and their next home 🏡`,
  })],
  [/furniture|interior|decor|home|wood|sofa|mattress|carpent|tile|paint/i, P("home", "🛋️", "store", "furniture and interior businesses", {
    story: (n, a) => `Someone${where(a)} is setting up their new home. They save ideas on their phone for weeks and then visit the showroom whose work they loved. If ${n} isn't there with your designs and finished spaces, they may go somewhere else, even if your work is the finest!`,
    funny: "It shows your best work even while the showroom lights are off 🛋️😄",
    oneLink: "designs, finished spaces, location and WhatsApp button",
    videoStop: `a room-reveal video makes them stop and say, *"I want my home to look like this!"*`,
    videoShows: "the materials, the finish, the feeling of the space",
    services: { poster: "new collections, offers and festive seasons", video: "your products, materials and finished spaces", website: "a catalogue with easy WhatsApp enquiries", ideas: "housewarming season, festivals and launches" },
    closing: (n) => `Let's help more people discover ${n}, and bring your work into their homes 🛋️`,
  })],
  [/school|college|academy|coaching|tuition|training cent|kindergarten|preschool|play ?school|montessori|institute|education|tutor/i, P("school", "🎓", "school", "schools", {
    story: (n, a) => `Parents${where(a)} are choosing a school for their child. Before they visit anywhere, they compare schools on their phone: the campus, the activities, the admission details. If ${n} isn't there for them to see, they may visit another school first, even if yours is the right one!`,
    funny: `It answers *"When do admissions start?"* even at midnight 🎓😄`,
    oneLink: "campus, activities, admission details, location and WhatsApp button",
    videoStop: `a short campus tour helps parents picture their child there and say, *"Let's visit this school!"*`,
    videoShows: "the classrooms, the activities, the happy faces (with consent)",
    services: { poster: "admissions, events, results and festivals", video: "campus and activity videos for parents", website: "admissions info and one-tap enquiries", ideas: "admission season, annual day and summer camps" },
    closing: (n) => `Let's help more parents discover ${n}, and choose you for their child's future 🎓`,
  })],
  [/travel|tour|holiday|trip/i, P("travel", "✈️", "travel agency", "travel agencies", {
    story: (n, a) => `Someone${where(a)} is dreaming about their next holiday. They scroll destination photos on their phone and message whoever makes it look easy. If ${n} isn't there with your packages and travel videos, they may plan with someone else!`,
    funny: "It plans holidays 24/7, without ever needing one ✈️😄",
    oneLink: "packages, destinations, photos and WhatsApp button",
    videoStop: `a stunning destination video makes them stop and say, *"Let's plan this trip!"*`,
    videoShows: "the places, the experiences, the excitement",
    services: { poster: "packages, seasons and destinations", video: "destination and itinerary videos", website: "packages and one-tap enquiries", ideas: "summer, festival and honeymoon seasons" },
    closing: (n) => `Let's help more travellers discover ${n}, and plan their next journey with you ✈️`,
  })],
];

const GENERAL: Industry = P("general", "✨", "business", "businesses", {
  story: (n, a) => `Someone${where(a)} is looking for exactly what you offer. They pick up their phone, search *"near me"*, and choose from what they can **see**. If ${n} isn't there with your work, photos and an easy way to contact you, they may choose someone else, even if you are the best at what you do!`,
  funny: "No tea breaks needed 😄",
  oneLink: "products, services, photos, location and WhatsApp button",
  videoStop: `a short video of your work makes them stop and say, *"I should check this out!"*`,
  videoShows: "your work, your team, your quality",
  services: { poster: "offers, new arrivals and special occasions", video: "your products, services and team", website: "a clean website that makes you easy to contact", ideas: "fresh ideas to keep you active online" },
  closing: (n) => `Let's help more people discover ${n}, and give them one more reason to choose you ✨`,
});

export const industryFor = (category: string) => INDUSTRIES.find(([re]) => re.test(category || ""))?.[1] || GENERAL;

export type Signature = { name: string; phone: string; tagline: string };
/** The parts the AI writes for each business. */
export type Personal = { story: string; closing: string };

const clean = (name: string) => name.replace(/ \(sample\)$/, "").trim();

export function subjectFor(name: string, category: string) {
  const i = industryFor(category);
  return `${i.emoji} ${clean(name)}, we made a website idea for you (2-minute look!)`;
}

/** The whole email body (plain text with **bold**, *italic* and "- " lists, turned into HTML when sent). */
export function buildEmail(f: { name: string; category: string; area?: string }, sig: Signature, personal?: Partial<Personal>) {
  const i = industryFor(f.category);
  const n = clean(f.name);
  const area = (f.area || "").trim();
  const story = personal?.story?.trim() || i.story(n, area);
  const closing = personal?.closing?.trim() || i.closing(n);
  const [ref, ...more] = websiteLinks(f.category, "");
  const lines = [
    `Hello Team ${n},`,
    "",
    ...(websiteMatch(f.category).exact
      ? [`👉 **First, take a quick look.** We designed this ${ref.label.toLowerCase()} website to show how ${n} could look online:`, `🌐 **${ref.label} website example:** ${ref.url}`]
      : [`👉 **First, take a quick look.** Here's a website we designed for a ${ref.label.toLowerCase()}. ${n} could look just as good online:`, `🌐 **Website example:** ${ref.url}`]),
    `🤖 **About us (Vibly):** ${OUR_WEBSITE}`,
    "",
    "Now, a small story 😊",
    story,
    "",
    "**🌐 Why a website matters**",
    "",
    `- 🕒 It's open 24/7. ${i.funny}`,
    `- 🤝 People trust a ${i.noun} they can check online before they visit or call.`,
    `- 🔗 Your ${i.oneLink}, all in **one link** you can share anywhere.`,
    "",
    "**🎥 Why short videos matter**",
    "",
    `- 👀 People scroll fast, but ${i.videoStop}`,
    `- 🎬 A video shows what a photo can't: ${i.videoShows}.`,
    "- 📲 One good video can be shared on WhatsApp, Instagram and Google again and again.",
    "",
    `**🎬 What Vibly can do for ${n}**`,
    "",
    `- 🎨 **Posters:** ${i.services.poster}`,
    `- 🎥 **Short videos:** ${i.services.video}`,
    `- 🌐 **Website:** ${i.services.website}`,
    `- 💡 **Campaign ideas:** ${i.services.ideas}`,
    "",
    "**🤝 How it works (no headache, promise!)**",
    `You tell us about your ${i.noun} → we create everything → you review it → **nothing goes live without your OK.** No design tools, no late nights.`,
    "",
    "**🎨 More websites we've built**",
    "",
    ...more.map((w) => `- ${w.label}: ${w.url}`),
    "",
    closing,
    "",
    "Interested? Just reply **\"Yes\"**. That's it, no long forms 😊",
    "",
    "Warm regards,",
    `**${sig.name || "Team Vibly"}**`,
    "Vibly | AI-Powered Creative Marketing",
    ...(sig.phone ? [`📞 **${sig.phone}**`] : []),
    "",
    `*${sig.tagline || "Creative ideas. Smarter marketing. More ways to get noticed."}*`,
  ];
  return lines.join("\n");
}

/* ------------------------------ Rendering ------------------------------ */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = (s: string) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
  .replace(/(^|[\s(])\*([^*\n]+?)\*(?=$|[\s).,!?])/g, "$1<em>$2</em>")
  .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#4f46e5">$1</a>');

/** **bold**, *italic*, "- " and "1. " lists, links and paragraphs → simple, email-safe HTML. */
export function bodyToHtml(body: string) {
  const out: string[] = [];
  let list: "ul" | "ol" | null = null;
  let para: string[] = [];
  const flushPara = () => { if (para.length) { out.push(`<p style="margin:0 0 14px">${para.map(inline).join("<br>")}</p>`); para = []; } };
  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of body.split("\n")) {
    const line = raw.trimEnd();
    const ul = line.match(/^\s*[-•]\s+(.*)$/), ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ul || ol) {
      flushPara();
      const want = ul ? "ul" : "ol";
      if (list !== want) { closeList(); out.push(`<${want} style="margin:0 0 14px;padding-left:22px">`); list = want; }
      out.push(`<li style="margin:0 0 6px">${inline((ul || ol)![1])}</li>`);
    } else if (!line.trim()) { closeList(); flushPara(); }
    else { closeList(); para.push(line); }
  }
  closeList(); flushPara();
  return out.join("");
}

/** Plain-text version: markers removed. */
export const bodyToText = (body: string) => body.replace(/\*\*(.+?)\*\*/g, "$1").replace(/(^|[\s(])\*([^*\n]+?)\*(?=$|[\s).,!?])/g, "$1$2");

/** WhatsApp uses *single* asterisks for bold. */
export const bodyToWhatsApp = (body: string) => body.replace(/\*\*(.+?)\*\*/g, "*$1*");
