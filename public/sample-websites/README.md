# Sample websites (made with Vibly)

10 static websites. The first 7 are exported from the Vibly project with `node scripts/build-samples.mjs`
(re-run it after changing those sites). `jewellery/`, `school/` and `fitness/` are hand-written,
self-contained HTML pages: edit their `index.html` directly (`build-samples` does not touch them).

| Page | URL path |
|---|---|
| Gallery of all sites | `/sample-websites/` |
| Nestwell Interiors | `/sample-websites/home-interiors/` |
| Oak & Ember | `/sample-websites/furniture/` |
| Sunrise Family Clinic | `/sample-websites/health-clinic/` |
| Aarav Mehta | `/sample-websites/portfolio/` |
| Saffron Table | `/sample-websites/restaurant/` |
| Koki Coffee & Co. | `/sample-websites/cafe/` |
| Vastra Studio | `/sample-websites/fashion/` |
| Swarnika Fine Jewellery | `/sample-websites/jewellery/` |
| Brightwings School | `/sample-websites/school/` |
| Forge Fitness Club | `/sample-websites/fitness/` |

**The folder must be served at `/sample-websites/`** (the pages load their scripts from that path):

- Inside a Next.js app: copy this folder into its `public/` folder, then open `http://localhost:<port>/sample-websites/`.
- Quick preview: from the folder *above* this one run `npx serve .` and open `http://localhost:3000/sample-websites/`.
- Opening `index.html` directly from disk (file://) will not work.

The "Make mine" button on each site opens the live contact page: https://yarnaveen.github.io/Vibly/contact/
Photos load from Pexels (internet needed); videos are in `videos/`.
