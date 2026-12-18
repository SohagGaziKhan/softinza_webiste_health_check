/**
 * Rule-based recommendations (no AI, no API cost).
 *
 * Every issue gets:
 *   whatHappened   - the evidence found by the scan
 *   whyItMatters   - the plain-language explanation
 *   howToFix       - ordered steps (checklist)
 *   developerNote  - a ready-to-paste message for a developer
 *   effort         - quick | moderate | involved
 *
 * Matching is by issue title (string, or RegExp). Anything without a specific
 * rule falls back to a generic recommendation for its category, so no issue
 * is ever left without guidance.
 */

const R = []; // [matcher, recommendation]
const rule = (matcher, effort, fix, dev) => R.push([matcher, { effort, fix, dev }]);

// ------------------------------------------------------------------ Technical
rule('Page Unreachable', 'involved', ['Open the URL in a browser and confirm whether it loads.', 'Check server/hosting status, DNS and firewall rules for blocks on automated requests.', 'Review server error logs around the scan time.'], 'The scanner could not connect to this URL. Please check server availability, timeouts, DNS and any firewall/WAF rule that may block it.');
rule(/^HTTP 5\d\d Error$/, 'involved', ['Check the server error log for the exact exception.', 'Reproduce the request locally and fix the failing code or configuration.', 'Add monitoring so server errors alert you immediately.'], 'This URL returns a 5xx server error. Please check the application/server logs and fix the root cause.');
rule(/^HTTP 4\d\d Error$/, 'moderate', ['If the page should exist, restore it or fix the route.', 'If it was removed on purpose, redirect (301) it to the closest relevant page.', 'Remove or update internal links that point to it.'], 'This URL returns a 4xx error. Either restore the page, 301-redirect it to a relevant URL, or remove links to it.');
rule('Broken Link', 'quick', ['Open the page that contains the link and find the link.', 'Update it to the correct URL, or remove it if the target no longer exists.', 'If the page moved, add a 301 redirect from the old URL.'], 'Fix or remove this broken internal link (source page and broken URL are listed). If the target moved, add a 301 redirect.');
rule('Broken External Link', 'quick', ['Check whether the external site is temporarily down or has moved the page.', 'Replace the link with the new address, or link to an alternative source.', 'Remove the link if there is no replacement.'], 'This outbound link returns an error. Update it to a working URL or remove it.');
rule('Redirect Chain', 'quick', ['Find the final destination URL.', 'Update links, sitemap and canonical tags to point to the final URL directly.', 'Replace multi-step redirects with one 301.'], 'Collapse this redirect chain into a single 301 from the original URL to the final URL, and update internal links to use the final URL.');
rule('Missing Canonical Tag', 'quick', ['Add <link rel="canonical" href="https://your-site/preferred-url"> in the <head> of every page.', 'Use the full absolute URL of the preferred version of the page.', 'Make sure it matches the URL you want in search results.'], 'Add a self-referencing canonical tag to every indexable page template.');
rule('Page Set to Noindex', 'quick', ['Confirm whether the page should appear in search.', 'If yes, remove the noindex value from the robots meta tag (and any X-Robots-Tag header).', 'If no, keep it but remove it from the sitemap and navigation.'], 'This page has meta robots noindex. If it should rank, remove it; otherwise remove the page from the sitemap.');
rule('Missing robots.txt', 'quick', ['Create a plain-text file named robots.txt at the site root.', 'Allow crawling of public pages and add a "Sitemap: https://your-site/sitemap.xml" line.', 'Do not block CSS or JavaScript files.'], 'Add /robots.txt at the domain root with a Sitemap line. Do not disallow assets or the whole site.');
rule('Missing XML Sitemap', 'quick', ['Generate an XML sitemap (most CMSs and SEO plugins can do this).', 'Publish it at /sitemap.xml and list only canonical, indexable, 200-status URLs.', 'Reference it in robots.txt and submit it in Google Search Console.'], 'Generate /sitemap.xml with all canonical indexable URLs, reference it from robots.txt, and submit it in Search Console.');
rule('Content May Be Rendered by JavaScript', 'involved', ['Test the page with JavaScript disabled to see what crawlers without JS see.', 'Use server-side rendering or pre-rendering for important content (Next.js, Nuxt, etc.).', 'Make sure headings, text and links exist in the initial HTML.'], 'Key content appears to be client-rendered. Consider SSR/SSG so the initial HTML contains the page content and links.');
rule('Slow Page Response', 'involved', ['Check server-side caching (page cache, object cache).', 'Look for slow database queries or heavy plugins.', 'Consider better hosting or a CDN.'], 'Page response time exceeds 3 s. Profile server-side rendering time, enable caching and review slow queries.');
rule('Slow Server Response Time', 'involved', ['Enable full-page caching and a CDN.', 'Profile slow database queries and plugins.', 'Upgrade hosting if the server is under-powered or far from visitors.'], 'Time-to-first-byte is high. Add page/object caching, optimise queries, and consider a CDN or a faster host.');
rule('robots.txt Blocks the Entire Site', 'quick', ['Open /robots.txt and remove "Disallow: /" for production.', 'Replace it with specific rules only for private areas (e.g. /admin/).', 'Re-test in Google Search Console after deploying.'], 'URGENT: robots.txt contains "Disallow: /" and blocks the whole site from search engines. Remove it on production.');
rule('robots.txt Blocks CSS or JavaScript', 'quick', ['Remove Disallow rules that cover CSS, JS, theme or assets folders.', 'Keep Disallow only for private or duplicate paths.', 'Test a page with the URL Inspection tool to confirm it renders.'], 'Remove robots.txt Disallow rules for CSS/JS/asset paths so search engines can render pages.');
rule('robots.txt Does Not Declare a Sitemap', 'quick', ['Add a line such as: Sitemap: https://your-site/sitemap.xml', 'Use the full absolute URL.'], 'Add a "Sitemap:" line to robots.txt.');
rule('Page Blocked by robots.txt', 'quick', ['Check the Disallow rule that matches the page.', 'If the page should be public, narrow or remove the rule.', 'If it should stay private, remove internal links and sitemap entries to it.'], 'robots.txt blocks a page that is linked publicly. Adjust the Disallow rule or the links.');
rule('Noindex via X-Robots-Tag Header', 'moderate', ['Check server config (Apache/nginx), CDN rules and plugins for X-Robots-Tag headers.', 'Remove the noindex value for pages that should be indexed.', 'Verify with a header checker or "curl -I".'], 'The server sends an X-Robots-Tag noindex header for this URL. Remove it from the web-server/CDN/CMS configuration if the page should be indexed.');
rule('Page Set to Nofollow', 'quick', ['Remove nofollow from the page-level robots meta tag unless it is intentional.', 'Use rel="nofollow" on individual links only where needed.'], 'Remove "nofollow" from the robots meta tag of this page unless intended.');
rule('Multiple Canonical Tags', 'quick', ['Keep one canonical tag per page.', 'Check theme, SEO plugin and caching plugin output for duplicates.'], 'This page outputs more than one canonical tag; keep exactly one (usually from the SEO plugin).');
rule('Canonical Points to a Different Domain', 'quick', ['Confirm whether the content is really owned by the other domain.', 'If not, change the canonical to this page\'s own URL.'], 'The canonical tag points to a different domain. Set it to the page\'s own absolute URL unless this is an intentional cross-domain duplicate.');
rule('Canonical Uses HTTP on an HTTPS Page', 'quick', ['Change the canonical URL to https://.', 'Check the SEO plugin/site URL setting uses https.'], 'Canonical uses http:// while the page is https. Update the site URL/canonical generation to https.');
rule('Canonical Points to a Different URL', 'moderate', ['Check whether this page is a true duplicate of the canonical target.', 'If not, set the canonical to the page itself.', 'Check templates where every page canonicalises to the homepage.'], 'Verify the canonical logic: this page points to another URL. Make it self-referencing unless it is a real duplicate.');
rule('Canonical Points to a Broken URL', 'quick', ['Fix the canonical so it points to a working page (HTTP 200).', 'Check for a typo or a page that was moved or deleted.'], 'Canonical target returns an error. Point it to a live URL.');
rule('Sitemap Problem', 'quick', ['Open the sitemap URL and confirm it loads and is valid XML.', 'Regenerate it with your CMS/SEO plugin.', 'Validate it in Search Console.'], 'The sitemap is unreadable/invalid. Regenerate it and validate the XML.');
rule('Sitemap Is Empty', 'quick', ['Regenerate the sitemap.', 'Check that the plugin includes your post types and pages.'], 'Sitemap contains no URLs. Re-run sitemap generation and check inclusion settings.');
rule('Sitemap Contains Invalid URLs', 'quick', ['Make all sitemap URLs absolute (https://domain/path).', 'Regenerate the file.'], 'Sitemap contains non-absolute/invalid URLs; regenerate with full URLs.');
rule('Sitemap Contains URLs From Another Domain', 'quick', ['Remove URLs of other domains from the sitemap.', 'Create separate sitemaps for each domain/subdomain.'], 'Remove foreign-domain URLs from this sitemap.');
rule('Sitemap URLs Use a Different Protocol or Hostname', 'quick', ['Use the exact preferred protocol and hostname (https, www or non-www) in all sitemap URLs.', 'Update the site address setting in your CMS and regenerate.'], 'Sitemap URLs use http or a different www/non-www host than the live site. Fix the site URL setting and regenerate.');
rule('Unexpected URLs in Sitemap', 'quick', ['Exclude URLs with parameters, admin, cart, login and staging hosts.', 'List only clean canonical URLs.'], 'Exclude parameterised/utility/staging URLs from the sitemap.');
rule('Sitemap URL Returns an Error', 'quick', ['Remove dead URLs from the sitemap.', 'Or restore the page / add a 301 redirect.'], 'Remove URLs that return errors from the sitemap, or fix the pages.');
rule('Sitemap URL Redirects', 'quick', ['Replace each redirecting URL with its final destination.', 'Regenerate the sitemap.'], 'List final (non-redirecting) URLs in the sitemap.');
rule('Sitemap URL Is Marked Noindex', 'quick', ['Decide whether the page should be indexed.', 'Remove noindex if yes, otherwise remove the URL from the sitemap.'], 'Resolve the conflict: sitemap lists a noindex page.');
rule('Sitemap URL Canonicalized Elsewhere', 'quick', ['List the canonical URL, not the duplicate, in the sitemap.'], 'Replace non-canonical URLs in the sitemap with their canonical targets.');
rule('Sitemap URL Blocked by robots.txt', 'quick', ['Remove the URL from the sitemap, or allow it in robots.txt.'], 'Resolve the conflict between sitemap and robots.txt.');
rule('Pages Missing From Sitemap', 'quick', ['Add the missing pages to the sitemap.', 'Check the sitemap plugin\'s inclusion/exclusion settings.'], 'Pages found by the crawler are missing from the sitemap. Add them or adjust the generator settings.');
rule('Orphan Page (In Sitemap, Not Linked Internally)', 'moderate', ['Add internal links to the page from relevant pages or navigation.', 'If the page is obsolete, remove it from the sitemap and redirect or delete it.'], 'This page has no internal links. Link to it from relevant pages or retire it.');
rule(/Does Not Resolve$/, 'moderate', ['Add the missing DNS record (A/AAAA or CNAME) at your DNS provider.', 'Point it to the same destination as the main hostname, or redirect it.'], 'Add the missing DNS record for this hostname or redirect it to the primary hostname.');
rule('Only One Nameserver', 'moderate', ['Add a second nameserver at your registrar/DNS provider.', 'Use a DNS provider that supplies at least two.'], 'The domain lists a single nameserver. Add at least one more for redundancy.');
rule('Nameservers Not Found for Domain', 'moderate', ['Check delegation (NS records) at your registrar.', 'Verify with an external DNS tool before changing anything.'], 'NS lookup returned nothing. Verify delegation at the registrar.');
rule('Missing SPF Record', 'quick', ['Add a TXT record starting with v=spf1 listing the services that send your email.', 'End it with ~all or -all.'], 'Add an SPF TXT record for the domain covering all email senders.');
rule('Missing DMARC Record', 'quick', ['Add a TXT record at _dmarc.yourdomain with v=DMARC1; p=none; rua=mailto:you@domain to start monitoring.', 'Tighten to quarantine/reject after reviewing reports.'], 'Add a DMARC TXT record (_dmarc) starting with p=none and reporting enabled.');
rule('No Email (MX) Records', 'quick', ['If this domain should receive email, add MX records from your mail provider.', 'Ignore if email is on another domain.'], 'No MX records. Add them if the domain should receive email.');
rule(/^Domain (Registration Expired|Expires Within 14 Days|Expiring Soon|Expiring Within 60 Days)$/, 'quick', ['Log in to your registrar and renew the domain now.', 'Enable auto-renew and check the payment method.', 'Add the expiry date to a calendar reminder.'], 'Domain registration is expiring/expired. Renew at the registrar and enable auto-renew.');
rule('HTTP Does Not Redirect to HTTPS', 'quick', ['Redirect all http:// requests to https:// with a 301.', 'Do it at the server/CDN level.'], 'Make the HTTP→HTTPS redirect point to https:// with a 301.');
rule('HTTP Version Is Not Redirected to HTTPS', 'quick', ['Add a site-wide 301 redirect from http:// to https://.', 'Check that the https certificate covers the same hostnames.'], 'Add a global 301 from http to https (web server, .htaccess, nginx or CDN).');
rule('HTTP to HTTPS Redirect Is Temporary', 'quick', ['Change the redirect status code from 302/307 to 301 (or 308).'], 'Use 301/308 for the HTTP→HTTPS redirect.');
rule('HTTP Version of the Site Is Not Reachable', 'quick', ['Open port 80 and redirect to https.', 'Check firewall / load balancer rules.'], 'Port 80 is not answering. Listen on 80 and redirect to https.');
rule('Both www and non-www Versions Serve the Site', 'quick', ['Pick one preferred hostname.', 'Redirect the other with a 301 and use the preferred one in canonicals and sitemap.'], 'Redirect www↔non-www with a 301 so only one hostname serves content.');
rule('HTML Not Compressed', 'quick', ['Enable gzip or Brotli compression on the web server or CDN.', 'Include text/html, css and javascript types.'], 'Enable gzip/Brotli for text/html (nginx: gzip on; Apache: mod_deflate/mod_brotli).');
rule('CSS/JavaScript Not Compressed', 'quick', ['Enable gzip or Brotli for CSS and JavaScript.', 'Many CDNs (Cloudflare etc.) offer this with one switch.'], 'Enable compression for text/css and application/javascript.');
rule('Static Assets Have No Cache Headers', 'moderate', ['Send Cache-Control: public, max-age=31536000, immutable for versioned static files.', 'Use file names with hashes/versions so updates still work.', 'Check CDN cache settings.'], 'Add Cache-Control headers for static assets (long max-age with versioned file names).');
rule('Static Assets Marked No-Cache', 'quick', ['Remove no-store/no-cache from static file responses.', 'Use long cache lifetimes with versioned file names.'], 'Static assets send no-cache/no-store; allow caching.');
rule('Short Cache Lifetime on Static Assets', 'quick', ['Increase max-age for static files to at least 30 days (1 year with versioned names).'], 'Increase Cache-Control max-age for static assets.');
rule('Default Server 404 Page', 'moderate', ['Create a branded 404 page with navigation, search and a contact link.', 'Configure the server/CMS to use it (it must still return HTTP 404).'], 'Create and configure a custom 404 template that returns status 404.');
rule('Error Page Has No Navigation Links', 'quick', ['Add links to the homepage, main sections and contact to the 404 page.'], 'Add navigation links to the 404 template.');
rule('Missing Pages Return HTTP 200 (Soft 404)', 'moderate', ['Make the application return a real 404 status code for unknown URLs.', 'Keep your friendly error page content, but change the status.', 'Check with "curl -I" on a made-up URL.'], 'Unknown URLs return 200. Configure the router/CMS to send HTTP 404 for them.');
rule('Missing Pages Redirect Instead of Returning 404', 'moderate', ['Stop redirecting unknown URLs to the homepage.', 'Return a 404 page instead; redirect only specific moved URLs.'], 'Replace catch-all redirects with a proper 404 response.');
rule('Missing Pages Return 403 Forbidden', 'moderate', ['Check firewall/WAF and file-permission rules.', 'Unknown URLs should return 404, not 403.'], 'Missing URLs return 403. Review WAF and server rules.');
rule('Server Error on Missing Pages', 'involved', ['Check the error log for the exception thrown on unknown URLs.', 'Fix the routing/404 handler.'], 'Requests for unknown URLs cause a 5xx. Fix the not-found handler.');
rule('JavaScript Errors on Page Load', 'involved', ['Open DevTools → Console on the page and note the red errors.', 'Fix the failing script or remove the broken plugin/library.', 'Retest after each change.'], 'Uncaught JavaScript errors occur on load (messages are in the evidence). Fix or remove the failing scripts.');
rule('JavaScript Console Errors', 'moderate', ['Open DevTools → Console and review the errors.', 'Fix or remove the failing code or third-party widget.'], 'Console errors on load; see evidence and clean them up.');
rule('Mixed Content Blocked by Browser', 'quick', ['Change http:// resource URLs to https://.', 'Use protocol-relative or relative URLs where possible.'], 'Update insecure resource URLs to https.');
rule('Failed Network Requests', 'moderate', ['Open DevTools → Network and filter by failed (red) requests.', 'Restore missing files or correct their URLs.', 'Remove references to services you no longer use.'], 'Some resources fail to load (see list in evidence). Fix paths or remove dead references.');

