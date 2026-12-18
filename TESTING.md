# Wala tool-ta ager test korbo kibhabe (user-der dewar age)

Tool-er result sotti kina bujhte ei 4-ta dhap follow koro.

## Dhap 1 — Automatic self-test (2 minute)
```
cd backend && npm test
```
Eta ekta ichche-kore-bhanga local site (H1 nai, meta nai, broken image, duplicate tag, soft 404, .env khola, JS-e banano SPA, bot-block page...) banay ar check kore tool shob thik dhorche kina. Shob PASS na hole tool-e bug ache.

## Dhap 2 — Nijer chokhe milao (je jayga tool bole, tumi giye dekho)
Prottek issue-r niche **"Check it yourself"** box ache. Shetay exact step dewa ache. Shobcheye common:

| Tool ki bole | Tumi kibhabe dekho |
|---|---|
| H1 nai / dui-ta | Page-e right-click -> Inspect -> Elements -> Cmd/Ctrl+F -> `<h1` search koro |
| Meta description / title nai | Inspect -> `<head>` -> `name="description"` / `<title` search koro |
| Broken image | DevTools -> Network -> Img filter -> red (404) row; ba Console-e: `[...document.images].filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.src)` |
| Alt text nai | Console: `[...document.images].filter(i=>!i.alt).map(i=>i.src)` |
| Duplicate tag / script | View Source (Cmd+Option+U) -> file/tag-er nam search koro, koyta ache gono |
| Security header nai | Terminal: `curl -sI https://tomar-site.com` ba securityheaders.com |
| HTTP -> HTTPS nai | `curl -sI http://tomar-site.com/` -> 301 + `Location: https://` thakbe |
| Soft 404 | `curl -sI https://tomar-site.com/kichu-nai-123` -> `404` howa uchit |
| SSL / expiry | Browser padlock -> Certificate; ba `echo | openssl s_client -connect site:443 -servername site 2>/dev/null | openssl x509 -noout -dates` |
| Sitemap / robots | Browser-e `/sitemap.xml` ar `/robots.txt` khol |
| Mobile overflow | DevTools -> Device toolbar (Cmd/Ctrl+Shift+M) -> 375px |

**View Source vs Inspect (khub joruri):**
- *View Source* = server ja pathay (crawler/bot jodi JavaScript na chalay, eta-i dekhe).
- *Inspect* = JavaScript chalar por browser-e ja dekha jay.
React/Vue/Angular site-e duto alada hoy. Tool ei dui-er pharak "Content Only Appears After JavaScript Runs" issue-te bole dey.

## Dhap 3 — Onno tool-er shathe tulona
Ek-i URL onno vorosar tool-e chalao:
- Speed: pagespeed.web.dev
- Security header: securityheaders.com
- SSL: ssllabs.com/ssltest
- Indexing / sitemap: Google Search Console
- Schema: search.google.com/test/rich-results
- Technology: Wappalyzer browser extension (tool-er "Built with" er shathe milao)
Score hubohu mile na (tool-er nijer rule). Kintu **ekta ekta issue** mile gele tool thik.

## Dhap 4 — Jani-ra shotti bolche kina
1. Tomar nijer site-e ichche kore ekta bhul rakho (jemon `<h1>` muche dao), tool dhore kina dekho.
2. Bhul thik koro -> abar scan -> issue-ta chole jaoa uchit (History tab-e before/after dekho).

## Je site-e tool-er result bishwas kora jabe na
- Facebook, YouTube, Google, Amazon-er moto boro site: ora scanner-ke asol page dey na. Tool ekhon eta dhore ebong **"These results may not be reliable"** banner dekhay.
- JavaScript-e banano site: Chromium na thakle tool shudhu khali shell dekhe. Banner dekhabe. Fix: `cd backend && npx playwright install chromium`.
Tai test-er shomoy nijer ba chhoto business site bebohar koro.
