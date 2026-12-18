# SoftInza Website Health Checker — সেটআপ নির্দেশিকা

```
softinza-website-health-checker/
  backend/          API server (Node/Express)      → port 8010
  frontend/         ওয়েবসাইট (Next.js)            → port 3010
  SETUP.md          এই ফাইল
  MONGODB_SETUP.md  MongoDB ধাপে ধাপে
  TESTING.md        টুলটা ইউজারদের দেওয়ার আগে নিজে যাচাই করার পরিকল্পনা
```

## ১. প্রথমবার চালানো (কিছু যোগ না করেও চলে)

```
cd backend  && npm install && cp .env.example .env && npm start
cd frontend && npm install && cp .env.example .env.local && npm run dev
```
তারপর ব্রাউজারে `http://localhost:3010` খুলুন। অ্যাডমিন পেজ: `http://localhost:3010/admin`।

**গুরুত্বপূর্ণ:** `.env` ফাইল এখন নিজে থেকে পড়া হয় (আগের সংস্করণে হতো না)। `.env` বদলালে backend আবার চালু করুন।

**JavaScript দিয়ে বানানো সাইট (React/Vue/Vite) ঠিকমতো পরীক্ষা করতে এটা একবার চালান, না চালালে ফলাফল ভুল আসবে:**
```
cd backend && npx playwright install chromium
```

**টুল নিজে ঠিক আছে কি না দেখতে:** `cd backend && npm test`

## ২. যা যা যোগ করতে পারেন (সব ঐচ্ছিক) — `backend/.env`-এ

| কী লাগবে | কী পাবেন | `.env`-এ কোথায় |
|---|---|---|
| **MongoDB** (বিনামূল্যের Atlas) | history, lead, নজরদারি redeploy-এও থাকে; ড্যাশবোর্ডের বিশ্লেষণ | `MONGODB_URI`, `MONGODB_DB` — পুরো ধাপ `MONGODB_SETUP.md`-এ; যাচাই: `npm run db:check` |
| Google PageSpeed API key (বিনামূল্যে) | গতির স্কোর ও Core Web Vitals | `PAGESPEED_API_KEY` |
| OpenAI key | AI-লেখা সারাংশ (না দিলে নিয়মভিত্তিক সারাংশ আসে) | `OPENAI_API_KEY` |
| Resend key বা SMTP | ইমেইল রিপোর্ট, নজরদারির সতর্কতা, অনুস্মারক | `RESEND_API_KEY` + `MAIL_FROM` (বা `SMTP_*`) |
| **STATS_TOKEN** (নিজে বানানো লম্বা গোপন লেখা) | অ্যাডমিন ড্যাশবোর্ড চালু (না দিলে বন্ধ থাকে) | `STATS_TOKEN` |
| `LEAD_GATE=true` | রিপোর্ট নামানোর আগে ইমেইল চায় (সম্মতিসহ); lead ড্যাশবোর্ডে জমে | `LEAD_GATE` |
| Telegram bot (@BotFather দিয়ে বিনামূল্যে) | সাইট বন্ধ হলে Telegram-এ সতর্কতা; নতুন lead এলে আপনাকে জানানো | `TELEGRAM_BOT_TOKEN`, `OWNER_TELEGRAM_CHAT_ID` |
| Slack webhook | Slack-এ সতর্কতা | `OWNER_SLACK_WEBHOOK` |
| লোগো ও ব্র্যান্ড | নিজের নামে PDF/HTML রিপোর্ট | `BRAND_NAME`, `BRAND_COLOR`, `BRAND_LOGO_PATH` |
| তোমার যোগাযোগ পেজের লিংক | "Talk to Softinza" বোতাম | `frontend/.env.local` → `NEXT_PUBLIC_SOFTINZA_CTA_URL` |

`npm install` নিজেই `playwright`, `axe-core` (বিনামূল্যের accessibility engine) আর `nodemailer` বসায়। শুধু Chromium আলাদা করে `npx playwright install chromium` দিয়ে বসাতে হয়।

