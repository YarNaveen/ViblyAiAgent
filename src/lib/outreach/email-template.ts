import { websiteLinks } from "./websites";

/**
 * The first outreach email, in the house style: a picture of what the business could look like
 * online, a matching sample website, more of our work, what we do, how it works, one question and
 * the signature. The structure is fixed here; the wording of the personal parts (hook, website
 * features, the "stop scrolling" line, the closing) comes from the AI when it is on, or from the
 * industry preset below when it is off. Never contains prices.
 */

export type Industry = {
  key: string; emoji: string; noun: string; place: string;
  hook: (n: string) => string;
  features: string[];
  scroll: string;
  services: { poster: string; video: string; website: string; ideas: string };
  closing: (n: string) => string;
};

const P = (key: string, emoji: string, noun: string, place: string, o: Omit<Industry, "key" | "emoji" | "noun" | "place">): Industry => ({ key, emoji, noun, place, ...o });

export const INDUSTRIES: [RegExp, Industry][] = [
  [/cafe|café|coffee|tea|juice|dessert|ice ?cream/i, P("cafe", "☕", "café", "café", {
    hook: (n) => `What if someone searching for a café nearby discovers ${n}, explores your menu, watches a beautiful video of your coffee, finds your location, and decides to visit — all before leaving home?`,
    features: ["☕ Your coffee menu, signature drinks and special items.", "📸 Beautiful photos and videos showcasing your café.", "📍 Your café location with easy directions.", "📲 Direct WhatsApp contact for customer enquiries.", "🎉 Special offers, events and new arrivals.", "⭐ Your café's story and what makes it special."],
    scroll: `A beautiful coffee video or an attractive promotional poster can make someone stop scrolling and think, "I should visit this café!"`,
    services: { poster: "Attractive designs for offers, new arrivals, seasonal campaigns and special occasions.", video: "Engaging videos showcasing your coffee, food, ambience and café experience.", website: "A clean, mobile-friendly website that makes your café easy to explore and contact.", ideas: "Fresh promotional concepts to keep your café active and interesting online." },
    closing: (n) => `Let's help more people discover ${n} — and give them one more reason to stop by for their favourite cup of coffee.`,
  })],
  [/bakery|cake|sweet|confection|patisserie/i, P("bakery", "🎂", "bakery", "bakery", {
    hook: (n) => `What if someone planning a birthday or a weekend treat finds ${n}, sees your fresh cakes and bakes, checks your location, and orders — all in a few minutes on their phone?`,
    features: ["🎂 Your cakes, breads and signature bakes with clear photos.", "📸 Mouth-watering pictures and short videos of fresh items.", "📍 Your shop location with easy directions.", "📲 Direct WhatsApp ordering for custom cakes and enquiries.", "🎉 Festival specials, new flavours and combos.", "⭐ Your bakery's story and what makes it special."],
    scroll: `A short video of a fresh cake being finished or a bright festival poster can make someone stop scrolling and think, "Let's order from here!"`,
    services: { poster: "Eye-catching designs for new flavours, festival specials and celebrations.", video: "Short videos showing your fresh bakes, decorating and shop.", website: "A mobile-friendly website with your menu, photos and one-tap ordering on WhatsApp.", ideas: "Seasonal and festival campaign ideas that keep customers coming back." },
    closing: (n) => `Let's help more people discover ${n} — and make you their first choice for every celebration.`,
  })],
  [/restaurant|food|biryani|dhaba|hotel|kitchen|meal|tiffin|dining|eatery|mess/i, P("restaurant", "🍽️", "restaurant", "restaurant", {
    hook: (n) => `What if someone deciding where to eat tonight discovers ${n}, browses your menu, watches a short video of your signature dish, finds your location, and decides to come over — all before leaving home?`,
    features: ["🍽️ Your menu, signature dishes and chef's specials.", "📸 Appetising photos and videos of your food and ambience.", "📍 Your restaurant location with easy directions.", "📲 Direct WhatsApp or call buttons for orders and table enquiries.", "🎉 Offers, festival menus and events.", "⭐ Your restaurant's story and what makes it special."],
    scroll: `A sizzling food video or a bright offer poster can make someone stop scrolling and think, "Let's eat there today!"`,
    services: { poster: "Attractive designs for offers, new dishes, festival menus and special occasions.", video: "Engaging videos showcasing your dishes, kitchen and dining experience.", website: "A clean, mobile-friendly website with your menu, location and one-tap contact.", ideas: "Fresh promotional ideas for weekends, festivals and new launches." },
    closing: (n) => `Let's help more people discover ${n} — and give them one more reason to come hungry.`,
  })],
  [/jewel|gold|silver|diamond|ornament/i, P("jewellery", "💍", "jewellery store", "store", {
    hook: (n) => `What if a family planning a wedding or a festival purchase discovers ${n}, browses your latest collections, watches a short showcase video, and visits your store already knowing what they love?`,
    features: ["💍 Your collections: bridal, daily wear, gold, silver and more.", "📸 Elegant photos and short showcase videos of your designs.", "📍 Your store location with easy directions.", "📲 Direct WhatsApp enquiries for designs and availability.", "🎉 New arrivals, wedding and festival collections.", "⭐ Your store's legacy, craftsmanship and trust."],
    scroll: `An elegant jewellery reel or a beautiful festival poster can make someone stop scrolling and think, "I want to see this in person!"`,
    services: { poster: "Elegant designs for new arrivals, wedding season and festival collections.", video: "Short showcase videos that bring out the shine and detail of your designs.", website: "A premium, mobile-friendly catalogue website with easy WhatsApp enquiries.", ideas: "Campaign ideas for Akshaya Tritiya, Diwali, wedding season and more." },
    closing: (n) => `Let's help more families discover ${n} — and choose you for their most special moments.`,
  })],
  [/fashion|cloth|boutique|saree|tailor|garment|apparel|textile|footwear|shoe|wear/i, P("fashion", "👗", "store", "store", {
    hook: (n) => `What if someone looking for a new outfit discovers ${n}, scrolls through your latest collection, watches a quick styling video, and walks into your store ready to buy?`,
    features: ["👗 Your latest collections and best-sellers.", "📸 Stylish photos and short styling videos.", "📍 Your store location with easy directions.", "📲 Direct WhatsApp enquiries for sizes, colours and availability.", "🎉 New arrivals, seasonal sales and festive collections.", "⭐ Your brand's story and style."],
    scroll: `A quick styling reel or a bold new-collection poster can make someone stop scrolling and think, "I need this!"`,
    services: { poster: "Stylish designs for new arrivals, sales and festive collections.", video: "Short fashion videos showing your outfits, fabrics and styling.", website: "A mobile-friendly online catalogue with easy WhatsApp enquiries.", ideas: "Campaign ideas for collection launches, festivals and seasonal sales." },
    closing: (n) => `Let's help more people discover ${n} — and make your store their favourite place to shop.`,
  })],
  [/salon|beauty|spa|parlour|parlor|makeup|bridal|nail|hair/i, P("salon", "💇", "salon", "salon", {
    hook: (n) => `What if someone looking for a trusted salon nearby discovers ${n}, sees your services and work, watches a short video of your studio, and books a visit — all from their phone?`,
    features: ["💇 Your services and packages, clearly listed.", "📸 Photos and short videos of your studio and work (with client permission).", "📍 Your salon location with easy directions.", "📲 Direct WhatsApp booking and enquiries.", "🎉 Bridal, festive and seasonal packages.", "⭐ Your team, your style and what makes you special."],
    scroll: `A short transformation reel or an attractive package poster can make someone stop scrolling and think, "I should book here!"`,
    services: { poster: "Attractive designs for packages, bridal offers and festive specials.", video: "Short videos showcasing your services, studio and team.", website: "A mobile-friendly website with your services and one-tap WhatsApp booking.", ideas: "Campaign ideas for weddings, festivals and new services." },
    closing: (n) => `Let's help more people discover ${n} — and book their next visit with confidence.`,
  })],
  [/clinic|doctor|hospital|dental|dentist|health|pharma|medical|physio|diagnostic|lab|eye|skin/i, P("clinic", "🩺", "clinic", "clinic", {
    hook: (n) => `What if a family looking for a trusted clinic nearby finds ${n}, understands your services and timings, sees your location, and contacts you — all in a minute?`,
    features: ["🩺 Your services, specialities and doctor profiles.", "🕒 Clinic timings and how to book an appointment.", "📍 Your location with easy directions.", "📲 Direct WhatsApp or call buttons for appointments.", "📰 Health tips and awareness updates for patients.", "⭐ Your clinic's approach to care."],
    scroll: `A calm, informative video or a clear health-awareness poster helps families remember who to trust when they need care.`,
    services: { poster: "Clear, professional designs for health awareness days, services and timings.", video: "Short, reassuring videos introducing your clinic, doctors and services.", website: "A clean, mobile-friendly website with services, timings and one-tap appointments.", ideas: "Awareness campaign ideas that build trust in your community." },
    closing: (n) => `Let's help more families find ${n} — and feel confident choosing you for their care.`,
  })],
  [/gym|fitness|yoga|crossfit|zumba|martial|sports/i, P("fitness", "💪", "fitness centre", "centre", {
    hook: (n) => `What if someone who has decided to get fit this month discovers ${n}, sees your trainers and facilities, watches a short workout video, and walks in for a trial?`,
    features: ["💪 Your programmes, classes and trainers.", "📸 Photos and videos of your facilities and sessions.", "📍 Your location and timings.", "📲 Direct WhatsApp enquiries and trial bookings.", "🎉 Challenges, events and new batches.", "⭐ Member journeys and your training approach."],
    scroll: `An energetic workout reel or a bold new-batch poster can make someone stop scrolling and think, "This is my sign to start!"`,
    services: { poster: "Energetic designs for new batches, challenges and events.", video: "Short workout and facility videos that motivate people to join.", website: "A mobile-friendly website with programmes, timings and trial booking.", ideas: "Campaign ideas for New Year, summer and fitness challenges." },
    closing: (n) => `Let's help more people discover ${n} — and take their first step towards a fitter life.`,
  })],
  [/real ?estate|property|builder|construction|realty/i, P("realestate", "🏡", "business", "office", {
    hook: (n) => `What if a family searching for their next home finds ${n}, explores your listings with photos and videos, and calls you already interested?`,
    features: ["🏡 Your projects and listings with clear details.", "📸 Photos, walkthrough videos and floor plans.", "📍 Project locations with maps.", "📲 Direct WhatsApp enquiries and site-visit booking.", "🎉 New launches and possession updates.", "⭐ Your track record and what makes you trustworthy."],
    scroll: `A smooth walkthrough video or a clean project poster can make someone stop scrolling and think, "Let's go see this place!"`,
    services: { poster: "Professional designs for launches, site visits and project highlights.", video: "Walkthrough and project videos that help buyers picture their home.", website: "A mobile-friendly website with listings and one-tap enquiries.", ideas: "Campaign ideas for launches, festive bookings and site-visit weekends." },
    closing: (n) => `Let's help more families find ${n} — and their next home.`,
  })],
  [/furniture|interior|decor|home|wood|sofa|mattress|carpent|tile|paint/i, P("home", "🛋️", "store", "showroom", {
    hook: (n) => `What if someone setting up their home discovers ${n}, browses your designs, watches a short video of your work, and visits your showroom already knowing what they want?`,
    features: ["🛋️ Your products, collections and best work.", "📸 Photos and short videos of finished spaces.", "📍 Your showroom location with easy directions.", "📲 Direct WhatsApp enquiries for designs and quotes.", "🎉 New collections and seasonal offers.", "⭐ Your craftsmanship and what makes you different."],
    scroll: `A beautiful room-reveal video or a stylish collection poster can make someone stop scrolling and think, "I want my home to look like this!"`,
    services: { poster: "Stylish designs for new collections, offers and festive seasons.", video: "Short videos showing your products, materials and finished spaces.", website: "A mobile-friendly catalogue website with easy WhatsApp enquiries.", ideas: "Campaign ideas for housewarming season, festivals and launches." },
    closing: (n) => `Let's help more people discover ${n} — and bring your work into their homes.`,
  })],
  [/school|college|academy|coaching|tuition|training cent|kindergarten|preschool|play ?school|montessori|institute|education/i, P("school", "🎓", "school", "campus", {
    hook: (n) => `What if parents searching for the right school nearby discover ${n}, take a look around your campus, see your classrooms and activities, and call you for admissions — all from their phone?`,
    features: ["🎓 Your school's story, vision and approach to learning.", "🏫 Photos and short videos of your campus, classrooms and labs.", "📅 Admissions information, important dates and how to apply.", "🏆 Events, achievements and student activities (with consent).", "📍 Your location, transport routes and contact details.", "📲 Direct WhatsApp and call buttons for parent enquiries."],
    scroll: `A short campus video or a bright "Admissions Open" poster can make parents stop scrolling and think, "Let's visit this school!"`,
    services: { poster: "Clear, attractive designs for admissions, events, results and festivals.", video: "Short campus and activity videos that help parents picture their child there.", website: "A mobile-friendly school website with admissions info and one-tap enquiries.", ideas: "Campaign ideas for admission season, annual day and summer camps." },
    closing: (n) => `Let's help more parents discover ${n} — and choose you for their child's future.`,
  })],
  [/travel|tour|holiday|trip/i, P("travel", "✈️", "travel agency", "office", {
    hook: (n) => `What if someone dreaming about their next holiday discovers ${n}, explores your packages, watches a short destination video, and messages you to plan their trip?`,
    features: ["✈️ Your tour packages and destinations.", "📸 Destination photos and short travel videos.", "📍 Your office location and contact details.", "📲 Direct WhatsApp enquiries and trip planning.", "🎉 Seasonal and festival travel deals.", "⭐ Happy traveller stories (with permission)."],
    scroll: `A stunning destination reel or a bright holiday poster can make someone stop scrolling and think, "Let's plan this trip!"`,
    services: { poster: "Attractive designs for packages, seasons and destinations.", video: "Short destination and itinerary videos.", website: "A mobile-friendly website with packages and one-tap enquiries.", ideas: "Campaign ideas for summer, festival and honeymoon seasons." },
    closing: (n) => `Let's help more travellers discover ${n} — and plan their next journey with you.`,
  })],
];