// ------------------------------------------------------------------ SEO
rule('Missing Title Tag', 'quick', ['Add a unique <title> (50–60 characters) describing the page.', 'Put the main topic first and your brand last.'], 'Add a unique <title> to this page template/page.');
rule('Duplicate Title Tag', 'quick', ['Write a unique title for each page.', 'If templates generate titles, include the page name or topic.'], 'Pages share an identical <title>. Make each unique.');
rule('Title Length Out of Range', 'quick', ['Aim for 30–60 characters so the full title shows in results.', 'Move the key words to the start.'], 'Adjust the <title> length to roughly 30–60 characters.');
rule('Missing Meta Description', 'quick', ['Write a unique meta description (about 120–155 characters).', 'Summarise the page and include a reason to click.'], 'Add a unique meta description to this page.');
rule('Duplicate Meta Description', 'quick', ['Write a different meta description for each page.'], 'Meta descriptions are duplicated; make them unique per page.');
rule('Meta Description Length Out of Range', 'quick', ['Keep descriptions between about 70 and 160 characters.'], 'Adjust the meta description length.');
rule('Missing H1', 'quick', ['Add one H1 that states the main topic of the page.', 'Do not use an image or logo as the only H1.'], 'Add a single descriptive <h1> to the page.');
rule('Multiple H1 Tags', 'quick', ['Keep one H1 per page and change the others to H2/H3.'], 'Reduce to one <h1> and demote the rest.');
rule('Incomplete Open Graph Metadata', 'quick', ['Add og:title, og:description, og:image and og:url meta tags.', 'Use an image of at least 1200×630px.', 'Test with a social-media debugger.'], 'Add the full set of Open Graph tags (title, description, image, url, type).');
rule('Missing Twitter Card Metadata', 'quick', ['Add twitter:card (summary_large_image), twitter:title, twitter:description and twitter:image.'], 'Add Twitter/X Card meta tags.');
rule('Images Missing Alt Text', 'quick', ['Add a short, descriptive alt attribute to each meaningful image.', 'Use alt="" for purely decorative images.', 'Do not stuff keywords.'], 'Add descriptive alt text to images (alt="" for decorative ones).');
rule('No Structured Data Detected', 'moderate', ['Add JSON-LD for your Organization/LocalBusiness on the homepage.', 'Add Article, Product, FAQ or Breadcrumb markup where relevant.', 'Validate with Google\'s Rich Results Test.'], 'Add schema.org JSON-LD (Organization/LocalBusiness at minimum) and validate it.');
rule('No Internal Links Found', 'moderate', ['Link to your important pages from the navigation and body content.', 'Use descriptive anchor text.'], 'Add internal links so pages can be discovered.');
rule('Invalid JSON-LD (Parse Error)', 'quick', ['Copy the JSON-LD into a JSON validator and fix the syntax error (commas, quotes, brackets).', 'Re-test with Google\'s Rich Results Test.'], 'Fix the JSON syntax error in the JSON-LD block (message in evidence).');
rule('JSON-LD Missing @context', 'quick', ['Add "@context": "https://schema.org" at the top of the JSON-LD object.'], 'Add "@context": "https://schema.org" to the JSON-LD.');
rule('JSON-LD Unexpected @context', 'quick', ['Use "https://schema.org" as @context.'], 'Set @context to https://schema.org.');
rule('JSON-LD Missing @type', 'quick', ['Add "@type" (e.g. Organization, Product, Article) to each entity.'], 'Add @type to every JSON-LD entity.');
rule(/^Schema .+ Missing Properties$/, 'quick', ['Add the missing properties listed in the evidence.', 'Make sure values are not empty and match what is visible on the page.', 'Validate with the Rich Results Test.'], 'Complete the JSON-LD properties listed in the evidence.');
rule('Schema BreadcrumbList Invalid Items', 'quick', ['Give each breadcrumb item a position (1,2,3…) and a name.'], 'Fix BreadcrumbList items: add position and name.');
rule('Schema FAQPage Invalid Questions', 'quick', ['Make each FAQ entry have a question (name) and an acceptedAnswer with text.'], 'Fix FAQPage entries to include name and acceptedAnswer.text.');
rule('Schema Product Offer Incomplete', 'quick', ['Add price and priceCurrency to the offer.'], 'Add price and priceCurrency to Product.offers.');
rule('Homepage Has No Organization or WebSite Schema', 'quick', ['Add Organization (or LocalBusiness) JSON-LD with name, url, logo and contact details to the homepage.'], 'Add Organization/LocalBusiness JSON-LD to the homepage.');
rule('Language Attribute Does Not Match Content', 'quick', ['Set <html lang="bn"> for Bangla pages and <html lang="en"> for English pages.', 'Use bn-BD or en-US only if you target that region.'], 'Correct the lang attribute on <html> to match the page language.');
rule('Mixed Bangla and English Content on One Page', 'moderate', ['Prefer one main language per URL.', 'Wrap foreign phrases with lang="en" or lang="bn" attributes.'], 'Consider separating languages per URL and mark phrases with lang attributes.');
rule('Page Does Not Declare UTF-8 Encoding', 'quick', ['Add <meta charset="utf-8"> as the first element in <head>.', 'Send Content-Type: text/html; charset=utf-8 from the server.', 'Save files as UTF-8.'], 'Declare UTF-8 in <meta charset> and the Content-Type header.');
rule('Invalid hreflang Value', 'quick', ['Use valid codes like en, bn, bn-BD, en-US or x-default.'], 'Fix hreflang codes to valid ISO language/region values.');
rule('Duplicate hreflang Entries', 'quick', ['List each language/region only once per page.'], 'Remove duplicate hreflang entries.');
rule('Relative URL in hreflang', 'quick', ['Use absolute URLs including https:// in hreflang tags.'], 'Convert hreflang hrefs to absolute URLs.');
rule('hreflang Missing Self-Reference', 'quick', ['Add a hreflang entry for the page itself in the set.'], 'Add a self-referencing hreflang entry.');
rule('hreflang Missing x-default', 'quick', ['Add <link rel="alternate" hreflang="x-default" href="..."> pointing to your default language page.'], 'Add an x-default hreflang.');
rule('hreflang Missing Return Link', 'quick', ['Make the target page list this page as an alternate too.', 'hreflang sets must link to each other.'], 'Make hreflang reciprocal between the pages involved.');
rule('Multiple Languages Without hreflang', 'moderate', ['Add hreflang alternates between Bangla and English versions of each page.', 'Add x-default.'], 'Add hreflang annotations linking each Bangla page with its English counterpart.');

