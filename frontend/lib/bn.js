// বাংলা অনুবাদ। যা এখানে নেই তা ইংরেজিতেই দেখায় (কিছু ভাঙে না)।
// অনুবাদ করা: ইন্টারফেসের লেখা, ক্যাটাগরি, গুরুত্ব, সব সমস্যার নাম, আর সবচেয়ে বেশি আসা সমস্যার সমাধানের ধাপ।
// ইংরেজিতেই থাকে: প্রমাণ (evidence) ও কারণের ব্যাখ্যা, কারণ ওগুলো প্রতিটা সাইটের জন্য আলাদাভাবে তৈরি হয়।

export const CATEGORY = { Performance: 'গতি', SEO: 'SEO', Mobile: 'মোবাইল', Security: 'নিরাপত্তা', Accessibility: 'অ্যাক্সেসিবিলিটি', Technical: 'টেকনিক্যাল', Resources: 'রিসোর্স', Business: 'ব্যবসা', Content: 'কনটেন্ট', Social: 'সোশ্যাল ও শেয়ার' };
export const SEVERITY = { critical: 'জরুরি', high: 'উচ্চ', medium: 'মাঝারি', low: 'কম' };
export const EFFORT = { quick: 'দ্রুত', moderate: 'মাঝারি', involved: 'বড়' };