const GENERAL: Industry = P("general", "✨", "business", "business", {
  hook: (n) => `What if someone looking for what you offer discovers ${n} online, understands your products and services, finds your location, and contacts you — all in a few minutes?`,
  features: ["✨ Your products and services, clearly presented.", "📸 Photos and short videos of your work.", "📍 Your location with easy directions.", "📲 Direct WhatsApp contact for enquiries.", "🎉 Offers, new arrivals and announcements.", "⭐ Your story and what makes you special."],
  scroll: `A good promotional video or an attractive poster can make someone stop scrolling and think, "I should check this out!"`,
  services: { poster: "Attractive designs for offers, new arrivals, seasonal campaigns and special occasions.", video: "Engaging short videos showcasing your products, services and team.", website: "A clean, mobile-friendly website that makes your business easy to explore and contact.", ideas: "Fresh promotional ideas to keep your business active and interesting online." },
  closing: (n) => `Let's help more people discover ${n} — and give them one more reason to choose you.`,
});

export const industryFor = (category: string) => INDUSTRIES.find(([re]) => re.test(category || ""))?.[1] || GENERAL;

export type Signature = { name: string; phone: string; tagline: string };
export type Personal = { hook: string; features: string[]; scroll: string; closing: string };

const firstName = (s: string) => s.trim().split(/\s+/)[0] || "";
const clean = (name: string) => name.replace(/ \(sample\)$/, "").trim();