// ------------------------------------------------------------------ Security
rule('Not Served Over HTTPS', 'involved', ['Install an SSL certificate (free via Let\'s Encrypt or your host).', 'Redirect all http:// URLs to https://.', 'Update internal links, canonicals and sitemap to https.'], 'Enable HTTPS with a valid certificate and redirect all HTTP traffic to it.');
rule(/^SSL Certificate (Expired|Expires Within 7 Days|Expiring Soon)$/, 'quick', ['Renew the certificate now (or fix the failing auto-renew job).', 'Check that the new certificate and its chain are installed and the web server restarted.', 'Set up expiry alerts.'], 'The SSL certificate expires/expired. Renew and verify auto-renewal (certbot/cron/host panel).');
rule('SSL Certificate Does Not Match the Domain', 'moderate', ['Issue a certificate that includes this exact hostname (and www).', 'Install it on the correct virtual host.'], 'The certificate does not cover this hostname. Reissue with the correct names (SAN).');
rule('Self-Signed SSL Certificate', 'moderate', ['Replace it with a certificate from a trusted authority (e.g. Let\'s Encrypt).'], 'Replace the self-signed certificate with a CA-issued one.');
rule('SSL Certificate Not Trusted', 'moderate', ['Install the full certificate chain (including intermediates).', 'Check with an SSL testing tool.'], 'The chain is not trusted/incomplete. Install the intermediate certificates.');
rule('Outdated TLS Version', 'moderate', ['Disable TLS 1.0/1.1 and enable TLS 1.2 and 1.3.'], 'Server negotiates an outdated TLS version; update TLS configuration.');
rule('Missing HSTS Header', 'quick', ['Send Strict-Transport-Security: max-age=31536000; includeSubDomains after confirming HTTPS works everywhere.'], 'Add the Strict-Transport-Security header.');
rule('Missing Content-Security-Policy', 'involved', ['Start with Content-Security-Policy-Report-Only to see what would break.', 'Allow only the script, style and image sources you use.', 'Move to enforcing mode.'], 'Add a Content-Security-Policy (start in report-only mode).');
rule('Missing X-Content-Type-Options', 'quick', ['Send the header X-Content-Type-Options: nosniff.'], 'Add X-Content-Type-Options: nosniff.');
rule('Missing Referrer-Policy', 'quick', ['Send Referrer-Policy: strict-origin-when-cross-origin.'], 'Add a Referrer-Policy header.');
rule('Missing Permissions-Policy', 'quick', ['Send a Permissions-Policy header that disables features you do not use (camera, microphone, geolocation).'], 'Add a Permissions-Policy header.');
rule('Possible Mixed Content', 'quick', ['Change http:// resource links to https://.', 'Check images, scripts, CSS and iframes.'], 'Update insecure resource URLs to https.');
rule('Insecure (HTTP) Scripts or Styles on HTTPS Page', 'quick', ['Load the script/style over https://.', 'If the host has no https, host the file yourself or replace it.'], 'Switch HTTP script/style URLs to HTTPS.');
rule('Server Technology Disclosed (X-Powered-By)', 'quick', ['Remove the X-Powered-By header (PHP: expose_php=Off; Express: app.disable("x-powered-by")).'], 'Remove the X-Powered-By header.');
rule('Server Version Disclosed', 'quick', ['Hide the version (nginx: server_tokens off; Apache: ServerTokens Prod).'], 'Hide the server version in the Server header.');
rule('Environment File (.env) Publicly Accessible', 'moderate', ['Block access to the file immediately (deny rule or remove it from the web root).', 'Treat every secret in it as compromised: rotate passwords, API keys, tokens.', 'Move such files outside the public web root.'], 'CRITICAL: /.env is publicly downloadable. Remove/deny it now and rotate all credentials in it.');
rule('Git Repository Publicly Accessible', 'moderate', ['Block /.git in the web-server config or remove the folder from the web root.', 'Assume source code and any committed secrets are exposed; rotate them.', 'Deploy from a build, not a git checkout.'], 'CRITICAL: /.git is exposed. Deny access, remove it from the web root and rotate any secrets in the repository history.');
rule('Configuration Backup File Publicly Accessible', 'moderate', ['Delete backup/config copies from the web root.', 'Rotate the database password and keys that were in it.'], 'Delete the exposed config backup and rotate the credentials it contained.');
rule('phpinfo() Page Publicly Accessible', 'quick', ['Delete the phpinfo file or restrict it to admins.'], 'Remove phpinfo.php from production.');
rule('.DS_Store File Publicly Accessible', 'quick', ['Delete .DS_Store files from the server.', 'Deploy from a clean build that excludes them.'], 'Remove .DS_Store files from the deployed site.');
rule('Apache Server Status Page Publicly Accessible', 'quick', ['Restrict /server-status to localhost or admin IPs.'], 'Restrict the server-status endpoint.');
rule('Directory Listing Enabled', 'quick', ['Disable directory indexing (Apache: Options -Indexes; nginx: autoindex off).', 'Add an empty index file if needed.'], 'Disable directory listing on the web server.');
rule('Backup Archive Publicly Accessible', 'quick', ['Delete or move backup files out of the web root.', 'Check what the archive contained and rotate secrets if needed.'], 'Remove the public backup archive and review its contents for secrets.');
rule(/^Possible Exposed Secret in Page Source/, 'moderate', ['Revoke/rotate the exposed key immediately.', 'Move the secret to server-side code or environment variables.', 'Review access logs for misuse.'], 'A secret-looking value is present in public page source. Rotate it and move it server-side.');