export const UI = {
  'Website Health Checker': 'ওয়েবসাইট হেলথ চেকার',
  "Find what's wrong, where it is, and how serious it is — across performance, SEO, mobile, security, accessibility and technical health.": 'আপনার সাইটে কী সমস্যা আছে, কোথায় আছে আর কতটা গুরুতর — গতি, SEO, মোবাইল, নিরাপত্তা, অ্যাক্সেসিবিলিটি ও টেকনিক্যাল দিক থেকে খুঁজে বের করুন।',
  'Free tool': 'বিনামূল্যের টুল',
  'Run health check': 'পরীক্ষা শুরু করুন', 'Scanning…': 'পরীক্ষা চলছে…',
  'Deep browser check (slower)': 'গভীর ব্রাউজার পরীক্ষা (ধীর)',
  'Follow links': 'লিংক ধরে ধরে', 'Use my sitemap': 'আমার sitemap থেকে', 'My own list of pages': 'আমার নিজের পেজের তালিকা',
  'One page address per line (same website only)': 'প্রতি লাইনে একটা পেজের ঠিকানা (শুধু একই সাইটের)',
  'Crawling pages and running checks. This can take up to a minute — performance testing is the slowest part.': 'পেজ ঘুরে পরীক্ষা চলছে। এক মিনিট পর্যন্ত লাগতে পারে।',
  'Overall health score': 'সামগ্রিক স্কোর', 'Critical': 'জরুরি', 'High priority': 'উচ্চ অগ্রাধিকার', 'Medium': 'মাঝারি', 'Low': 'কম', 'Pages scanned': 'পেজ পরীক্ষা হয়েছে',
  'Summary': 'সারাংশ', 'All': 'সব', 'Status': 'অবস্থা', 'Detected': 'পাওয়া গেছে', 'Location': 'কোথায়', 'Affected page': 'প্রভাবিত পেজ', 'Found on': 'যে পেজে পাওয়া গেছে', 'Broken URL': 'ভাঙা ঠিকানা', 'HTTP status': 'HTTP স্ট্যাটাস',
  'Evidence: ': 'প্রমাণ: ', 'Check it yourself': 'নিজে যাচাই করুন', 'Tell your developer:': 'আপনার ডেভেলপারকে বলুন:', 'How to fix': 'কীভাবে ঠিক করবেন', 'Where to fix': 'কোথায় ঠিক করবেন', 'Open page': 'পেজ খুলুন', 'View source': 'সোর্স দেখুন', 'Copy location': 'লোকেশন কপি করুন', 'Copied': 'কপি হয়েছে',
  'Need help improving your website?': 'আপনার ওয়েবসাইট আরও ভালো করতে সাহায্য লাগবে?', 'Talk to Softinza': 'Softinza-র সাথে কথা বলুন',
  'Overview': 'সংক্ষেপ', 'Issues': 'সমস্যা', 'Fix plan': 'সমাধানের তালিকা', 'Fix files': 'তৈরি ফাইল', 'Google preview': 'Google-এ কেমন দেখাবে', 'Business & contact': 'ব্যবসা ও যোগাযোগ',
  'Dashboard': 'ড্যাশবোর্ড', 'New website scan': 'নতুন ওয়েবসাইট স্ক্যান', 'SEO': 'SEO', 'Mobile & Responsive': 'মোবাইল ও রেসপনসিভ', 'Security': 'নিরাপত্তা', 'Accessibility': 'অ্যাক্সেসিবিলিটি', 'Technical': 'টেকনিক্যাল', 'Report': 'রিপোর্ট', 'Search & Social preview': 'সার্চ ও সোশ্যাল প্রিভিউ', 'Business readiness': 'ব্যবসার প্রস্তুতি', 'Scan history': 'স্ক্যান ইতিহাস', 'Compare websites': 'ওয়েবসাইট তুলনা', 'Bulk scanner': 'বাল্ক স্ক্যানার', 'Monitoring & email': 'মনিটরিং ও ইমেইল', 'Issues found': 'পাওয়া সমস্যা', 'issues shown': 'টি সমস্যা দেখা যাচ্ছে', 'All categories': 'সব ক্যাটাগরি', 'Choose a category from the sidebar': 'বাম পাশের sidebar থেকে একটি ক্যাটাগরি বেছে নিন',
  'Technical details': 'টেকনিক্যাল তথ্য', 'History': 'ইতিহাস', 'Compare sites': 'সাইট তুলনা', 'Bulk scan': 'একসাথে অনেক সাইট', 'Monitor & email': 'নজরদারি ও ইমেইল',
  'Built with': 'যে প্রযুক্তিতে বানানো', 'Why each score is what it is': 'প্রতিটা স্কোর কেন এমন',
  'Business readiness checklist': 'ব্যবসার প্রস্তুতির তালিকা', 'Contact information': 'যোগাযোগের তথ্য', 'Conversion readiness': 'গ্রাহক পাওয়ার প্রস্তুতি', 'Privacy & cookies': 'গোপনীয়তা ও কুকি',
  'Emails': 'ইমেইল', 'Phones': 'ফোন', 'Address': 'ঠিকানা', 'Contact page': 'যোগাযোগ পেজ', 'Contact form': 'যোগাযোগ ফর্ম', 'Social profiles': 'সোশ্যাল প্রোফাইল',
  'Privacy policy': 'প্রাইভেসি পলিসি', 'Terms page': 'শর্তাবলী পেজ', 'Cookie notice': 'কুকি নোটিশ', 'Tracking scripts found': 'পাওয়া ট্র্যাকিং স্ক্রিপ্ট',
  'SSL certificate': 'SSL সার্টিফিকেট', 'Domain & DNS': 'ডোমেইন ও DNS', 'Server & availability': 'সার্ভার ও চালু থাকা', 'Indexability & sitemap': 'ইনডেক্স ও sitemap', 'Structured data': 'স্ট্রাকচার্ড ডেটা',
  'Images': 'ছবি', 'Fonts & resources (homepage)': 'ফন্ট ও রিসোর্স (হোমপেজ)', 'Languages': 'ভাষা', 'Deep browser check': 'গভীর ব্রাউজার পরীক্ষা', 'Pages scanned (table)': 'পরীক্ষা করা পেজ',
  'Speed (local lab test: Chromium, mobile, throttled)': 'গতি (লোকাল পরীক্ষা: Chromium, মোবাইল, ধীর নেটওয়ার্ক)', 'Speed (Google PageSpeed Insights, mobile, homepage)': 'গতি (Google PageSpeed, মোবাইল, হোমপেজ)',
  'Social previews': 'শেয়ার করলে কেমন দেখাবে', 'Facebook / LinkedIn': 'Facebook / LinkedIn', 'X (Twitter)': 'X (Twitter)',
  'Screenshots': 'স্ক্রিনশট', 'Cookies': 'কুকি', 'Open Graph image, favicon & more': 'শেয়ার ছবি, favicon ইত্যাদি', 'Content': 'লেখার পরিমাণ', 'Internal links': 'ভেতরের লিংক কাঠামো',
  'Issue': 'সমস্যা', 'Download': 'ডাউনলোড', 'Copy': 'কপি', 'Copied': 'কপি হয়েছে', 'PDF report': 'PDF রিপোর্ট', 'Developer report (HTML)': 'ডেভেলপার রিপোর্ট (HTML)', 'Markdown (for tickets)': 'Markdown (টিকিটের জন্য)',
  'Share link (expires)': 'শেয়ার লিংক (মেয়াদ থাকে)', 'Create share link': 'শেয়ার লিংক বানান', 'days': 'দিন',
  'Email me this report': 'রিপোর্টটা আমাকে ইমেইল করুন', 'Send': 'পাঠান', 'Start': 'শুরু', 'Compare': 'তুলনা করুন', 'Compare selected': 'বাছাই করাগুলো তুলনা করুন',
  'Your email': 'আপনার ইমেইল', 'Your name (optional)': 'আপনার নাম (ঐচ্ছিক)', 'Phone (optional)': 'ফোন (ঐচ্ছিক)', 'I agree to be contacted about my report and website.': 'আমার রিপোর্ট ও ওয়েবসাইট নিয়ে যোগাযোগ করতে আমি সম্মত।',
  'Enter your email to download the report': 'রিপোর্ট নামাতে ইমেইল দিন', 'Unlock downloads': 'ডাউনলোড চালু করুন',
  'Websites (one per line)': 'ওয়েবসাইট (প্রতি লাইনে একটা)', 'Start bulk scan': 'একসাথে পরীক্ষা শুরু করুন', 'Download CSV': 'CSV ডাউনলোড',
  'Telegram chat id (optional)': 'Telegram chat id (ঐচ্ছিক)', 'Slack webhook (optional)': 'Slack webhook (ঐচ্ছিক)',
  'Down + SSL expiry alerts': 'বন্ধ হলে + SSL মেয়াদের সতর্কতা', 'Re-scan reminder': 'আবার পরীক্ষার অনুস্মারক',
  'Score over time': 'সময়ের সাথে স্কোর', 'Fixed': 'ঠিক হয়েছে', 'New': 'নতুন', 'Still open': 'এখনো বাকি',
  'Your site': 'আপনার সাইট', 'Competitor': 'প্রতিযোগী', 'Total issues': 'মোট সমস্যা',
  'Admin dashboard': 'অ্যাডমিন ড্যাশবোর্ড', 'Open': 'খুলুন', 'Language': 'ভাষা',
  '⚠ These results may not be reliable': '⚠ এই ফলাফল নির্ভরযোগ্য নাও হতে পারে',
  'Technology detection is a best guess from public signals.': 'প্রযুক্তি শনাক্তকরণ প্রকাশ্য সংকেত থেকে আন্দাজ মাত্র।',
  'Scores are calculated by SoftInza\'s fixed rules — they are not Google\'s official scores.': 'স্কোর SoftInza-র নিজস্ব নিয়মে তৈরি, এটা Google-এর অফিসিয়াল স্কোর নয়।',
};