export function subjectFor(name: string, category: string) {
  const i = industryFor(category);
  return `${i.emoji} Let's help more people discover ${clean(name)}`;
}

/** The whole email body (plain text with **bold** and "- " lists, turned into HTML when sent). */
export function buildEmail(f: { name: string; category: string }, sig: Signature, personal?: Partial<Personal>) {
  const i = industryFor(f.category);
  const n = clean(f.name);
  const p: Personal = {
    hook: personal?.hook || i.hook(n),
    features: personal?.features?.length === 6 ? personal.features : i.features,
    scroll: personal?.scroll || i.scroll,
    closing: personal?.closing || i.closing(n),
  };
  const [ref, ...more] = websiteLinks(f.category, "");
  const me = firstName(sig.name) || "the Vibly team";
  const lines = [
    `Hello Team ${n},`,
    "",
    p.hook,
    "",
    "That's the kind of digital experience I'd love to help you create!",
    "",
    `I'm ${me}, and I work on Vibly, an AI-powered creative marketing service that helps businesses build their online presence through professional websites, promotional posters and engaging videos.`,
    "",
    `**${i.emoji} First, here's a website reference for ${n}!**`,
    "",
    `I've selected a ${ref.label.toLowerCase()} website example to give you an idea of how ${n} could look online.`,
    "",
    `**${ref.label} Website Reference – For Your Review:**`,
    ref.url,
    "",
    "Imagine your own website featuring:",
    "",
    ...p.features.map((x) => `- ${x}`),
    "",
    `Think of your website as your ${i.noun}'s digital front door — available 24/7, even when your ${i.place} is closed!`,
    "",
    "**🎨 Explore More of My Website Work**",
    "",
    "Here are a few other website projects I've worked on. These examples will give you an idea of different design styles and possibilities.",
    "",
    ...more.flatMap((w) => [`**${w.label} Website:**`, w.url, ""]),
    "These are examples of my work, shared to help you explore the design quality and possibilities for your business.",
    "",
    `**🎬 Let's Make ${n} More Visible!**`,
    "",
    "A website helps customers explore your business, while promotional content helps them discover it.",
    "",
    `People scroll through social media every day. ${p.scroll}`,
    "",
    `Vibly can help ${n} with:`,
    "",
    `- **🎨 Promotional Posters:** ${i.services.poster}`,
    `- **🎥 Short Promotional Videos:** ${i.services.video}`,
    `- **🌐 Professional Website:** ${i.services.website}`,
    `- **💡 Creative Campaign Ideas:** ${i.services.ideas}`,
    "",
    "**🤝 How Vibly Works**",
    "",
    "Getting started is simple:",
    "",
    `1. **Understand:** We learn about your ${i.noun}, audience and marketing goals.`,
    "2. **Create:** We develop posters, videos and website content using our AI-powered creative workflow.",
    "3. **Review:** You review everything and request changes if needed.",
    "4. **Approve:** Nothing gets published without your approval.",
    "5. **Grow:** We help you maintain a consistent and professional online presence.",
    "",
    "You don't need to learn design tools, spend hours creating posts or worry about what to publish next. We make the creative process easier.",
    "",
    `**${i.emoji} One Small Question!**`,
    "",
    `Would you be interested in seeing ${n} with its own professional website, attractive promotional posters and engaging videos?`,
    "",
    "Your sample creatives are already waiting:",
    "{{SAMPLE_LINK}}",
    "",
    p.closing,
    "",
    "Looking forward to hearing from you!",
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