// ------------------------------------------------------------------ Mobile
rule('Missing Viewport Meta Tag', 'quick', ['Add <meta name="viewport" content="width=device-width, initial-scale=1"> to the <head>.'], 'Add the viewport meta tag to the page template.');
rule('Non-Responsive Viewport Configuration', 'quick', ['Use width=device-width in the viewport tag.', 'Avoid fixed widths such as width=1024.'], 'Set viewport to width=device-width, initial-scale=1.');
rule('Possible Fixed-Width Elements', 'moderate', ['Replace fixed pixel widths with max-width: 100% or relative units.', 'Test in the browser\'s mobile view.'], 'Replace fixed widths with fluid CSS (max-width/%/flex/grid).');
rule('Very Small Text on Links', 'quick', ['Use at least 16px body text and 14px minimum for links.', 'Increase spacing around links.'], 'Increase font size of tiny link/text styles.');
rule('Horizontal Scrolling on Mobile', 'moderate', ['Find the elements named in the evidence (DevTools mobile view, 375px).', 'Give images/tables/embeds max-width: 100% and let tables scroll in a wrapper.', 'Avoid fixed widths and negative margins.'], 'The page overflows horizontally at 375px; fix the elements listed in the evidence.');
rule('Small Tap Targets', 'moderate', ['Make buttons and links at least 44×44px (padding is fine).', 'Leave space between neighbouring targets.'], 'Increase tap target size/spacing to at least 44×44px.');
rule('Tiny Text on Mobile', 'quick', ['Use at least 14–16px for body text on phones.', 'Check text set in px inside fixed containers.'], 'Raise the minimum font size on mobile.');

// ------------------------------------------------------------------ Accessibility
rule('Form Fields Missing Labels', 'quick', ['Add a <label for="..."> for each field, or aria-label if a visible label is not possible.', 'Placeholders alone are not labels.'], 'Associate every input with a <label> (for/id) or aria-label.');
rule('Heading Levels Skipped', 'quick', ['Use headings in order (H1 → H2 → H3).', 'Choose heading levels by structure, not by size; style with CSS.'], 'Fix heading hierarchy so levels are not skipped.');
rule('Links or Buttons With No Accessible Text', 'quick', ['Add visible text, or aria-label for icon-only links and buttons.', 'Add alt text to images used as links.'], 'Give icon-only links/buttons an accessible name (text or aria-label).');
rule('Missing Language Attribute', 'quick', ['Add lang="bn" or lang="en" to the <html> tag.'], 'Add the lang attribute to <html>.');
rule('Low Color Contrast', 'moderate', ['Darken text or lighten the background until the contrast ratio is at least 4.5:1 (3:1 for large text).', 'Check with a contrast checker.'], 'Increase text/background contrast to WCAG AA ratios (listed in evidence).');