const T = {
  'Missing Clickjacking Protection': 'Clickjacking থেকে সুরক্ষা নেই', 'Weak HSTS Policy': 'HSTS নীতি দুর্বল', 'Third-Party Scripts Without Integrity (SRI)': 'বাইরের স্ক্রিপ্টে integrity (SRI) নেই', 'Form Submits to an Insecure (HTTP) Address': 'ফর্ম অনিরাপদ (HTTP) ঠিকানায় তথ্য পাঠায়', 'Password Field on a Non-HTTPS Page': 'HTTPS ছাড়া পেজে password-এর ঘর', 'TLS 1.3 Not Supported': 'TLS 1.3 চলে না', 'Outdated TLS Versions Accepted': 'পুরনো TLS সংস্করণও চলে',
  'Page Unreachable': 'পেজে ঢোকা যাচ্ছে না', 'Broken Link': 'ভাঙা লিংক', 'Broken External Link': 'বাইরের ভাঙা লিংক', 'Redirect Chain': 'একাধিক ধাপের redirect', 'Missing Canonical Tag': 'Canonical tag নেই',
  'Page Set to Noindex': 'পেজে noindex দেওয়া আছে', 'Missing robots.txt': 'robots.txt নেই', 'Missing XML Sitemap': 'XML sitemap নেই', 'Content May Be Rendered by JavaScript': 'content সম্ভবত JavaScript দিয়ে আঁকা হয়',
  'Slow Page Response': 'পেজ ধীরে সাড়া দিচ্ছে', 'Slow Server Response Time': 'সার্ভার ধীরে সাড়া দিচ্ছে', 'robots.txt Blocks the Entire Site': 'robots.txt পুরো সাইট আটকে দিয়েছে', 'robots.txt Blocks CSS or JavaScript': 'robots.txt CSS বা JavaScript আটকাচ্ছে',
  'robots.txt Does Not Declare a Sitemap': 'robots.txt-এ sitemap-এর কথা লেখা নেই', 'Page Blocked by robots.txt': 'পেজটি robots.txt দিয়ে আটকানো', 'Noindex via X-Robots-Tag Header': 'X-Robots-Tag header দিয়ে noindex দেওয়া', 'Page Set to Nofollow': 'পেজে nofollow দেওয়া আছে',
  'Multiple Canonical Tags': 'একাধিক canonical tag', 'Canonical Points to a Different Domain': 'Canonical অন্য ডোমেইনের দিকে', 'Canonical Uses HTTP on an HTTPS Page': 'HTTPS পেজে canonical HTTP-তে', 'Canonical Points to a Different URL': 'Canonical অন্য ঠিকানার দিকে', 'Canonical Points to a Broken URL': 'Canonical একটা ভাঙা ঠিকানার দিকে',
  'Sitemap Problem': 'Sitemap-এ সমস্যা', 'Sitemap Is Empty': 'Sitemap খালি', 'Sitemap Contains Invalid URLs': 'Sitemap-এ ভুল ঠিকানা আছে', 'Sitemap Contains URLs From Another Domain': 'Sitemap-এ অন্য ডোমেইনের ঠিকানা আছে', 'Sitemap URLs Use a Different Protocol or Hostname': 'Sitemap-এর ঠিকানার protocol বা হোস্ট আলাদা',
  'Unexpected URLs in Sitemap': 'Sitemap-এ অপ্রত্যাশিত ঠিকানা', 'Sitemap URL Returns an Error': 'Sitemap-এর ঠিকানা ত্রুটি দিচ্ছে', 'Sitemap URL Redirects': 'Sitemap-এর ঠিকানা অন্যত্র redirect করে', 'Sitemap URL Is Marked Noindex': 'Sitemap-এর ঠিকানায় noindex', 'Sitemap URL Canonicalized Elsewhere': 'Sitemap-এর ঠিকানার canonical অন্যত্র', 'Sitemap URL Blocked by robots.txt': 'Sitemap-এর ঠিকানা robots.txt-এ আটকানো',
  'Pages Missing From Sitemap': 'কিছু পেজ sitemap-এ নেই', 'Orphan Page (In Sitemap, Not Linked Internally)': 'কোথাও লিংক নেই এমন পেজ (শুধু sitemap-এ আছে)', 'Only One Nameserver': 'মাত্র একটা nameserver', 'Nameservers Not Found for Domain': 'ডোমেইনের nameserver পাওয়া যায়নি',
  'Missing SPF Record': 'SPF record নেই', 'Missing DMARC Record': 'DMARC record নেই', 'No Email (MX) Records': 'ইমেইলের (MX) record নেই', 'HTTP Does Not Redirect to HTTPS': 'HTTP থেকে HTTPS-এ যায় না', 'HTTP Version Is Not Redirected to HTTPS': 'HTTP সংস্করণ HTTPS-এ redirect হয় না',
  'HTTP to HTTPS Redirect Is Temporary': 'HTTP থেকে HTTPS redirect অস্থায়ী', 'HTTP Version of the Site Is Not Reachable': 'সাইটের HTTP সংস্করণে ঢোকা যায় না', 'Both www and non-www Versions Serve the Site': 'www আর non-www দুটোতেই সাইট চলে', 'HTML Not Compressed': 'HTML compress করা নেই', 'CSS/JavaScript Not Compressed': 'CSS/JavaScript compress করা নেই',
  'Static Assets Have No Cache Headers': 'স্ট্যাটিক ফাইলে cache header নেই', 'Static Assets Marked No-Cache': 'স্ট্যাটিক ফাইলে no-cache দেওয়া', 'Short Cache Lifetime on Static Assets': 'স্ট্যাটিক ফাইলের cache মেয়াদ খুব কম', 'Default Server 404 Page': 'সার্ভারের ডিফল্ট 404 পেজ', 'Error Page Has No Navigation Links': 'ত্রুটির পেজে কোনো লিংক নেই',
  'Missing Pages Return HTTP 200 (Soft 404)': 'না থাকা পেজেও HTTP 200 আসে (Soft 404)', 'Missing Pages Redirect Instead of Returning 404': 'না থাকা পেজ 404 না দিয়ে redirect করে', 'Missing Pages Return 403 Forbidden': 'না থাকা পেজে 403 আসে', 'Server Error on Missing Pages': 'না থাকা পেজে সার্ভার ত্রুটি',
  'JavaScript Errors on Page Load': 'পেজ লোডে JavaScript ত্রুটি', 'JavaScript Console Errors': 'JavaScript console-এ ত্রুটি', 'Mixed Content Blocked by Browser': 'ব্রাউজার mixed content আটকেছে', 'Failed Network Requests': 'ব্যর্থ নেটওয়ার্ক অনুরোধ',
  'Missing Title Tag': 'Title tag নেই', 'Duplicate Title Tag': 'একই Title tag একাধিক পেজে', 'Title Length Out of Range': 'Title-এর দৈর্ঘ্য ঠিক নয়', 'Missing Meta Description': 'Meta description নেই', 'Duplicate Meta Description': 'একই Meta description একাধিক পেজে', 'Meta Description Length Out of Range': 'Meta description-এর দৈর্ঘ্য ঠিক নয়',
  'Missing H1': 'H1 নেই', 'Multiple H1 Tags': 'একাধিক H1', 'Incomplete Open Graph Metadata': 'Open Graph তথ্য অসম্পূর্ণ', 'Missing Twitter Card Metadata': 'Twitter Card তথ্য নেই', 'Images Missing Alt Text': 'ছবিতে alt text নেই', 'No Structured Data Detected': 'কোনো structured data নেই', 'No Internal Links Found': 'ভেতরের কোনো লিংক নেই',
  'Invalid JSON-LD (Parse Error)': 'JSON-LD ভুল (পড়া যাচ্ছে না)', 'JSON-LD Missing @context': 'JSON-LD-তে @context নেই', 'JSON-LD Unexpected @context': 'JSON-LD-র @context অপ্রত্যাশিত', 'JSON-LD Missing @type': 'JSON-LD-তে @type নেই', 'Schema BreadcrumbList Invalid Items': 'BreadcrumbList-এর অংশ ভুল', 'Schema FAQPage Invalid Questions': 'FAQPage-এর প্রশ্ন ভুল', 'Schema Product Offer Incomplete': 'Product offer অসম্পূর্ণ',
  'Homepage Has No Organization or WebSite Schema': 'হোমপেজে Organization/WebSite schema নেই', 'Language Attribute Does Not Match Content': 'lang attribute আর লেখার ভাষা মিলছে না', 'Mixed Bangla and English Content on One Page': 'এক পেজে বাংলা-ইংরেজি মেশানো', 'Page Does Not Declare UTF-8 Encoding': 'পেজে UTF-8 ঘোষণা নেই', 'Invalid hreflang Value': 'hreflang-এর মান ভুল',
  'Duplicate hreflang Entries': 'hreflang দুবার দেওয়া', 'Relative URL in hreflang': 'hreflang-এ পূর্ণ ঠিকানা নেই', 'hreflang Missing Self-Reference': 'hreflang-এ নিজের পেজ নেই', 'hreflang Missing x-default': 'hreflang-এ x-default নেই', 'hreflang Missing Return Link': 'hreflang পরস্পরকে লিংক করে না', 'Multiple Languages Without hreflang': 'একাধিক ভাষা আছে কিন্তু hreflang নেই',
  'Not Served Over HTTPS': 'সাইট HTTPS-এ চলছে না', 'SSL Certificate Does Not Match the Domain': 'SSL certificate ডোমেইনের সাথে মেলে না', 'Self-Signed SSL Certificate': 'নিজে-সই করা SSL certificate', 'SSL Certificate Not Trusted': 'SSL certificate বিশ্বস্ত নয়', 'Outdated TLS Version': 'পুরনো TLS সংস্করণ',
  'Missing HSTS Header': 'HSTS header নেই', 'Missing Content-Security-Policy': 'Content-Security-Policy নেই', 'Missing X-Content-Type-Options': 'X-Content-Type-Options নেই', 'Missing Referrer-Policy': 'Referrer-Policy নেই', 'Missing Permissions-Policy': 'Permissions-Policy নেই', 'Possible Mixed Content': 'Mixed content-এর সম্ভাবনা', 'Insecure (HTTP) Scripts or Styles on HTTPS Page': 'HTTPS পেজে HTTP স্ক্রিপ্ট বা স্টাইল',
  'Server Technology Disclosed (X-Powered-By)': 'সার্ভারের প্রযুক্তি প্রকাশ হচ্ছে (X-Powered-By)', 'Server Version Disclosed': 'সার্ভারের সংস্করণ প্রকাশ হচ্ছে', 'Environment File (.env) Publicly Accessible': '.env ফাইল সবার জন্য খোলা', 'Git Repository Publicly Accessible': 'Git repository সবার জন্য খোলা', 'Configuration Backup File Publicly Accessible': 'কনফিগারেশনের backup ফাইল খোলা',
  'phpinfo() Page Publicly Accessible': 'phpinfo() পেজ খোলা', '.DS_Store File Publicly Accessible': '.DS_Store ফাইল খোলা', 'Apache Server Status Page Publicly Accessible': 'Apache server-status পেজ খোলা', 'Directory Listing Enabled': 'ফোল্ডারের ফাইল-তালিকা দেখা যায়', 'Backup Archive Publicly Accessible': 'Backup archive খোলা',
  'Missing Viewport Meta Tag': 'Viewport meta tag নেই', 'Non-Responsive Viewport Configuration': 'Viewport সেটিং মোবাইলের উপযোগী নয়', 'Possible Fixed-Width Elements': 'স্থির-চওড়ার উপাদান থাকতে পারে', 'Very Small Text on Links': 'লিংকের লেখা খুব ছোট', 'Horizontal Scrolling on Mobile': 'মোবাইলে পাশে স্ক্রল করতে হয়', 'Small Tap Targets': 'ট্যাপ করার জায়গা ছোট', 'Tiny Text on Mobile': 'মোবাইলে লেখা খুব ছোট',
  'Form Fields Missing Labels': 'ফর্মের ঘরে label নেই', 'Heading Levels Skipped': 'Heading-এর ধাপ বাদ পড়েছে', 'Links or Buttons With No Accessible Text': 'লিংক বা বোতামে পড়ার মতো লেখা নেই', 'Missing Language Attribute': 'lang attribute নেই', 'Low Color Contrast': 'রঙের contrast কম',
  'Poor Largest Contentful Paint (LCP)': 'LCP খারাপ', 'LCP Needs Improvement': 'LCP উন্নতি দরকার', 'Poor Cumulative Layout Shift (CLS)': 'CLS খারাপ (লেআউট নড়াচড়া)', 'High Total Blocking Time (TBT)': 'TBT বেশি', 'Render-Blocking Resources': 'রেন্ডার আটকানো রিসোর্স', 'Text Compression Not Enabled': 'লেখার compression চালু নেই', 'Large Page Size': 'পেজের আকার বড়',
  'Images Without Width/Height': 'ছবিতে width/height নেই', 'Images Could Use WebP or AVIF': 'ছবি WebP বা AVIF করা যায়', 'Images Not Lazy-Loaded': 'ছবি lazy-load নয়', 'Large Image': 'বড় ছবি', 'Very Large Image': 'অনেক বড় ছবি', 'Broken Image': 'ভাঙা ছবি', 'Render-Blocking Scripts in <head>': '<head>-এ রেন্ডার আটকানো স্ক্রিপ্ট',
  'Many Separate Stylesheets': 'অনেকগুলো আলাদা stylesheet', 'Too Many Script Files': 'অনেক বেশি স্ক্রিপ্ট ফাইল', 'CSS @import Used': 'CSS @import ব্যবহার হয়েছে', 'Large Inline Scripts': 'বড় inline স্ক্রিপ্ট', 'jQuery Loaded More Than Once': 'jQuery একাধিকবার লোড হচ্ছে', 'Too Many Font Families': 'অনেক বেশি ফন্ট', 'Google Fonts Without Preconnect': 'Google Fonts-এ preconnect নেই',
  'Fonts Without font-display: swap': 'ফন্টে font-display: swap নেই', 'Many Font Files Loaded': 'অনেক ফন্ট ফাইল লোড হয়', 'Many Third-Party Hosts': 'বাইরের অনেক সার্ভার থেকে লোড',
  'No Contact Information Found': 'যোগাযোগের কোনো তথ্য নেই', 'No Contact Page Found': 'যোগাযোগ পেজ নেই', 'No Email Address Found': 'ইমেইল ঠিকানা নেই', 'No Phone Number Found': 'ফোন নম্বর নেই', 'No Contact Form Found': 'যোগাযোগ ফর্ম নেই', 'No Physical Address Found': 'ঠিকানা নেই', 'Phone Number Is Not Click-to-Call': 'ফোন নম্বরে ক্লিক করে কল করা যায় না',
  'No Service or Product Page Found': 'সেবা বা পণ্যের পেজ নেই', 'No Pricing Information Found': 'মূল্যের তথ্য নেই', 'No About Page Found': 'আমাদের সম্পর্কে পেজ নেই', 'No Trust Signals Found': 'আস্থার কোনো চিহ্ন নেই (রিভিউ, ক্লায়েন্ট ইত্যাদি)', 'No Call-to-Action Buttons Found': 'কোনো Call-to-Action বোতাম নেই', 'Homepage Has No Call-to-Action': 'হোমপেজে Call-to-Action নেই',
  'No Inquiry Form or Direct Enquiry Path': 'জিজ্ঞাসার ফর্ম বা সরাসরি যোগাযোগের পথ নেই', 'Only One Way to Contact You': 'যোগাযোগের মাত্র একটা উপায়', 'Long Inquiry Form': 'জিজ্ঞাসার ফর্ম অনেক বড়', 'Form Without a Submit Button': 'ফর্মে submit বোতাম নেই', 'Privacy Policy Not Found': 'প্রাইভেসি পলিসি নেই', 'Terms Page Not Found': 'শর্তাবলীর পেজ নেই', 'Tracking Scripts Without a Visible Cookie Notice': 'ট্র্যাকিং আছে কিন্তু কুকি নোটিশ নেই',
  'Content Only Appears After JavaScript Runs': 'JavaScript না চললে content-ই আসে না', 'Social Preview Tags Only Added by JavaScript': 'শেয়ার প্রিভিউ tag শুধু JavaScript যোগ করে', 'Meta Description Only Added by JavaScript': 'Meta description শুধু JavaScript যোগ করে', 'Outdated JavaScript Library (jQuery)': 'পুরনো JavaScript লাইব্রেরি (jQuery)', 'Outdated CSS Framework (Bootstrap)': 'পুরনো CSS framework (Bootstrap)', 'End-of-Life Framework (AngularJS)': 'সাপোর্ট বন্ধ framework (AngularJS)', 'Generator Tag Reveals Software Version': 'Generator tag সফটওয়্যারের সংস্করণ জানিয়ে দিচ্ছে',
  'Multiple Title Tags': 'একই পেজে একাধিক title tag', 'Duplicate Meta Description Tags': 'একই পেজে একাধিক meta description', 'Duplicate Viewport Tags': 'একাধিক viewport tag', 'Same Script Loaded More Than Once': 'একই স্ক্রিপ্ট একাধিকবার লোড', 'Same Stylesheet Loaded More Than Once': 'একই stylesheet একাধিকবার লোড', 'Duplicate Element IDs': 'একই id একাধিকবার', 'Duplicate Structured Data Block': 'একই structured data একাধিকবার',
  'Cookie Without Secure Flag': 'কুকিতে Secure flag নেই', 'Session Cookie Without HttpOnly': 'সেশন কুকিতে HttpOnly নেই', 'Cookie Without SameSite Attribute': 'কুকিতে SameSite নেই', 'SameSite=None Cookie Without Secure': 'SameSite=None কুকিতে Secure নেই', 'Tracking Cookies Set Before Any Consent': 'সম্মতির আগেই ট্র্যাকিং কুকি বসছে',
  'Open Graph Image URL Is Not Absolute': 'og:image-এর ঠিকানা পূর্ণ নয়', 'Open Graph Image Is Broken': 'og:image ভাঙা', 'Open Graph Image Is Not an Image': 'og:image আসলে ছবি নয়', 'Open Graph Image Too Small': 'og:image খুব ছোট', 'Open Graph Image Could Be Larger': 'og:image আরও বড় হওয়া ভালো', 'Open Graph Image Very Large': 'og:image অনেক বড়',
  'Favicon Is Missing or Broken': 'Favicon নেই বা ভাঙা', 'No Apple Touch Icon': 'Apple touch icon নেই', 'Web App Manifest Not Found': 'Web app manifest পাওয়া যায়নি', 'Web App Manifest Incomplete': 'Web app manifest অসম্পূর্ণ', 'Web App Manifest Is Invalid': 'Web app manifest ভুল', 'No security.txt File': 'security.txt ফাইল নেই', 'No CAA Record': 'CAA record নেই',
  'Very Thin Content': 'লেখা প্রায় নেই বললেই চলে', 'Thin Content': 'লেখা কম', 'Long Page Without Subheadings': 'লম্বা পেজে উপশিরোনাম নেই', 'Near-Duplicate Page Content': 'প্রায় একই লেখার পেজ', 'Page Is Too Many Clicks From Home': 'পেজটি হোম থেকে অনেক ক্লিক দূরে', 'Page Has Only One Internal Link Pointing to It': 'পেজটিতে মাত্র একটা লিংক এসেছে', 'Generic Link Text': 'লিংকের লেখা অস্পষ্ট ("এখানে ক্লিক করুন")', 'Too Many Links on One Page': 'এক পেজে অনেক বেশি লিংক', 'Internal Links Marked Nofollow': 'ভেতরের লিংকে nofollow দেওয়া',
};

