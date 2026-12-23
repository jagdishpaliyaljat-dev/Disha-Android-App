-- Route contextual internal link equity from top-impression /news/* posts
-- into priority exam hubs (/exam/reet, /exam/ras, /exam/cet, /exam/patwar, /pyq-vault)
-- idempotently (checks for marker before appending).

UPDATE public.news_articles
SET
  content = content || E'\n<aside aria-label="Practice REET PYQs">\n  <h2>Practice REET Level 1 and Level 2 PYQs Free</h2>\n  <p>Attempt <a href="/exam/reet">REET Level 1 &amp; 2 previous year question papers</a> with 5th Option (E) OMR simulation in our <a href="/pyq-vault">Official PYQ Vault</a> or compare <a href="/compare/dishapyq-vs-tayari24">DishaPYQ vs Tayari24 for Rajasthan GK</a>.</p>\n</aside>',
  updated_at = NOW()
WHERE slug = 'reet-previous-year-question-paper-level-1-2-solved-mcq'
  AND content NOT LIKE '%href="/exam/reet"%';

UPDATE public.news_articles
SET
  content = content || E'\n<aside aria-label="Practice Rajasthan GK PYQs">\n  <h2>Practice Disha 2020 Style Rajasthan GK PYQs Online</h2>\n  <p>Solve 16,004 bilingual MCQs across <a href="/topics/rajasthan-history">Rajasthan History</a>, <a href="/topics/rajasthan-geography">Rajasthan Geography</a>, <a href="/exam/reet">REET PYQ Papers</a>, and <a href="/exam/patwar">Rajasthan Patwar Old Papers</a> at ₹0 in <a href="/pyq-vault">Official PYQ Vault</a>.</p>\n</aside>',
  updated_at = NOW()
WHERE slug = 'disha-2020-rajasthan-gk-new-edition-2026-review'
  AND content NOT LIKE '%href="/exam/patwar"%';

UPDATE public.news_articles
SET
  content = content || E'\n<aside aria-label="Practice High Court LDC and CET PYQs">\n  <h2>Practice High Court LDC and RSSB CET PYQs</h2>\n  <p>Test your Hindi, English, and Rajasthan GK speed on <a href="/exam/high-court-ldc">High Court LDC PYQ Practice</a>, <a href="/exam/cet">Rajasthan CET Solved Papers</a>, and <a href="/live-tests">Live 5th-Option OMR Mock Tests</a>.</p>\n</aside>',
  updated_at = NOW()
WHERE slug = 'high-court-ldc-previous-year-papers-hindi'
  AND content NOT LIKE '%href="/exam/high-court-ldc"%';

UPDATE public.news_articles
SET
  content = content || E'\n<aside aria-label="Practice RAS Prelims PYQs">\n  <h2>Practice RPSC RAS Prelims PYQs with 1/3rd Negative Marking</h2>\n  <p>Attempt <a href="/exam/ras">RPSC RAS Prelims previous year papers</a> and <a href="/topics/rajasthan-polity">Rajasthan Polity MCQs</a> with instant explanations in <a href="/pyq-vault">Official PYQ Vault</a>.</p>\n</aside>',
  updated_at = NOW()
WHERE slug = 'ras-previous-year-question-paper-hindi'
  AND content NOT LIKE '%href="/exam/ras"%';