// ------------------------------------------------------------------ Performance / Resources
rule('Poor Largest Contentful Paint (LCP)', 'involved', ['Compress and properly size the largest image/hero.', 'Preload the LCP image and avoid lazy-loading it.', 'Improve server response time and remove render-blocking resources.'], 'LCP is poor. Optimise the hero image, preload it, cut render-blocking assets and improve TTFB.');
rule('LCP Needs Improvement', 'moderate', ['Optimise the hero image and server response time.'], 'LCP is borderline; optimise the hero image and server response.');
rule('Poor Cumulative Layout Shift (CLS)', 'moderate', ['Set width and height on images, videos and iframes.', 'Reserve space for ads, banners and embeds.', 'Avoid inserting content above existing content.'], 'Fix layout shifts: dimensions on media, reserved space for dynamic elements, font-display swap.');
rule('High Total Blocking Time (TBT)', 'involved', ['Defer or remove unused JavaScript.', 'Split large bundles and delay third-party scripts.'], 'Reduce main-thread JavaScript (code splitting, defer third parties).');
rule('Render-Blocking Resources', 'moderate', ['Defer non-critical CSS and JavaScript (defer/async).', 'Inline critical CSS.'], 'Add defer/async to scripts and load non-critical CSS asynchronously.');
rule('Text Compression Not Enabled', 'quick', ['Enable gzip/Brotli compression on the server or CDN.'], 'Enable text compression (gzip/Brotli).');
rule('Large Page Size', 'moderate', ['Compress images and use modern formats.', 'Remove unused scripts and fonts.'], 'Total page weight is high; compress images and drop unused assets.');
rule('Images Without Width/Height', 'quick', ['Add width and height attributes (or CSS aspect-ratio) to every <img>.'], 'Add width/height attributes to images to prevent layout shift.');
rule('Images Could Use WebP or AVIF', 'moderate', ['Convert JPEG/PNG images to WebP or AVIF.', 'Serve them with <picture> or via your CDN/plugin.'], 'Serve WebP/AVIF versions of images.');
rule('Images Not Lazy-Loaded', 'quick', ['Add loading="lazy" to images below the fold (not the hero).'], 'Add loading="lazy" to below-the-fold images.');
rule('Large Image', 'quick', ['Resize the image to the largest size it is displayed at.', 'Compress it (aim for under 200 KB) or convert to WebP.'], 'Resize and compress this image.');
rule('Very Large Image', 'quick', ['Resize to the display size (e.g. 1600px wide max).', 'Compress and convert to WebP/AVIF.'], 'This image is over 1 MB: resize, compress and convert it.');
rule('Broken Image', 'quick', ['Fix the image URL or re-upload the file.', 'Remove the tag if the image is no longer needed.'], 'Fix or remove the broken image reference.');
rule('Render-Blocking Scripts in <head>', 'quick', ['Add defer (or async) to scripts in the <head>.', 'Move scripts to the end of <body> if they do not need to run early.'], 'Add defer/async to head scripts or move them to the end of body.');
rule('Many Separate Stylesheets', 'moderate', ['Combine and minify CSS.', 'Inline critical CSS and load the rest asynchronously.'], 'Bundle/minify stylesheets.');
rule('Too Many Script Files', 'moderate', ['Remove unused plugins and scripts.', 'Bundle and defer the rest.'], 'Reduce the number of script files (remove unused, bundle, defer).');
rule('CSS @import Used', 'quick', ['Replace @import with <link rel="stylesheet"> tags or bundle the CSS.'], 'Replace CSS @import with link tags/bundling.');
rule('Large Inline Scripts', 'moderate', ['Move big inline scripts into external, cacheable files.'], 'Move large inline JS to external files.');
rule('jQuery Loaded More Than Once', 'quick', ['Keep one version of jQuery.', 'Check theme and plugins that load their own copy.'], 'Remove duplicate jQuery includes.');
rule('Too Many Font Families', 'quick', ['Use at most two font families and only the weights you need.'], 'Reduce font families/weights.');
rule('Google Fonts Without Preconnect', 'quick', ['Add <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin> before the Google Fonts link.'], 'Add preconnect hints for Google Fonts.');
rule('Fonts Without font-display: swap', 'quick', ['Add &display=swap to the Google Fonts URL or font-display: swap to @font-face.'], 'Set font-display: swap.');
rule('Many Font Files Loaded', 'moderate', ['Drop unused weights/styles.', 'Subset fonts and use WOFF2.'], 'Reduce the number of font files and use WOFF2 subsets.');
rule('Many Third-Party Hosts', 'moderate', ['Remove third-party scripts and widgets you do not need.', 'Self-host critical libraries and fonts.'], 'Reduce third-party dependencies.');

// ------------------------------------------------------------------ Business
rule('No Contact Information Found', 'quick', ['Add a Contact page linked from the main menu and footer.', 'Show at least an email address, phone number and a contact form.'], 'Add visible contact details and a contact form.');
rule('No Contact Page Found', 'quick', ['Create a Contact page and link it from the menu and footer.'], 'Create a Contact page and link it in the navigation.');
rule('No Email Address Found', 'quick', ['Show a business email address as a mailto: link on the contact page and footer.'], 'Add a visible mailto: email address.');
rule('No Phone Number Found', 'quick', ['Show a phone number (and WhatsApp if used) in the header or footer and on the contact page.'], 'Add a phone number as a tel: link.');
rule('No Contact Form Found', 'quick', ['Add a short contact form (name, email, message).', 'Confirm submissions reach your inbox and test it.'], 'Add a working contact form.');
rule('No Physical Address Found', 'quick', ['Add your business address to the footer or contact page, with a map if useful.'], 'Add a business address (and LocalBusiness schema).');
rule('Phone Number Is Not Click-to-Call', 'quick', ['Wrap the number in <a href="tel:+880…">.'], 'Convert phone numbers to tel: links.');
rule('No Service or Product Page Found', 'moderate', ['Create pages that explain each service or product, benefits and next steps.', 'Link them in the main navigation.'], 'Add service/product pages and link them in the menu.');
rule('No Pricing Information Found', 'moderate', ['Add pricing, "starting from" prices or a clear quote process.'], 'Add pricing or a "request a quote" explanation.');
rule('No About Page Found', 'quick', ['Add an About page: who you are, experience, team, location.'], 'Add an About page.');
rule('No Trust Signals Found', 'moderate', ['Add customer testimonials, reviews, client logos, case studies or certifications.', 'Use real names and photos when possible.'], 'Add social proof (testimonials, logos, case studies) near calls-to-action.');
rule('No Call-to-Action Buttons Found', 'quick', ['Add a clear button such as "Get a free quote" or "Contact us" in the first screen.', 'Repeat it after key sections.'], 'Add prominent CTA buttons to the homepage.');
rule('Homepage Has No Call-to-Action', 'quick', ['Add a primary CTA button in the hero section of the homepage.'], 'Add a CTA to the homepage hero.');
rule('No Inquiry Form or Direct Enquiry Path', 'quick', ['Add an enquiry form, or show both phone and email prominently.'], 'Provide an enquiry form or clear direct contact options.');
rule('Only One Way to Contact You', 'quick', ['Add more channels: form, phone, email, WhatsApp or chat.'], 'Add a second contact channel.');
rule('Long Inquiry Form', 'quick', ['Cut the form to the essential fields (name, email, message).'], 'Shorten the enquiry form.');
rule('Form Without a Submit Button', 'quick', ['Add a visible submit button.', 'Test the form end-to-end.'], 'Add a submit button and test the form.');
rule('Privacy Policy Not Found', 'quick', ['Publish a privacy policy that matches how you collect and use data.', 'Link it in the footer and next to forms.', 'Have it reviewed by a legal professional.'], 'Publish a privacy policy page and link it in the footer.');
rule('Terms Page Not Found', 'quick', ['Publish terms & conditions and link them in the footer.'], 'Add a Terms page and link it.');
rule('Tracking Scripts Without a Visible Cookie Notice', 'moderate', ['Add a consent banner (CookieYes, Cookiebot, etc.) that blocks non-essential trackers until consent.', 'Describe cookies in your privacy policy.', 'Ask a legal professional what applies to your audience.'], 'Trackers load without a consent mechanism. Add a consent tool that gates non-essential scripts.');