## ৩. লাইভ সার্ভারে দিলে

- `backend/.env`: `PUBLIC_API_URL`, `FRONTEND_URL`, `FRONTEND_ORIGIN`, `STATS_TOKEN`
- `frontend/.env.local`: `NEXT_PUBLIC_API_BASE=https://আপনার-api-ঠিকানা`
- **`ALLOW_PRIVATE_URLS` কখনো লাইভে দেবেন না** (এটা নিরাপত্তা সুরক্ষা বন্ধ করে)।
- MongoDB না থাকলে `backend/data/` ফোল্ডার স্থায়ী ডিস্কে রাখুন আর backup নিন।
- নজরদারি API সার্ভারের ভেতরেই চলে, তাই সার্ভার ঘুমিয়ে গেলে check বন্ধ থাকে। সবসময় চালু থাকা সার্ভার ব্যবহার করুন।
- `.env` কখনো GitHub-এ তুলবেন না। `NEXT_PUBLIC_` দিয়ে শুরু হওয়া মান সবাই দেখতে পায়, তাই সেখানে গোপন কিছু রাখবেন না।

## ৪. ১২টা নির্দিষ্ট ক্যাটাগরি — কোনটা কীভাবে আছে

| # | ক্যাটাগরি | টুলে আছে |
|---|---|---|
| 01 | SEO Audit | ✅ স্কোরসহ: title, meta, heading, canonical, JSON-LD, hreflang, ভাষা ও UTF-8 |
| 02 | Technical Audit | ✅ স্কোরসহ: ভাঙা লিংক, status code, redirect, sitemap, robots.txt, DNS, server |
| 03 | Security Audit | ✅ স্কোরসহ: HTTPS, SSL ও TLS সংস্করণ, security header, clickjacking, HSTS মান, mixed content, কুকি, SRI, অনিরাপদ ফর্ম, প্রকাশ্য ফাইল |
| 04 | Performance | ✅ স্কোরসহ: **লোকাল Chromium পরীক্ষা** (key লাগে না) অথবা Google PageSpeed (key দিলে) |
| 05 | Mobile & Responsive | ✅ স্কোরসহ: viewport, overflow, ট্যাপের জায়গা, ছোট লেখা |
| 06 | Accessibility | ✅ স্কোরসহ: label, contrast, নাম, heading, axe-core (ঐচ্ছিক) |
| 07 | Resources | ✅ স্কোরসহ: ছবি, ফন্ট, CSS, JavaScript, বাইরের রিসোর্স |
| 08 | Business Audit | ✅ স্কোরসহ: যোগাযোগ, CTA, মূল্য, সেবা, আস্থার চিহ্ন, প্রাইভেসি |
| 09 | Technology Detection | ✅ "Built with" (স্কোর নেই, তথ্য হিসেবে) |
| 10 | Content Quality | ✅ **আলাদা স্কোর**: পাতলা লেখা, নকল লেখা, শব্দ সংখ্যা, ভেতরের লিংক কাঠামো |
| 11 | Social & Sharing | ✅ **আলাদা স্কোর**: Open Graph, Twitter Card, শেয়ার ছবি, Facebook/LinkedIn/X প্রিভিউ কার্ড |
| 12 | Reports & Recommendations | ✅ স্কোর, অগ্রাধিকার, সমাধান, PDF/HTML/Markdown, আগে-পরে তুলনা |

**Performance নিয়ে সৎ কথা:** "লোকাল" পরীক্ষাটা আমাদের নিজের বানানো Chromium পরীক্ষা (মোবাইল ধরনের ধীর নেটওয়ার্ক ও ৪ গুণ ধীর CPU সহ), **আসল Lighthouse নয়**। ফলাফল সার্ভারের শক্তির উপর নির্ভর করে, তাই আগে-পরে তুলনার জন্য ভালো, আর আসল রেফারেন্স হিসেবে Google PageSpeed (`PAGESPEED_API_KEY` দিন) ব্যবহার করুন। `.env`-এ `PERF_ENGINE=auto|local|pagespeed` দিয়ে বেছে নিতে পারেন।