const HTTP_ERR = /^HTTP (\d{3}) Error$/;
export function titleBn(title) {
  if (T[title]) return T[title];
  let m;
  if ((m = title.match(HTTP_ERR))) return `HTTP ${m[1]} ত্রুটি`;
  if ((m = title.match(/^(.+) Does Not Resolve$/))) return `${m[1]} DNS-এ পাওয়া যায় না`;
  if ((m = title.match(/^Schema (.+) Missing Properties$/))) return `Schema ${m[1]}-এ প্রয়োজনীয় তথ্য নেই`;
  if ((m = title.match(/^Possible Exposed Secret in Page Source \((.+)\)$/))) return `পেজের সোর্সে গোপন key প্রকাশ্য থাকতে পারে (${m[1]})`;
  const fixed = { 'Domain Registration Expired': 'ডোমেইনের মেয়াদ শেষ', 'Domain Expires Within 14 Days': 'ডোমেইনের মেয়াদ ১৪ দিনের মধ্যে শেষ', 'Domain Expiring Soon': 'ডোমেইনের মেয়াদ শিগগির শেষ হবে', 'Domain Expiring Within 60 Days': 'ডোমেইনের মেয়াদ ৬০ দিনের মধ্যে শেষ',
    'SSL Certificate Expired': 'SSL certificate-এর মেয়াদ শেষ', 'SSL Certificate Expires Within 7 Days': 'SSL certificate ৭ দিনের মধ্যে শেষ হবে', 'SSL Certificate Expiring Soon': 'SSL certificate শিগগির শেষ হবে' };
  return fixed[title] || null;
}

