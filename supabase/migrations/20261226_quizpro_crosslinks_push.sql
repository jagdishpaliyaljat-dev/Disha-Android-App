-- Add contextual outbound links to QuizPro Hindi guides (quizpro.shop)
-- from 5 exam articles. Idempotent: skips articles already linking quizpro.shop.
-- Source edits: seo/articles/*.md + seo/publish/*.json (PR #117, merged 2026-12-26).

UPDATE public.news_articles
SET
  content = content || E'
<aside aria-label="CET Graduate Syllabus 2026 Hindi Me Guide">
  <h2>CET Graduate Syllabus 2026 Hindi Me Guide</h2>
  <p>विषय-वार सिलेबस का हिंदी में पूरा विवरण देखें: <a href="https://www.quizpro.shop/2026/12/rajasthan-cet-graduate-level-syllabus-2026.html">CET Graduate Syllabus 2026 Hindi Guide</a>.</p>
</aside>',
  updated_at = NOW()
WHERE slug = 'rajasthan-cet-graduate-previous-year-papers-hindi'
  AND content NOT LIKE '%quizpro.shop%';

UPDATE public.news_articles
SET
  content = content || E'
<aside aria-label="CET Previous Year Paper Hindi Guide">
  <h2>CET Previous Year Paper Hindi Guide</h2>
  <p>12th और Graduate दोनों स्तरों के pattern और practice questions हिंदी में देखें: <a href="https://www.quizpro.shop/2026/12/rajasthan-cet-pyq-hindi-me.html">CET Previous Year Paper Hindi Guide</a>.</p>
</aside>',
  updated_at = NOW()
WHERE slug = 'rajasthan-cet-previous-year-paper-pdf-hindi'
  AND content NOT LIKE '%quizpro.shop%';

UPDATE public.news_articles
SET
  content = content || E'
<aside aria-label="REET PYQ Hindi Guide">
  <h2>REET PYQ Hindi Guide</h2>
  <p>Level 1 और Level 2 के pattern, syllabus और practice MCQs का हिंदी सारांश देखें: <a href="https://www.quizpro.shop/2026/12/reet-level-1-pyq-hindi-me.html">QuizPro REET PYQ Guide</a>.</p>
</aside>',
  updated_at = NOW()
WHERE slug = 'reet-level-1-previous-year-papers-hindi'
  AND content NOT LIKE '%quizpro.shop%';

UPDATE public.news_articles
SET
  content = content || E'
<aside aria-label="RAS Prelims PYQ Hindi Guide">
  <h2>RAS Prelims PYQ Hindi Guide</h2>
  <p>RAS Prelims के 150 प्रश्नों के pattern और practice MCQs का हिंदी overview पढ़ें: <a href="https://www.quizpro.shop/2026/12/rpsc-ras-prelims-pyq-hindi-me.html">QuizPro RAS Prelims PYQ Guide</a>.</p>
</aside>',
  updated_at = NOW()
WHERE slug = 'ras-previous-year-question-paper-hindi'
  AND content NOT LIKE '%quizpro.shop%';

UPDATE public.news_articles
SET
  content = content || E'
<aside aria-label="Patwar Syllabus 2026 Hindi Guide">
  <h2>Patwar Syllabus 2026 Hindi Guide</h2>
  <p>विषय-वार तैयारी का क्रम और syllabus का विस्तृत विवरण देखें: <a href="https://www.quizpro.shop/2026/12/rssb-patwar-syllabus-2026-hindi-me.html">QuizPro Patwar Syllabus 2026 Guide</a>.</p>
</aside>',
  updated_at = NOW()
WHERE slug = 'patwar-previous-year-papers-answer-key-hindi'
  AND content NOT LIKE '%quizpro.shop%';
