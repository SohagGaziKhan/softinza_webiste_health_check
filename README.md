# Softinza Website Health Checker

A free diagnostic tool: **detect → locate → explain → prioritize.**
It deliberately does NOT give fix tutorials; the UI shows a Softinza call-to-action instead.
This replaces the earlier "App 2" per the new spec.

## Architecture
```
Crawler -> raw data (HTML, headers, status)
  -> rule modules (Technical, SEO, Security, Mobile, Accessibility, Performance)
  -> normalized issues -> deterministic scoring engine
  -> structured JSON -> OpenAI (summary text ONLY) -> dashboard
```
- Scores come from fixed weighted rules (`engine/scoringEngine.js`). Same input = same score. AI never scores or detects.
- Issues follow the spec schema: `id, category, title, severity, affectedUrl, location, status, evidence, explanation`. Broken links use `sourcePage, brokenUrl, httpStatus`.
- No `recommendedFix` / `suggestedSolution` fields exist anywhere.
- Categories not measured (e.g. Performance without a PageSpeed key) are shown as N/A and excluded from the overall score (weights are re-normalized) — never counted as a free 100.

## Stack
Node.js + Express, Next.js 14 / React 18, axios + cheerio, MongoDB (optional), OpenAI gpt-4o-mini (optional), ua-parser-js.

## Run it
```bash
cd backend && npm install && node server.js          # http://localhost:8010
cd frontend && npm install && npm run dev            # http://localhost:3010
```
For local testing against `localhost` sites: `ALLOW_PRIVATE_URLS=true node server.js`.

## Optional integrations (everything degrades gracefully without them)
| Variable | Enables | Without it |
|---|---|---|
| `PAGESPEED_API_KEY` | Performance (LCP, CLS, TBT, FCP, Speed Index, size, compression) | Performance shows N/A + a note |
| `OPENAI_API_KEY` | Plain-language summary | A fixed "unavailable" message |
| `MONGODB_URI` | Scan history + analytics | Scans work; `/api/stats` says unavailable |

### Getting a PageSpeed key
Google Cloud Console → create project → APIs & Services → Library → enable "PageSpeed Insights API" → Credentials → Create API key (restrict it to that API).

## Analytics & privacy
Tracked: scans (daily/weekly/monthly), unique & returning visitors, device type, country, acquisition source (referrer), category views, CTA clicks.
- No raw IP addresses are stored.
- Visitors are an anonymous random ID in the browser's localStorage, not tied to a person.
- Country is only recorded if your host supplies it (Cloudflare `cf-ipcountry` / Vercel `x-vercel-ip-country`); otherwise it's blank.
- If you serve users in the EU/UK or similar, add a consent notice and a privacy policy before enabling analytics — that's a legal step this code can't do for you.
- `GET /api/stats` (send header `x-stats-token` if `STATS_TOKEN` is set) returns the aggregates. There is no analytics dashboard UI yet.

## Safety for a public tool
- **SSRF protection:** private/loopback/link-local addresses are rejected (localhost, 127.x, 10.x, 192.168.x, 172.16-31.x, 169.254.x incl. cloud metadata). DNS-rebinding is not fully covered; also egress-filter at the network level in production.
- **Rate limit:** 5 accepted scans per IP per 10 minutes (in-memory; use Redis if you run several instances). Typos don't consume the allowance.
- Page cap of 25 per scan, event types whitelisted, request body limited to 100 KB.

## Honest limitations
- Mobile checks are static-HTML heuristics (viewport tag, fixed-width inline styles). No real rendering, so true horizontal overflow and real tap-target sizes aren't measured.
- Accessibility is a subset (alt text, form labels, heading order, empty links, lang). No contrast measurement.
- Security is passive header/HTTPS inspection only; no intrusive testing.
- JavaScript-rendered sites: the crawler reads server HTML, so content added by client-side JS isn't seen.
- Performance relies on Google's PageSpeed API (homepage, mobile) and can take 10–30s.
- Not yet built: Lighthouse-locally option, DNS/technology detection, per-page performance, analytics UI, user accounts.

## Verified
Tested end-to-end against local seeded pages: all category modules, scoring determinism (same site scanned twice = identical scores), spec-schema broken-link output, zero remediation fields, SSRF blocking, rate limiting, graceful no-MongoDB/no-OpenAI/no-PageSpeed behavior, frontend `next build`.
NOT verified here (sandbox has no public internet, MongoDB, or your API keys): real PageSpeed responses, real OpenAI summaries, real MongoDB writes, scans of public websites. Test those on your machine.


---
## Version 2 — everything added

**What is new**
- Full crawler improvements (www redirect handling, link probing beyond the page limit, external broken links)
- Business Readiness, Contact Info, Conversion Readiness, Privacy & Cookie checks (not a legal certificate)
- Sitemap & Indexability (robots rules, noindex, canonical mismatch), Sitemap vs crawled pages, orphan pages
- Google Search Preview (an estimate only), Schema/JSON-LD validation, Image audit, Font & Resource audit
- Multilingual (Bangla/English, lang, hreflang, UTF-8), Error page test, Server config (compression, caching, HTTPS redirect)
- SSL certificate expiry, DNS & domain health (expiry via RDAP when the registry publishes it), exposed-file signals
- Deep browser check (JS errors, failed requests, real mobile overflow, tap targets, contrast) — optional, needs Playwright
- Rule-based "how to fix" for every issue (no AI), Fix Priority Planner checklist, score breakdown ("why it dropped")
- Scan history + before/after compare, PDF / HTML / Markdown developer report, competitor comparison
- Email report, uptime/SSL monitoring with email alerts, re-scan reminders (double opt-in, unsubscribe link)

**Run**
```
cd backend && npm install && npm start      # API on :8010
cd frontend && npm install && npm run dev   # UI on :3010
cd backend && npm test                      # end-to-end check against a deliberately broken local site
```
Optional: `npm i playwright && npx playwright install chromium` for the deep browser check. Set email variables in `.env.example` for email features.

**Limits to know**
- Scores are SoftInza's own rules, never Google's. Search preview is an estimate. Findings are automated signals, not a full audit, legal review or penetration test.
- Monitoring runs inside the API process: if the server sleeps or restarts, checks pause. Email delivery follows your provider's limits.
- PDF shows only Latin characters (Bangla becomes "?"); use the HTML report (print to PDF) for full Bangla text.
- 403/500 error pages cannot be triggered on demand; they are reported only if the crawl meets them.
- DNS-rebinding is not fully blocked; add network egress filtering in production.


---
## Version 3 (এই সংস্করণ)
নতুন: MongoDB সংরক্ষণ (history/lead/monitor), অ্যাডমিন ড্যাশবোর্ড (`/admin`), lead নেওয়া, মেয়াদি শেয়ার লিংক, নিজের লোগোসহ রিপোর্ট, ফিক্স ফাইল, স্ক্রিনশট, আসল cookie audit, axe-core accessibility (ঐচ্ছিক), og:image/favicon/security.txt check, content ও link কাঠামো বিশ্লেষণ, sitemap বা নিজের URL-তালিকা থেকে scan, CSV-তে একসাথে অনেক সাইট, Telegram/Slack alert, ইংরেজি ও বাংলা ইন্টারফেস, `.env` ফাইল নিজে থেকে পড়া।
সেটআপ: `SETUP.md` · MongoDB: `MONGODB_SETUP.md` · নিজে যাচাই: `TESTING.md`