// সবচেয়ে বেশি আসা সমস্যার সমাধানের ধাপ (বাংলায়)
export const STEPS = {
  'Missing Title Tag': ['প্রতিটা পেজে একটা আলাদা <title> দিন (৩০–৬০ অক্ষর), পেজের বিষয় বুঝিয়ে।', 'মূল শব্দ আগে, আপনার ব্র্যান্ডের নাম শেষে রাখুন।'],
  'Duplicate Title Tag': ['প্রতিটা পেজের জন্য আলাদা title লিখুন।', 'টেমপ্লেট থেকে title তৈরি হলে তাতে পেজের নাম বা বিষয় যোগ করুন।'],
  'Title Length Out of Range': ['Title ৩০–৬০ অক্ষরের মধ্যে রাখুন, যাতে Google-এ পুরোটা দেখা যায়।'],
  'Missing Meta Description': ['প্রতিটা পেজের জন্য আলাদা meta description লিখুন (প্রায় ১২০–১৫৫ অক্ষর)।', 'পেজটা কী নিয়ে আর কেন ক্লিক করবে, সেটা লিখুন।'],
  'Duplicate Meta Description': ['প্রতিটা পেজের জন্য আলাদা meta description লিখুন।'],
  'Meta Description Length Out of Range': ['Description ৭০–১৬০ অক্ষরের মধ্যে রাখুন।'],
  'Missing H1': ['প্রতিটা পেজে ঠিক একটা H1 দিন, যা পেজের মূল বিষয় বলে।', 'শুধু লোগো বা ছবিকে H1 বানাবেন না।'],
  'Multiple H1 Tags': ['একটা পেজে একটাই H1 রাখুন, বাকিগুলো H2/H3 করে দিন।'],
  'Incomplete Open Graph Metadata': ['og:title, og:description, og:image আর og:url tag যোগ করুন।', 'ছবি অন্তত ১২০০×৬৩০ পিক্সেলের হলে ভালো।'],
  'Missing Twitter Card Metadata': ['twitter:card (summary_large_image), twitter:title, twitter:description আর twitter:image যোগ করুন।'],
  'Images Missing Alt Text': ['অর্থপূর্ণ প্রতিটা ছবিতে ছোট বর্ণনামূলক alt লিখুন।', 'শুধু সাজসজ্জার ছবিতে alt="" দিন।'],
  'No Structured Data Detected': ['হোমপেজে Organization বা LocalBusiness-এর JSON-LD যোগ করুন।', 'Google-এর Rich Results Test দিয়ে যাচাই করুন।'],
  'Missing Canonical Tag': ['প্রতিটা পেজের <head>-এ <link rel="canonical" href="..."> দিন।', 'ঠিকানাটা পূর্ণ (https://…) আর পেজটির নিজের হবে।'],
  'Missing robots.txt': ['সাইটের মূল ফোল্ডারে robots.txt ফাইল বানান।', 'ভেতরে "Sitemap: https://আপনার-সাইট/sitemap.xml" লাইন রাখুন।'],
  'Missing XML Sitemap': ['CMS বা SEO plugin দিয়ে XML sitemap বানান, /sitemap.xml ঠিকানায় রাখুন।', 'robots.txt-এ লিখুন আর Google Search Console-এ জমা দিন।'],
  'Content Only Appears After JavaScript Runs': ['পাবলিক পেজগুলো server-side render বা prerender করুন (যেমন Next.js), যাতে প্রথম HTML-এই লেখা থাকে।', 'অন্তত title, meta description, h1 আর মূল লেখা সার্ভারের HTML-এ রাখুন।', 'View Source খুলে দেখুন আসল লেখা আছে কি না।'],
  'Social Preview Tags Only Added by JavaScript': ['og: আর twitter: tag সার্ভারের HTML-এ রাখুন। Facebook, WhatsApp ও LinkedIn JavaScript চালায় না।'],
  'HTTP Version Is Not Redirected to HTTPS': ['পুরো সাইটে http:// থেকে https://-এ 301 redirect বসান (hosting বা Cloudflare-এর "Always use HTTPS")।'],
  'Both www and non-www Versions Serve the Site': ['একটা পছন্দের ঠিকানা ঠিক করুন, অন্যটা থেকে 301 redirect দিন।'],
  'Not Served Over HTTPS': ['SSL certificate বসান (Let\'s Encrypt বিনামূল্যে)।', 'সব http:// ঠিকানা https://-এ পাঠান।'],
  'Missing HSTS Header': ['HTTPS ঠিকঠাক চলার পর Strict-Transport-Security header যোগ করুন।'],
  'Missing Content-Security-Policy': ['প্রথমে report-only মোডে Content-Security-Policy দিন, কী ভাঙে দেখুন, তারপর চালু করুন।'],
  'Missing X-Content-Type-Options': ['X-Content-Type-Options: nosniff header যোগ করুন।'],
  'Missing Referrer-Policy': ['Referrer-Policy: strict-origin-when-cross-origin header যোগ করুন।'],
  'Missing Permissions-Policy': ['যে ফিচার (ক্যামেরা, মাইক, লোকেশন) লাগে না, Permissions-Policy দিয়ে সেগুলো বন্ধ করুন।'],
  'Missing Viewport Meta Tag': ['<head>-এ <meta name="viewport" content="width=device-width, initial-scale=1"> দিন।'],
  'Horizontal Scrolling on Mobile': ['DevTools-এর মোবাইল ভিউতে (৩৭৫px) কোন উপাদান বেরিয়ে যাচ্ছে দেখুন।', 'ছবি, টেবিল ও embed-এ max-width: 100% দিন, স্থির চওড়া সরান।'],
  'Small Tap Targets': ['বোতাম ও লিংক অন্তত ৪৪×৪৪ পিক্সেল করুন আর পাশাপাশি জায়গা রাখুন।'],
  'Broken Link': ['যে পেজে লিংকটা আছে সেখানে গিয়ে সঠিক ঠিকানা বসান বা লিংকটা সরান।', 'পেজ সরে গিয়ে থাকলে পুরনো ঠিকানা থেকে নতুনে 301 redirect দিন।'],
  'Broken Image': ['ছবির ঠিকানা ঠিক করুন বা ফাইলটা আবার আপলোড করুন।', 'ছবির আর দরকার না হলে ট্যাগটা সরান।'],
  'Large Image': ['ছবিটা যতটুকু আকারে দেখানো হয় ততটুকুতে ছোট করুন।', 'Compress করুন (২০০ KB-র নিচে রাখার চেষ্টা) বা WebP করুন।'],
  'Very Large Image': ['ছবিটা ১ MB-র বেশি। আকার ছোট করে compress করুন ও WebP/AVIF করুন।'],
  'Images Without Width/Height': ['প্রতিটা <img>-এ width ও height attribute দিন, যাতে লোডের সময় পেজ নড়ে না।'],
  'Images Could Use WebP or AVIF': ['JPEG/PNG ছবি WebP বা AVIF-এ রূপান্তর করে <picture> বা CDN দিয়ে দিন।'],
  'Render-Blocking Scripts in <head>': ['<head>-এর স্ক্রিপ্টে defer বা async দিন, অথবা <body>-র শেষে নিন।'],
  'Text Compression Not Enabled': ['সার্ভার বা CDN-এ gzip/Brotli compression চালু করুন।'],
  'Static Assets Have No Cache Headers': ['স্ট্যাটিক ফাইলে Cache-Control: public, max-age=31536000, immutable দিন (ফাইলের নামে সংস্করণ রেখে)।'],
  'Missing Pages Return HTTP 200 (Soft 404)': ['যে ঠিকানার পেজ নেই, সেখানে আসল 404 স্ট্যাটাস পাঠান (সুন্দর ত্রুটির পেজ রেখেই)।'],
  'No Contact Information Found': ['মেনু ও footer-এ একটা যোগাযোগ পেজ রাখুন।', 'অন্তত ইমেইল, ফোন নম্বর আর একটা যোগাযোগ ফর্ম দেখান।'],
  'No Call-to-Action Buttons Found': ['প্রথম স্ক্রিনেই "ফ্রি কোটেশন নিন" বা "যোগাযোগ করুন"-এর মতো স্পষ্ট বোতাম দিন।'],
  'Privacy Policy Not Found': ['আপনি যেভাবে তথ্য সংগ্রহ ও ব্যবহার করেন সেই অনুযায়ী প্রাইভেসি পলিসি পেজ বানান, footer-এ লিংক দিন।', 'কোনো আইনজীবীকে দিয়ে দেখিয়ে নিন।'],
  'Tracking Scripts Without a Visible Cookie Notice': ['কুকি সম্মতির টুল বসান, যা সম্মতির আগে অপ্রয়োজনীয় ট্র্যাকার আটকে রাখে।', 'কোন নিয়ম আপনার দর্শকদের জন্য খাটে তা আইন বিশেষজ্ঞের কাছে জেনে নিন।'],
  'Tracking Cookies Set Before Any Consent': ['সম্মতি পাওয়ার পরেই analytics ও বিজ্ঞাপনের স্ক্রিপ্ট চালু করুন।'],
  'Favicon Is Missing or Broken': ['সাইটের মূল ফোল্ডারে favicon ফাইল রাখুন, আর <link rel="icon">-এ সঠিক ফাইলের নাম দিন।'],
  'Open Graph Image Is Broken': ['og:image-এর ঠিকানা ব্রাউজারে খুলে দেখুন; ফাইল ঠিক করে সঠিক ঠিকানা বসান।'],
  'Open Graph Image Too Small': ['অন্তত ১২০০×৬৩০ পিক্সেলের ছবি ব্যবহার করুন।'],
  'Near-Duplicate Page Content': ['পেজ দুটো এক করুন বা প্রতিটার লেখা স্পষ্টভাবে আলাদা করুন।', 'দুটোই রাখতে হলে নকলটাতে canonical tag দিয়ে মূল পেজ দেখান।'],
  'Very Thin Content': ['পাঠকের কাজে লাগে এমন মৌলিক লেখা যোগ করুন, নইলে পেজটা অন্য পেজের সাথে মিলিয়ে দিন।'],
  'SSL Certificate Expiring Soon': ['certificate এখনই নবায়ন করুন (বা auto-renew ঠিক করুন)।', 'মেয়াদ শেষের সতর্কতা চালু রাখুন।'],
  'Duplicate Element IDs': ['প্রতিটা id আলাদা রাখুন, বারবার লাগলে class ব্যবহার করুন।'],
  'Same Script Loaded More Than Once': ['কোথায় দুবার যুক্ত হচ্ছে (theme আর plugin) খুঁজে একটা সরিয়ে দিন।'],
  'Form Fields Missing Labels': ['প্রতিটা ঘরের জন্য <label for="..."> দিন; শুধু placeholder label নয়।'],
  'Low Color Contrast': ['লেখা ও পেছনের রঙের contrast অন্তত ৪.৫:১ করুন।'],
};
export function stepsBn(title) {
  if (STEPS[title]) return STEPS[title];
  if (/^SSL Certificate (Expired|Expires Within 7 Days)$/.test(title)) return STEPS['SSL Certificate Expiring Soon'];
  return null;
}