// ------------------------------------------------------------------ JavaScript-rendered sites, technology, duplicates
rule('Content Only Appears After JavaScript Runs', 'involved', ['Prerender or server-render the public pages so the first HTML already contains the content (SSR/SSG, e.g. Next.js, or a prerender step for Vite/React).', 'At minimum put the page title, meta description, h1 and key text in the server HTML.', 'Re-check with View Source: you should see your real text, not just an empty root element.'], 'The server sends an almost empty HTML shell and JavaScript builds the page. Please add SSR or prerendering for public pages so crawlers, link previews and AI bots get real content.');
rule('Social Preview Tags Only Added by JavaScript', 'moderate', ['Put og:title, og:description, og:image and twitter:card tags in the HTML the server sends (prerender or SSR).', 'Facebook, WhatsApp, LinkedIn and X do not run JavaScript when they build link previews.'], 'Open Graph/Twitter tags exist only after JavaScript runs, so social link previews will be empty. Render them on the server or prerender.');
rule('Meta Description Only Added by JavaScript', 'moderate', ['Add the description to the server HTML (prerender/SSR), or at least a default in index.html.'], 'Meta description is injected by JavaScript only. Add it to the server-sent HTML.');
rule('Outdated JavaScript Library (jQuery)', 'quick', ['Upgrade jQuery to the latest 3.x release.', 'Test forms, sliders and menus after the upgrade.', 'Remove it entirely if nothing uses it.'], 'jQuery is older than 3.5.0 (known XSS issues). Upgrade to the latest 3.x.');
rule('Outdated CSS Framework (Bootstrap)', 'involved', ['Plan an upgrade to a supported Bootstrap version.', 'Upgrade in a staging copy first, since class names changed between versions.'], 'Bootstrap is on an unsupported old version; plan an upgrade.');
rule('End-of-Life Framework (AngularJS)', 'involved', ['Plan a migration to a supported framework.', 'Until then limit exposure: keep the app behind updated infrastructure and review for XSS.'], 'AngularJS is end-of-life since Dec 2021; plan a migration.');
rule('Generator Tag Reveals Software Version', 'quick', ['Remove the <meta name="generator"> tag (WordPress: a small snippet or a security plugin; other CMSs have a setting).'], 'Remove the generator meta tag that exposes the software version.');
rule('Multiple Title Tags', 'quick', ['Keep one <title> per page.', 'Check theme, SEO plugin and any hard-coded title in the template.'], 'Page outputs more than one <title>; leave only one.');
rule('Duplicate Meta Description Tags', 'quick', ['Keep one meta description per page.', 'Check the SEO plugin and the theme header for a second one.'], 'Remove the duplicate meta description tag.');
rule('Duplicate Viewport Tags', 'quick', ['Keep a single viewport meta tag.'], 'Remove the extra viewport meta tag.');
rule('Same Script Loaded More Than Once', 'quick', ['Find where the script is included twice (theme + plugin, or two templates).', 'Keep one include and test the page.'], 'The same script is included more than once; remove the duplicate include.');
rule('Same Stylesheet Loaded More Than Once', 'quick', ['Keep one <link> per stylesheet.'], 'Remove the duplicate stylesheet include.');
rule('Duplicate Element IDs', 'quick', ['Make each id unique (use classes for repeated styling).', 'Check repeated components/templates that hard-code the same id.'], 'IDs are duplicated in the markup; make each id unique.');
rule('Duplicate Structured Data Block', 'quick', ['Output each JSON-LD block once (a theme and an SEO plugin often both add one).'], 'Identical JSON-LD is output more than once; remove the duplicate.');

// ------------------------------------------------------------------ cookies, meta assets, content, link structure, axe
rule('Cookie Without Secure Flag', 'quick', ['Set the Secure flag on every cookie (web framework or server setting).', 'Check cookies set by plugins and third-party tools as well.'], 'Cookies are sent without the Secure attribute; set Secure on all cookies.');
rule('Session Cookie Without HttpOnly', 'quick', ['Set HttpOnly on session and login cookies.', 'In most frameworks this is one setting in the session configuration.'], 'Session cookie lacks HttpOnly; enable it in the session config.');
rule('Cookie Without SameSite Attribute', 'quick', ['Set SameSite=Lax (or Strict) on your own cookies.'], 'Add SameSite=Lax to first-party cookies.');
rule('SameSite=None Cookie Without Secure', 'quick', ['Add the Secure flag, or change SameSite to Lax/Strict.'], 'Cookies using SameSite=None must also set Secure.');
rule('Tracking Cookies Set Before Any Consent', 'moderate', ['Load analytics and ad scripts only after the visitor accepts (a consent tool can do this).', 'Describe the cookies in your privacy policy.', 'Ask a legal professional what applies to your audience.'], 'Tracking cookies are set on first load. Gate non-essential scripts behind consent.');
rule('Open Graph Image URL Is Not Absolute', 'quick', ['Use the full address: https://yoursite.com/images/share.jpg'], 'Make og:image an absolute https URL.');
rule('Open Graph Image Is Broken', 'quick', ['Open the image address in a browser and fix or re-upload the file.', 'Update og:image to the working address.'], 'og:image returns an error; fix the file or the URL.');
rule('Open Graph Image Is Not an Image', 'quick', ['Point og:image at a real JPG/PNG/WebP file, not a web page.'], 'og:image does not return an image content type.');
rule('Open Graph Image Too Small', 'quick', ['Use an image of at least 1200×630 pixels.'], 'Replace the og:image with a 1200×630 image.');
rule('Open Graph Image Could Be Larger', 'quick', ['Use a 1200×630 image for the sharpest preview.'], 'Use a 1200×630 og:image.');
rule('Open Graph Image Very Large', 'quick', ['Compress the image to under 1 MB.'], 'Compress the og:image file.');
rule('Favicon Is Missing or Broken', 'quick', ['Add a favicon file (favicon.ico or favicon.svg/png) to the site root.', 'Make the <link rel="icon"> point to the real file name.'], 'The favicon link points to a missing file. Fix the path or add the file.');
rule('No Apple Touch Icon', 'quick', ['Add a 180×180 PNG and <link rel="apple-touch-icon" href="/apple-touch-icon.png">.'], 'Add an apple-touch-icon.');
rule('Web App Manifest Not Found', 'quick', ['Fix the manifest link or remove it.'], 'The manifest link points to a missing file.');
rule('Web App Manifest Incomplete', 'quick', ['Add "name" and "icons" (192px and 512px) to the manifest.'], 'Complete the web app manifest.');
rule('Web App Manifest Is Invalid', 'quick', ['Validate the JSON (commas, quotes) and reload.'], 'Fix the JSON syntax of the manifest.');
rule('No security.txt File', 'quick', ['Create /.well-known/security.txt with a Contact: line (securitytxt.org can generate one).'], 'Add a security.txt file with a Contact line.');
rule('No CAA Record', 'quick', ['Add a CAA DNS record naming your certificate authority (for example 0 issue "letsencrypt.org").'], 'Add a CAA record at the DNS provider.');
rule('Very Thin Content', 'involved', ['Write useful, original text that answers what visitors come for.', 'If the page has no purpose, merge it into another page or remove it.'], 'Page has almost no text; expand or merge it.');
rule('Thin Content', 'moderate', ['Add depth: examples, details, FAQs and clear next steps.'], 'Page content is short; consider expanding it.');
rule('Long Page Without Subheadings', 'quick', ['Break the text into sections with H2/H3 headings.'], 'Add subheadings to the long page.');
rule('Near-Duplicate Page Content', 'moderate', ['Merge the pages into one, or rewrite each to be clearly different.', 'If both must stay, add a canonical tag on the duplicate pointing to the main page.'], 'Pages share almost identical text; merge, rewrite or canonicalise.');
rule('Page Is Too Many Clicks From Home', 'moderate', ['Link the page from the menu, homepage or a hub page.', 'Keep important pages within 3 clicks of the homepage.'], 'Add internal links so this page is closer to the homepage.');
rule('Page Has Only One Internal Link Pointing to It', 'quick', ['Link to the page from related pages and from menus or hubs.'], 'Add more internal links to this page.');
rule('Generic Link Text', 'quick', ['Replace "click here / read more" with words that describe the target ("see our pricing plans").'], 'Use descriptive anchor text instead of generic phrases.');
rule('Too Many Links on One Page', 'moderate', ['Remove low-value links (huge menus, tag clouds).'], 'Reduce the number of links on the page.');
rule('Internal Links Marked Nofollow', 'quick', ['Remove rel="nofollow" from links to your own pages.'], 'Remove nofollow from internal links.');
rule(/^Accessibility: /, 'moderate', ['Open the rule link in the explanation: it shows the exact problem and how to fix it.', 'Fix the example element shown in the evidence, then check the other pages that use the same component.'], 'An accessibility rule fails (see evidence and the axe-core link in the explanation). Fix the component and retest.');

