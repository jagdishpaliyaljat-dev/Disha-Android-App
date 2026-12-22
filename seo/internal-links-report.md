# Internal links report
Run: 2026-12-23 | Sources edited: 36 (`seo/articles/*.md`) + 2 compare pages + hub/component files | Callouts added: 36 (`<ProductCallout />` in every article) | New hub created: `/compare` (`public/compare/index.html`)

## Summary
- **Orphan money pages (<3 contextual inbound links):** `11` before -> `0` after (`orphanMoneyPages: []`)
- **Upper-40% money-link placement (`seo/articles/*.md`):** `11/36` passing (`25 FAIL`) before -> `36/36` passing (`0 FAIL`) after
- **Duplicate inline target links per article:** eliminated (`0` articles link the same target URL more than once inline)
- **Exact anchor repetition sitewide:** `0` anchors repeated `> 3` times (down from anchors like `DishaPYQ Live Tests` at `20x` and `DishaPYQ PYQ Vault` at `19x`)
- **Regenerated article payloads:** `36` JSON files in `seo/publish/` (`22,422` words total, `0` markdown leftovers)

## Before / After Inbound Link Table (Money & Hub Pages)

| Target | Before (contextual) | After (contextual) | Anchors used | Primary source pages |
| --- | --- | --- | --- | --- |
| `/compare` | 0 | 7 | 3 distinct (articles) + hub links | `04-best-pyq-book`, `28-about-disha-20-20`, `36-disha-2020-book-pdf`, `/pricing`, `/about`, compare pages |
| `/compare/dishapyq-vs-tayari24` | 0 | 7 | 3 distinct (articles) + hub links | `04-best-pyq-book`, `08-best-app`, `28-about-disha-20-20`, `36-disha-2020-book-pdf`, `/compare`, `/pricing` |
| `/compare/dishapyq-vs-testline` | 0 | 6 | 2 distinct (articles) + hub links | `08-best-app`, `28-about-disha-20-20`, `36-disha-2020-book-pdf`, `/compare`, `/pricing` |
| `/exam/1st-grade-teacher` | 0 | 7 | 5 distinct (articles) | `16-1st-grade-teacher`, `04-best-pyq-book`, `08-best-app`, `17-2nd-grade-teacher`, `/exam/2nd-grade-teacher` |
| `/exam/2nd-grade-teacher` | 0 | 9 | 6 distinct (articles) | `17-2nd-grade-teacher`, `04-best-pyq-book`, `08-best-app`, `16-1st-grade-teacher`, `30-history-culture-geo`, `31-most-repeated` |
| `/exam/cet` | 12 | 14 | 5 distinct (articles) | `11-cet-patwari-vdo`, `23-cet-pdf`, `32-cet-bilingual`, `34-cet-2026-shifts`, `36-disha-2020-book-pdf` |
| `/exam/cet/12th` | 6 | 12 | 6 distinct (articles) | `08-best-app`, `23-cet-pdf`, `27-cet-2026-date`, `32-cet-bilingual`, `34-cet-2026-shifts` |
| `/exam/cet/graduate` | 2 | 8 | 7 distinct (articles) | `13-cet-graduate`, `23-cet-pdf`, `27-cet-2026-date`, `32-cet-bilingual`, `34-cet-2026-shifts` |
| `/exam/high-court-ldc` | 0 | 7 | 5 distinct (articles) | `18-high-court-ldc`, `08-best-app`, `19-500-one-liner`, `31-most-repeated`, `/exam/patwar` |
| `/exam/patwar` | 10 | 15 | 6 distinct (articles) | `08-best-app`, `10-ms-office`, `11-cet-patwari-vdo`, `14-patwar`, `29-shortcuts`, `36-disha-2020-book-pdf` |
| `/exam/rajasthan-police` | 4 | 7 | 5 distinct (articles) | `03-pyq-strategy`, `08-best-app`, `15-police-constable`, `31-most-repeated`, `/about` |
| `/exam/ras` | 10 | 12 | 5 distinct (articles) | `08-best-app`, `09-ras-weightage`, `20-ras-hindi`, `36-disha-2020-book-pdf`, `/about` |
| `/exam/reet` | 12 | 13 | 8 distinct (articles) | `08-best-app`, `12-reet-l1-l2`, `22-reet-l2`, `33-reet-solved`, `35-reet-mains`, `36-disha-2020-book-pdf` |
| `/exam/reet/level-1` | 3 | 6 | 6 distinct (articles) | `12-reet-l1-l2`, `21-reet-l1`, `33-reet-solved`, `35-reet-mains` |
| `/exam/reet/level-2` | 3 | 7 | 5 distinct (articles) | `12-reet-l1-l2`, `22-reet-l2`, `33-reet-solved`, `35-reet-mains` |
| `/exam/ssc` | 0 | 4 | hub/component links | `/about`, `/topics/current-affairs`, `/topics/general-science`, `/topics/rajasthan-polity` |
| `/exam/upsc` | 0 | 7 | 1 distinct (article) + hub links | `20-ras-hindi`, `/about`, `/exam/ras`, `/topics/*` |
| `/exam/vdo` | 0 | 12 | 8 distinct (articles) | `03-pyq-strategy`, `07-rscit`, `08-best-app`, `10-ms-office`, `11-cet-patwari-vdo`, `24-rssb-vdo`, `25-5th-option`, `29-shortcuts` |
| `/live-tests` | 31 | 36 | 30 distinct (articles) | 28 source articles + `/about`, `/pricing`, `/compare*`, hub pages |
| `/pricing` | 0 | 10 | 8 distinct (articles) | `01-disha-2020`, `04-best-pyq-book`, `05-kaise-padhe`, `08-best-app`, `28-about-disha-20-20`, `36-disha-2020-book-pdf`, `/about`, `/compare*` |
| `/pyq-vault` | 35 | 37 | 36 distinct (articles) | 32 source articles + `/about`, `/compare*`, hub pages |
| `/test-series` | 0 | 31 | 21 distinct (articles) | 23 source articles + `/about`, `/pricing`, `/compare*`, exam hubs |
| `/topics` | 10 | 19 | 19 distinct (articles) | 13 source articles + `/about`, `/pricing`, `/compare*` |
| `/topics/current-affairs` | 14 | 15 | 2 distinct (articles) + hub links | `06-computer-instructor`, `36-disha-2020-book-pdf`, exam hubs |
| `/topics/general-science` | 13 | 15 | 3 distinct (articles) + hub links | `02-subject-wise`, `22-reet-l2`, `34-cet-2026-shifts`, `36-disha-2020-book-pdf` |
| `/topics/hindi-grammar` | 13 | 16 | 3 distinct (articles) + hub links | `12-reet-l1-l2`, `18-high-court-ldc`, `21-reet-l1` |
| `/topics/rajasthan-art-culture` | 5 | 9 | 9 distinct (articles) | `01`, `02`, `06`, `17`, `19`, `30`, `31`, `36` |
| `/topics/rajasthan-economy` | 5 | 9 | 5 distinct (articles) | `01`, `09`, `19`, `24`, `36` |
| `/topics/rajasthan-geography` | 20 | 20 | 10 distinct (articles) | `03`, `05`, `09`, `17`, `18`, `19`, `20`, `24`, `30`, `36` |
| `/topics/rajasthan-history` | 20 | 23 | 12 distinct (articles) | `01`, `03`, `05`, `09`, `13`, `15`, `17`, `18`, `19`, `20`, `27`, `30`, `31`, `35`, `36` |
| `/topics/rajasthan-polity` | 7 | 12 | 5 distinct (articles) | `01`, `02`, `09`, `15`, `19`, `36` |

## Remaining Orphans & Content Notes
- **Remaining orphans (`contextualInbound < 3`):** None (`[]`).
- **Content gap noted for future posts:** `/exam/ssc` currently has 0 dedicated blog posts in `seo/articles/` (its 4 contextual inbound links come from `/about` and topic hubs `/topics/general-science`, `/topics/current-affairs`, `/topics/rajasthan-polity`). `/exam/upsc` has 1 article link (`20-ras-previous-year-question-paper-hindi`) plus 6 hub/component links. Publishing dedicated SSC and UPSC Prelims PYQ guides will strengthen topical depth for both hubs.

## Artifacts & Verification Files
- Link graph script: [internal-link-graph.mjs](file:///data/user/0/ai.antigem/files/home/DISHA_PYQ/scripts/internal-link-graph.mjs)
- Before snapshot: [internal-link-graph.before.json](file:///data/user/0/ai.antigem/files/home/DISHA_PYQ/seo/internal-link-graph.before.json)
- After snapshot: [internal-link-graph.json](file:///data/user/0/ai.antigem/files/home/DISHA_PYQ/seo/internal-link-graph.json)
- New comparison hub: [index.html](file:///data/user/0/ai.antigem/files/home/DISHA_PYQ/public/compare/index.html)