**ভবিষ্যতের কাজ (এখনো নেই):** Google Search Console সংযোগ (Google-এর OAuth অনুমোদন লাগে), আসল Lighthouse engine, আরও গভীর security পরীক্ষা (active scanning)।
**ইতিমধ্যে আছে, যদিও "পরে" ভাবা হয়েছিল:** white-label রিপোর্ট (লোগো ও নামসহ) আর নির্ধারিত সময় পরপর নজরদারি।

## ৫. টুলে কী কী আছে (বিস্তারিত)

পরীক্ষা: Performance, SEO, Mobile, Security, Accessibility, Technical, Resources, Business (৮টা ক্যাটাগরি)।
শনাক্ত করে: JavaScript সাইট (ব্রাউজারে খুলে পরীক্ষা করে), প্রযুক্তি (React/WordPress/Vercel…), duplicate tag, cookie flag ও সম্মতির আগে বসা tracking cookie, og:image, favicon, manifest, security.txt, পাতলা/নকল content, internal link কাঠামো, SSL/DNS/ডোমেইন মেয়াদ, প্রকাশ্য ফাইল (.env ইত্যাদি), Facebook/YouTube-এর মতো সাইট scanner আটকালে সতর্কতা।
প্রতিটা সমস্যায়: কারণ, কীভাবে ঠিক করবেন, নিজে যাচাই করার ধাপ, ডেভেলপারকে পাঠানোর বার্তা।
তৈরি হয়: PDF/HTML/Markdown রিপোর্ট (নিজের লোগোসহ), মেয়াদি শেয়ার লিংক, ফিক্স ফাইল (`sitemap.xml`, `robots.txt`, JSON-LD, head snippet, title/description প্রস্তাব), স্ক্রিনশট (ডেস্কটপ ও মোবাইল), CSV দিয়ে একসাথে অনেক সাইট, সাইট তুলনা, আগে-পরে তুলনা, নজরদারি (ইমেইল/Telegram/Slack)।
ভাষা: ইংরেজি ও বাংলা (উপরে ডানে বোতাম)।

## ৬. সীমা (সৎভাবে)

- স্কোর SoftInza-র নিজস্ব নিয়মে, Google-এর নয়। Google preview শুধু আন্দাজ। ফলাফল সীমিত crawl-এর স্বয়ংক্রিয় সংকেত; এটা পূর্ণ audit, আইনি পরামর্শ বা penetration test নয়।
- **বাংলা অনুবাদ:** ইন্টারফেস, ক্যাটাগরি, সব সমস্যার নাম ও সবচেয়ে বেশি আসা ৫৩টা সমস্যার সমাধান-ধাপ বাংলায়। *প্রমাণ (evidence) ও কারণের ব্যাখ্যা ইংরেজিতেই থাকে*, কারণ ওগুলো প্রতিটা সাইটের জন্য আলাদা তৈরি হয়। PDF-এ বাংলা অক্ষর `?` দেখায় — বাংলাসহ পূর্ণ রিপোর্টের জন্য HTML রিপোর্ট খুলে প্রিন্ট করে PDF করুন।
- Facebook, YouTube, Google-এর মতো বড় সাইট scanner-কে আসল পেজ দেয় না; টুল তখন "ফলাফল নির্ভরযোগ্য নাও হতে পারে" সতর্কতা দেখায়।
- Lead gate নরম: ইমেইল চায়, কিন্তু রিপোর্টের ঠিকানা কেউ জানলে সরাসরি খুলতে পারে।
- Bulk scan-এর কাজ মেমরিতে থাকে (১ ঘণ্টা); সার্ভার restart হলে চলমান কাজ হারায়।
- ডোমেইন মেয়াদ সব registry থেকে পাওয়া যায় না (যেমন `.bd`), না পেলে টুল সেটা বলে।