rule('Missing Clickjacking Protection', 'quick', ['Send the header X-Frame-Options: SAMEORIGIN, or better a Content-Security-Policy with frame-ancestors \'self\'.', 'Allow framing only by sites that truly need it.'], 'Add X-Frame-Options: SAMEORIGIN or CSP frame-ancestors to all HTML responses.');
rule('Weak HSTS Policy', 'quick', ['Raise Strict-Transport-Security max-age to at least 31536000 (1 year).', 'Add includeSubDomains once every subdomain uses HTTPS.'], 'Increase the HSTS max-age to one year.');
rule('Third-Party Scripts Without Integrity (SRI)', 'quick', ['Add integrity="sha384-…" and crossorigin="anonymous" to library tags loaded from a public CDN (the CDN page or srihash.org gives the hash).', 'Or host the library file yourself.'], 'Add SRI integrity attributes to CDN library scripts/styles.');
rule('Form Submits to an Insecure (HTTP) Address', 'quick', ['Change the form action to an https:// address (or a relative path).', 'Make sure the receiving server supports HTTPS.'], 'A form posts to http://. Change it to https.');
rule('Password Field on a Non-HTTPS Page', 'involved', ['Serve the whole site over HTTPS (SSL certificate + redirect from HTTP).', 'Never show login forms on HTTP pages.'], 'A password field is served over HTTP. Enable HTTPS site-wide and redirect HTTP to HTTPS.');
rule('TLS 1.3 Not Supported', 'quick', ['Enable TLS 1.3 in the web server or CDN (nginx: ssl_protocols TLSv1.2 TLSv1.3;).'], 'Enable TLS 1.3 alongside TLS 1.2.');
rule('Outdated TLS Versions Accepted', 'quick', ['Disable TLS 1.0 and 1.1 (nginx: ssl_protocols TLSv1.2 TLSv1.3;). Keep only TLS 1.2 and 1.3.', 'Check with an SSL test afterwards.'], 'Server accepts TLS 1.0/1.1; restrict to TLS 1.2+.');

// ------------------------------------------------------------------ generic fallbacks
const GENERIC = {
  Technical: { effort: 'moderate', fix: ['Review the affected URL and the evidence shown.', 'Fix the underlying configuration or content problem.', 'Re-scan to confirm.'], dev: 'Please investigate this technical issue using the evidence provided.' },
  SEO: { effort: 'quick', fix: ['Review the affected page and evidence.', 'Update the page content or metadata accordingly.', 'Re-scan to confirm.'], dev: 'Please fix this SEO issue on the affected page(s).' },
  Security: { effort: 'moderate', fix: ['Review the evidence.', 'Apply the relevant server/application hardening.', 'Re-scan to confirm.'], dev: 'Please address this security finding.' },
  Mobile: { effort: 'moderate', fix: ['Open the page in the browser\'s mobile view.', 'Adjust layout, sizing or viewport settings.', 'Re-scan to confirm.'], dev: 'Please fix this mobile usability issue.' },
  Accessibility: { effort: 'quick', fix: ['Update the markup as described in the evidence.', 'Test with a screen reader or accessibility tool.'], dev: 'Please fix this accessibility issue.' },
  Performance: { effort: 'moderate', fix: ['Review the performance metric in the evidence.', 'Optimise the heaviest resources first.', 'Re-test with PageSpeed Insights.'], dev: 'Please improve this performance metric.' },
  Resources: { effort: 'moderate', fix: ['Review the resources in the evidence.', 'Optimise, defer or remove them.', 'Re-scan to confirm.'], dev: 'Please optimise the listed resources.' },
  Business: { effort: 'quick', fix: ['Add the missing business element described in the evidence.', 'Re-scan to confirm.'], dev: 'Please add the missing business information.' },
};


// ------------------------------------------------------------------ "How to check it yourself"
const V = []; // [matcher, steps]
const vrule = (matcher, steps) => V.push([matcher, steps]);
const INSPECT = 'Open {url} in Chrome. Right-click the page → Inspect → Elements tab (this shows the page AFTER JavaScript ran).';
const SOURCE = 'To see what a crawler WITHOUT JavaScript gets: View Source (Cmd+Option+U on Mac, Ctrl+U on Windows) and search the text there.';
vrule(/Missing H1|Multiple H1/, [INSPECT, 'In the Elements panel press Cmd/Ctrl+F and search "<h1" — count how many matches there are (should be exactly 1).', SOURCE]);
vrule(/Title/, [INSPECT, 'Expand <head> and search "<title". Compare with the text on the browser tab.', SOURCE]);
vrule(/Meta Description/, [INSPECT, 'Expand <head> and search name="description".', SOURCE]);
vrule(/Canonical/, [INSPECT, 'In <head> search rel="canonical" — check there is one and that its URL is the page itself.', SOURCE]);
vrule(/Open Graph|Twitter Card|Social Preview/, ['Open View Source for {url} and search "og:title" and "twitter:card".', 'Paste the URL into the Facebook Sharing Debugger or LinkedIn Post Inspector to see exactly what a link preview shows.']);
vrule(/Structured Data|JSON-LD|Schema /, ['Open Google\'s Rich Results Test (search.google.com/test/rich-results) and paste {url}.', 'Or View Source and search application/ld+json to read the JSON.']);
vrule(/Alt Text/, [INSPECT, 'Open the Console tab and run: [...document.images].filter(i => !i.alt).map(i => i.src)', 'Each URL listed is an image without alt text.']);
vrule(/Broken Image/, [INSPECT, 'Open DevTools → Network tab → reload → filter "Img". A red row or a 404 status is a broken image.', 'Or in the Console run: [...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => i.src)']);
vrule(/Without Width\/Height/, ['In the Console run: [...document.images].filter(i => !i.getAttribute("width") || !i.getAttribute("height")).length', 'A number above 0 confirms images without dimensions.']);
vrule(/Large Image|Very Large Image/, ['Open DevTools → Network → Img filter → reload and sort by Size.', 'Or in a terminal: curl -sI "{broken}" | grep -i content-length (value is in bytes).']);
vrule(/WebP|Lazy/, ['DevTools → Network → Img: check the "Type" column (jpeg/png instead of webp/avif).', 'In Elements, check whether <img> tags have loading="lazy".']);
vrule(/^Broken (External )?Link$/, ['Open this URL in a browser: {broken}', 'Or in a terminal: curl -sI "{broken}" | head -1 (404 or 5xx means broken).', 'Then open the source page {url} and find the link.']);
vrule(/Viewport/, [INSPECT, 'In <head> search name="viewport". Then press Cmd/Ctrl+Shift+M (device toolbar) and view the page at 375 px.']);
vrule(/Sitemap/, ['Open {origin}/sitemap.xml in the browser. It should show an XML list of URLs (not an empty page, an error, or your website\'s home page).', 'Check the same file in Google Search Console → Sitemaps.']);
vrule(/robots/i, ['Open {origin}/robots.txt in the browser and read the rules.', 'Use Google Search Console → URL Inspection to test a specific page.']);
vrule(/Noindex|Nofollow|Blocked by robots/, [INSPECT, 'Search the <head> for name="robots". Also check headers: curl -sI "{url}" | grep -i x-robots-tag']);
vrule(/Soft 404|Missing Pages/, ['In a terminal: curl -sI {origin}/this-page-does-not-exist-123 | head -1', 'A correct site answers "404". "200" means a soft 404; a redirect means missing pages are being redirected.']);
vrule(/HTTP.*HTTPS|HTTPS Redirect|Not Served Over HTTPS/, ['In a terminal: curl -sI http://{domain}/ | head -5', 'You should see 301 and a Location: https://… line.']);
vrule(/www and non-www|www\./, ['curl -sI https://www.{domain}/ | head -3 and curl -sI https://{domain}/ | head -3', 'One of them should redirect (301) to the other.']);
vrule(/HSTS|Content-Security-Policy|X-Content-Type|Referrer-Policy|Permissions-Policy|Technology Disclosed|Version Disclosed/, ['In a terminal: curl -sI {url}', 'Look for the header named in the issue. Or paste the URL into securityheaders.com.']);
vrule(/SSL|Certificate|TLS/, ['In the browser click the padlock → Connection is secure → Certificate to see the dates and the domain.', 'Or: echo | openssl s_client -connect {domain}:443 -servername {domain} 2>/dev/null | openssl x509 -noout -dates -issuer']);
vrule(/Compress/, ['curl -sI -H "Accept-Encoding: gzip, br" {url} | grep -i content-encoding', 'No content-encoding line means no compression.']);
vrule(/Cache/, ['curl -sI "{url}" | grep -i -E "cache-control|expires|etag" — try it on a CSS/JS file URL from the Network tab.']);
vrule(/Nameserver|SPF|DMARC|Resolve|MX/, ['Terminal: dig NS {domain} +short  ·  dig TXT {domain} +short  ·  dig TXT _dmarc.{domain} +short  ·  dig MX {domain} +short', 'Or use an online DNS lookup tool (e.g. MXToolbox).']);
vrule(/Domain (Registration|Expires|Expiring)/, ['Look up the domain with your registrar dashboard, or run: whois {domain} | grep -i expir']);
vrule(/JavaScript (Console )?Errors|Failed Network|Mixed Content Blocked/, ['Open {url} → DevTools (Cmd+Option+I) → Console tab, then reload the page.', 'Red messages are errors. In the Network tab, red rows are failed requests.']);
vrule(/Horizontal Scrolling|Tap Targets|Tiny Text|Fixed-Width|Small Text/, ['Open {url} → DevTools → toggle the device toolbar (Cmd/Ctrl+Shift+M) → choose iPhone SE (375 px).', 'Scroll sideways to see overflow; try tapping small buttons.']);
vrule(/Contrast/, ['Inspect the text element, click its colour swatch in the Styles panel: Chrome shows the contrast ratio (needs 4.5:1 for normal text).']);
vrule(/Form Fields Missing Labels|Accessible Text|Heading Levels|Language Attribute|Duplicate Element IDs/, ['Open DevTools → Lighthouse → Accessibility audit on {url}, or the axe DevTools extension.', 'Compare its findings with the evidence of this issue.']);
vrule(/Duplicate|Multiple Title|Loaded More Than Once/, ['View Source of {url} and search for the tag or file named in the evidence — count how many times it appears.']);
vrule(/Render-Blocking|Third-Party|Many Separate|Too Many Script|Font/, ['DevTools → Network tab → reload; count the script/CSS/font requests and note their hosts.', 'Or run the page through PageSpeed Insights (pagespeed.web.dev).']);
vrule(/\.env|Git Repository|Backup|phpinfo|DS_Store|Server Status|Directory Listing|Exposed Secret/, ['ONLY on a site you own: open the file URL named in the issue in a browser. It should show 404 or "Forbidden", not content.', 'Never download or share the file contents.']);
vrule(/Contact|Phone|Email Address|Address|Pricing|Service|About|Trust|Call-to-Action|Inquiry|Privacy|Terms|Cookie|Tracking/, ['Open {url} and look yourself: header, footer, menu and page body.', 'If you can see it but the tool did not, the content is probably loaded by JavaScript (see the "Content Only Appears After JavaScript Runs" issue).']);
vrule(/Outdated|End-of-Life|Generator/, ['View Source of {url} and search "generator" or the library file name; or use the Wappalyzer browser extension to see detected versions.']);
vrule(/hreflang|Language|UTF-8|Bangla/, ['View Source of {url} and search "<html" for lang, "hreflang" for alternates and "charset" for the encoding.']);
vrule(/Robots|Orphan|Pages Missing|Unexpected URLs/, ['Open {origin}/sitemap.xml and compare its URLs with the pages linked from your menu.']);
const vfirst = (matcher, steps) => V.unshift([matcher, steps]); // newer, more specific rules win
vfirst(/Cookie|Tracking Cookies/, ['Open {url} → DevTools → Application tab → Cookies → select the site.', 'The table shows each cookie with its Secure, HttpOnly and SameSite columns. Reload with a fresh private window to see which are set before you click anything.']);
vfirst(/Open Graph Image/, ['View Source of {url}, find og:image and open that address in a new tab.', 'Paste the page URL into the Facebook Sharing Debugger to see the real preview image.']);
vfirst(/Favicon|Apple Touch|Manifest/, ['View Source of {url} and search for rel="icon", "apple-touch-icon" and "manifest"; open each address in a new tab.', 'Browser tab: does the small icon show?']);
vfirst(/security\.txt/, ['Open {origin}/.well-known/security.txt in a browser. A text file with a "Contact:" line should appear.']);
vfirst(/CAA/, ['Terminal: dig CAA {domain} +short (an empty result means no CAA record).']);
vfirst(/Thin Content|Subheadings|Near-Duplicate/, ['Open {url} and read it: is the text useful and complete?', 'To compare pages, open both side by side and check how much text is the same.']);
vfirst(/Clicks From Home|Only One Internal Link|Generic Link|Too Many Links|Nofollow/, ['Open {url} → View Source and search for the link text or rel="nofollow".', 'Starting from the homepage, count how many clicks it takes to reach this page.']);
vfirst(/^Accessibility: /, ['Open the axe link in the explanation, then inspect the example element named in the evidence.', 'Install the free axe DevTools browser extension and run it on {url} to see the same finding.']);
vfirst(/Clickjacking|Weak HSTS|Integrity \(SRI\)|Insecure \(HTTP\) Address|Password Field on a Non-HTTPS|TLS/, ['In a terminal: curl -sI {url}  — look for x-frame-options, content-security-policy (frame-ancestors) and strict-transport-security.', 'For TLS versions: use the free SSL Labs test (ssllabs.com/ssltest) and read "Protocols".', 'For forms and scripts: View Source of {url} and search "<form", "type=\\"password\\"" and "integrity".']);
const VERIFY_FALLBACK = ['Open {url} and look at the place named in "Where".', 'Compare what you see with the evidence text of this issue.', 'If you cannot reproduce it, tell the developer the exact URL and the evidence.'];

function fillVerify(steps, issue) {
  let origin = ''; let domain = '';
  try { const u = new URL(issue.affectedUrl || issue.sourcePage); origin = u.origin; domain = u.hostname; } catch (e) { /* ignore */ }
  const fill = (t) => t.replace(/\{url\}/g, issue.affectedUrl || issue.sourcePage || origin).replace(/\{origin\}/g, origin).replace(/\{domain\}/g, domain).replace(/\{broken\}/g, issue.brokenUrl || issue.location || '');
  return steps.map(fill);
}
function lookupVerify(issue) {
  for (const [m, steps] of V) if (m.test(issue.title)) return steps;
  return VERIFY_FALLBACK;
}

function lookup(issue) {
  for (const [m, rec] of R) {
    if (typeof m === 'string' ? m === issue.title : m.test(issue.title)) return rec;
  }
  return GENERIC[issue.category] || GENERIC.Technical;
}

function attachRecommendation(issue) {
  const rec = lookup(issue);
  issue.recommendation = {
    whatHappened: issue.evidence || null,
    whyItMatters: issue.explanation || null,
    howToFix: rec.fix,
    developerNote: rec.dev,
    effort: rec.effort,
    howToVerify: fillVerify(lookupVerify(issue), issue),
  };
  return issue;
}

function attachRecommendations(issues, { rendered = false } = {}) {
  issues.forEach((i) => {
    attachRecommendation(i);
    if (rendered) i.recommendation.verifyNote = 'This site builds its pages with JavaScript, and the scan used a real browser. Check with Inspect (Elements), not View Source, unless a step says otherwise.';
  });
  return issues;
}

module.exports = { attachRecommendations, attachRecommendation, lookup, RULE_COUNT: R.length };
