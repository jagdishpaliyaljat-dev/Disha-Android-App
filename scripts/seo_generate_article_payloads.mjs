#!/usr/bin/env node
/**
 * DishaPYQ SEO article payload generator.
 *
 * Reads the 19 markdown source articles in seo/articles/*.md, converts the
 * markdown body to clean semantic HTML (what RawHtmlArticleViewer and the bot
 * prerender consume), extracts the FAQ block into the `faqs` jsonb column and
 * writes one ready-to-publish JSON payload per article to seo/publish/.
 *
 * Payloads are fetched by Postgres (pg_net) straight from GitHub raw, so the
 * 60KB+ of HTML never has to travel through the agent/DB client.
 *
 * Run: node scripts/seo_generate_article_payloads.mjs
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();
const ARTICLES_DIR = path.join(ROOT, "seo", "articles");
const PUBLISH_DIR = path.join(ROOT, "seo", "publish");
const SITE = "https://dishapyq.online";

/**
 * md file prefix -> DB row config.
 * dbSlug preserves already-indexed slugs for rewrites; those that differ from
 * the md slug are intentional (old URL keeps its rankings).
 */
const ARTICLE_CONFIG = {
  "01-disha-2020-rajasthan-gk-25th-edition-review": {
    dbSlug: "disha-2020-rajasthan-gk-new-edition-2026-review",
    category: "Book Reviews & App",
    focus: "Disha 2020 new edition 2026",
    seoTitle: "Disha 2020 New Edition 2026-27 Review, Price & PDF",
    seoDesc:
      "Disha 2020 Rajasthan GK की 25th edition 2026-27 का review: price, PDF, new vs old edition का अंतर और PYQ practice plan हिंदी में पढ़ें।",
  },
  "02-disha-2020-subject-wise-books-and-pyq-guide": {
    dbSlug: "disha-20-20-all-subjects-hindi-science-computer-reet",
    category: "Rajasthan GK",
    focus: "Disha 20-20 subject-wise books",
    seoTitle: "Disha 20-20 Subject-Wise Books Guide 2026",
    seoDesc:
      "Disha 20-20 की subject-wise books: Rajasthan History, Geography, Hindi, Science, Maths और REET के लिए best PYQ guide और practice plan हिंदी में।",
  },
  "03-cet-reet-ras-patwari-rpsc-rssb-pyq-strategy": {
    dbSlug: "rajasthan-exams-2026-pyq-strategy-cet-reet-ras-patwari",
    category: "Exam Guides & Strategy",
    focus: "Rajasthan exams 2026 PYQ strategy",
    seoTitle: "CET 2026 PYQ Strategy: REET, RAS, Patwari & VDO",
    seoDesc:
      "CET 2026, REET, RAS, Patwari, VDO और Police के लिए PYQ strategy: subject-wise weightage, 30-day plan और free mock test की पूरी guide हिंदी में।",
  },
  "04-best-pyq-book-rajasthan-gk-comparison": {
    dbSlug: "best-pyq-book-rajasthan-gk-disha-2020-vs-others",
    category: "Book Reviews & App",
    focus: "Best PYQ book for Rajasthan GK",
    seoTitle: "Best PYQ Book for Rajasthan GK 2026: Disha 2020 vs Others",
    seoDesc:
      "Disha 2020 vs Nath, Moomal, Ganpat Sir, Lakshya और Utkarsh — Rajasthan GK PYQ book की तुलना, price, content quality और किसके लिए कौन बेस्ट है।",
  },
  "05-disha-2020-book-kaise-padhe-online-pyq-app-guide": {
    dbSlug: "disha-2020-rajasthan-gk-book-kaise-padhe-online-pyq-app-guide",
    category: "Book Reviews & App",
    focus: "Disha 2020 book kaise padhe",
    seoTitle: "Disha 2020 Book Kaise Padhe? 3-Pass PYQ Strategy",
    seoDesc:
      "Disha 2020 Rajasthan GK book को 3-pass strategy से कैसे पढ़ें, online PYQ practice और DishaPYQ app mock test के साथ revision plan हिंदी में।",
  },
  "06-rajasthan-computer-instructor-pyq-syllabus-hindi": {
    dbSlug: "rajasthan-computer-instructor-pyq-syllabus-hindi",
    category: "Computer & IT",
    focus: "Rajasthan Computer Instructor PYQ",
    seoTitle: "Rajasthan Computer Instructor PYQ & Syllabus 2026",
    seoDesc:
      "Rajasthan Computer Instructor (Basic & Senior) का syllabus, PYQ pattern, important computer questions और cutoff की तैयारी guide हिंदी में।",
  },
  "07-rscit-important-questions-2026-model-paper-hindi": {
    dbSlug: "rscit-important-questions-2026-model-paper-hindi",
    category: "Computer & IT",
    focus: "RSCIT important questions 2026",
    seoTitle: "RSCIT Important Questions 2026: Model Paper & PDF",
    seoDesc:
      "RSCIT 2026 के important questions, chapter-wise model paper, computer MCQ और exam pattern की free practice guide हिंदी में — DishaPYQ पर।",
  },
  "08-best-app-for-rpsc-rssb-previous-year-question-papers": {
    dbSlug: "best-app-for-rpsc-rssb-previous-year-question-papers",
    category: "Book Reviews & App",
    focus: "Best app for RPSC RSSB previous year papers",
    seoTitle: "Best App for RPSC RSSB Previous Year Papers 2026",
    seoDesc:
      "RPSC और RSSB PYQ practice के लिए best app: 16,004 bilingual MCQs, 5th Option (E) OMR mock test, 1/3 negative marking और 100% Free (₹0)।",
  },
  "09-rpsc-ras-prelims-previous-year-papers-subject-weightage": {
    dbSlug: "rpsc-ras-prelims-previous-year-papers-subject-weightage",
    category: "Exam Guides & Strategy",
    focus: "RPSC RAS prelims previous year papers",
    seoTitle: "RAS Prelims PYQ: Subject-Wise Weightage 2013-2026",
    seoDesc:
      "RPSC RAS Prelims previous year papers का subject-wise weightage analysis (2013-2026), Rajasthan GK trend और topic-wise PYQ practice plan हिंदी में।",
  },
  "10-ms-office-networking-dbms-computer-mcq-hindi": {
    dbSlug: "ms-office-networking-dbms-computer-mcq-hindi",
    category: "Computer & IT",
    focus: "MS Office Networking DBMS MCQ Hindi",
    seoTitle: "MS Office, Networking & DBMS MCQ Hindi PYQ",
    seoDesc:
      "MS Word, Excel, PowerPoint, Networking और DBMS के बार-बार पूछे गए computer MCQ हिंदी में — CET, Patwari, RSCIT और VDO के लिए free practice।",
  },
  "11-cet-patwari-vdo-computer-mcq-pyq-hindi": {
    dbSlug: "cet-patwari-vdo-computer-mcq-pyq-hindi",
    category: "Computer & IT",
    focus: "CET Patwar VDO computer MCQ",
    seoTitle: "CET Patwar VDO Computer MCQ PYQ Hindi",
    seoDesc:
      "CET, Patwari और VDO के लिए computer के top 100 PYQ हिंदी में — basic computer, shortcut keys, MS Office और networking के solved MCQ practice।",
  },
  "12-reet-previous-year-question-papers-level-1-2-hindi": {
    dbSlug: "reet-previous-year-question-papers-level-1-2-hindi",
    category: "Exam Guides & Strategy",
    focus: "REET previous year question papers",
    seoTitle: "REET Previous Year Papers Level 1 & 2 PDF Hindi",
    seoDesc:
      "REET Level 1 और Level 2 के previous year question papers: pattern, subject-wise weightage, PDF analysis और solved PYQ practice हिंदी में।",
  },
  "13-rajasthan-cet-graduate-previous-year-papers-hindi": {
    dbSlug: "rajasthan-cet-graduate-previous-year-papers-hindi",
    category: "Exam Guides & Strategy",
    focus: "Rajasthan CET graduate previous year papers",
    seoTitle: "Rajasthan CET Graduate Previous Year Papers Hindi",
    seoDesc:
      "Rajasthan CET Graduate Level previous year papers, exam pattern, Rajasthan GK weightage और topic-wise PYQ practice की पूरी guide हिंदी में।",
  },
  "14-patwar-previous-year-papers-answer-key-hindi": {
    dbSlug: "patwar-previous-year-papers-answer-key-hindi",
    category: "Exam Guides & Strategy",
    focus: "Patwar previous year paper",
    seoTitle: "Patwar Previous Year Papers with Answer Key Hindi",
    seoDesc:
      "Rajasthan Patwar previous year papers with answer key: paper pattern, Rajasthan GK important topics और topic-wise PYQ practice plan हिंदी में।",
  },
  "15-rajasthan-police-constable-pyq-pattern-2026": {
    dbSlug: "rajasthan-police-constable-pyq-pattern-2026",
    category: "Exam Guides & Strategy",
    focus: "Rajasthan Police Constable PYQ",
    seoTitle: "Rajasthan Police Constable PYQ & Pattern 2026",
    seoDesc:
      "Rajasthan Police Constable 2026 का exam pattern, previous year questions, Rajasthan GK weightage और physical test के साथ PYQ practice guide हिंदी में।",
  },
  "16-1st-grade-teacher-previous-year-papers-hindi": {
    dbSlug: "1st-grade-teacher-previous-year-papers-hindi",
    category: "Exam Guides & Strategy",
    focus: "1st grade teacher previous year papers",
    seoTitle: "1st Grade Teacher Previous Year Papers Hindi",
    seoDesc:
      "RPSC 1st Grade Teacher (School Lecturer) previous year papers, GK paper pattern, subject-wise weightage और PYQ practice guide हिंदी में।",
  },
  "17-2nd-grade-teacher-previous-year-papers-hindi": {
    dbSlug: "2nd-grade-teacher-previous-year-papers-hindi",
    category: "Exam Guides & Strategy",
    focus: "2nd grade teacher previous year papers",
    seoTitle: "2nd Grade Teacher Previous Year Papers Hindi",
    seoDesc:
      "RPSC 2nd Grade Teacher (Senior Teacher) previous year papers, GK syllabus, subject-wise weightage और topic-wise PYQ practice guide हिंदी में।",
  },
  "18-high-court-ldc-previous-year-papers-hindi": {
    dbSlug: "high-court-ldc-previous-year-papers-hindi",
    category: "Exam Guides & Strategy",
    focus: "High Court LDC previous year papers",
    seoTitle: "High Court LDC Previous Year Papers Hindi",
    seoDesc:
      "Rajasthan High Court LDC previous year papers, exam pattern, Hindi, English, GK और computer section की topic-wise PYQ practice guide हिंदी में।",
  },
  "19-rajasthan-gk-500-one-liner-questions-hindi": {
    dbSlug: "rajasthan-gk-500-one-liner-questions-hindi",
    category: "Rajasthan GK",
    focus: "Rajasthan GK 500 one liner questions",
    seoTitle: "Rajasthan GK 500 One Liner Questions Hindi",
    seoDesc:
      "Rajasthan GK के 500 one liner questions हिंदी में — CET, RAS, REET और Patwar के लिए इतिहास, भूगोल, कला-संस्कृति और राजव्यवस्था की quick revision।",
  },
  "20-ras-previous-year-question-paper-hindi": {
    dbSlug: "ras-previous-year-question-paper-hindi",
    category: "Exam Guides & Strategy",
    focus: "RAS previous year paper Hindi",
    seoTitle: "RAS Previous Year Paper Hindi: 2013-2026 PYQ",
    seoDesc:
      "RAS previous year paper Hindi में हल करें — RPSC Prelims का 150 प्रश्न pattern, 1/3 negative marking, 5वाँ विकल्प E और 2013-2026 PYQ practice plan।",
  },
  "21-reet-level-1-previous-year-papers-hindi": {
    dbSlug: "reet-level-1-previous-year-papers-hindi",
    category: "Exam Guides & Strategy",
    focus: "REET Level 1 previous year paper",
    seoTitle: "REET Level 1 Previous Year Paper Hindi & Plan",
    seoDesc:
      "REET Level 1 previous year paper हिंदी में — 150 प्रश्नों का pattern, पाँचों sections का weightage, 5वाँ विकल्प E और 45-day PYQ practice plan।",
  },
  "22-reet-level-2-previous-year-papers-hindi": {
    dbSlug: "reet-level-2-previous-year-papers-hindi",
    category: "Exam Guides & Strategy",
    focus: "REET Level 2 previous year paper",
    seoTitle: "REET Level 2 Previous Year Paper Hindi & Plan",
    seoDesc:
      "REET Level 2 previous year paper हिंदी में — 150 प्रश्न pattern, Maths & Science या Social Science का 60-प्रश्न section और PYQ practice plan।",
  },
  "23-rajasthan-cet-previous-year-paper-pdf-hindi": {
    dbSlug: "rajasthan-cet-previous-year-paper-pdf-hindi",
    category: "Exam Guides & Strategy",
    focus: "Rajasthan CET previous year paper PDF",
    seoTitle: "Rajasthan CET Previous Year Paper PDF Hindi",
    seoDesc:
      "Rajasthan CET previous year paper PDF से practice करें — 150 प्रश्न, 300 marks pattern, section-wise weightage, 5वाँ विकल्प E और 30-day revision plan।",
  },
  "24-rssb-vdo-previous-year-papers-hindi": {
    dbSlug: "rssb-vdo-previous-year-papers-hindi",
    category: "Exam Guides & Strategy",
    focus: "RSSB VDO previous year paper",
    seoTitle: "RSSB VDO Previous Year Paper Hindi: 160 Qs",
    seoDesc:
      "RSSB VDO previous year paper हिंदी में — 160 प्रश्न, 200 marks, 1/3 negative marking, Rajasthan agriculture व geography का weightage और PYQ plan।",
  },
  "25-rpsc-5th-option-e-omr-mock-test-guide": {
    dbSlug: "rpsc-5th-option-e-omr-mock-test-guide",
    category: "Exam Guides & Strategy",
    focus: "5th option E OMR mock test",
    seoTitle: "5th Option (E) OMR Guide: RAS, REET, CET, VDO",
    seoDesc:
      "5th Option (E) OMR का पूरा guide — RAS, REET, CET और VDO में E कब भरें, blank पर कटौती, 10% disqualification rule और mock test practice।",
  },
  "26-how-to-study-efficiently-for-10-hours-daily": {
    dbSlug: "how-to-study-efficiently-for-10-hours-daily",
    category: "Study Tips",
    focus: "how to study 10 hours daily",
    seoTitle: "How to Study 10 Hours Daily: Routine & Plan",
    seoDesc:
      "रोज़ 10 घंटे पढ़ाई कैसे करें — 50/10 फोकस तकनीक, sample timetable, 30-day ramp-up plan और बिना थके ज़्यादा retention पाने का सही तरीका जानें।",
  },
  "27-rajasthan-cet-2026-exam-date-syllabus-admit-card": {
    dbSlug: "rajasthan-cet-2026-exam-date-syllabus-admit-card",
    category: "Exam Guides & Strategy",
    focus: "Rajasthan CET 2026 exam date syllabus admit card",
    seoTitle: "Rajasthan CET 2026 Exam Date, Syllabus & Admit Card",
    seoDesc:
      "Rajasthan CET 2026 की exam date, syllabus, admit card, pattern और qualifying marks — Graduate Level परीक्षा 16–18 जनवरी 2027 (tentative) की पूरी जानकारी।",
  },
  "28-about-disha-20-20": {
    dbSlug: "about-disha-20-20",
    category: "Book Reviews & App",
    focus: "About Disha 20-20",
    seoTitle: "About Disha 20-20 & DishaPYQ App Guide 2026",
    seoDesc:
      "Disha 20-20 Rajasthan GK किताब और DishaPYQ ऐप का परिचय — विषय, परीक्षाएँ, किताब + ऐप को साथ इस्तेमाल करने का 5-step तरीका हिंदी में जानें।",
  },
  "29-computer-fundamentals-shortcut-keys-full-forms-hindi": {
    dbSlug: "computer-fundamentals-shortcut-keys-full-forms-hindi",
    category: "Computer & IT",
    focus: "Computer Shortcut Keys Full Forms Hindi",
    seoTitle: "Computer Shortcut Keys A-Z & Full Forms Hindi",
    seoDesc:
      "Computer Fundamentals, A to Z Shortcut Keys और महत्वपूर्ण Full Forms हिंदी में — CET, Patwar, RSCIT, VDO और Computer Instructor के लिए संपूर्ण गाइड।",
  },
  "30-disha-2020-rajasthan-history-culture-geography-review": {
    dbSlug: "disha-2020-rajasthan-history-culture-geography-review",
    category: "Rajasthan GK",
    focus: "Disha 2020 Rajasthan History Culture Geography",
    seoTitle: "Disha 20-20 History, Culture & Geography Guide",
    seoDesc:
      "दिशा 20-20 राजस्थान इतिहास, कला-संस्कृति और भूगोल विषय-वार PYQ गाइड — RAS, CET, REET, Patwar और 2nd Grade के लिए स्मार्ट अभ्यास प्लान।",
  },
  "31-rpsc-rssb-most-repeated-rajasthan-gk-questions-pyq": {
    dbSlug: "rpsc-rssb-most-repeated-rajasthan-gk-questions-pyq",
    category: "Rajasthan GK",
    focus: "RPSC RSSB Most Repeated Rajasthan GK",
    seoTitle: "RPSC & RSSB Most Repeated Rajasthan GK PYQ",
    seoDesc:
      "RPSC और RSSB की परीक्षाओं में पिछले 10 वर्षों से बार-बार पूछे जाने वाले Rajasthan GK प्रश्न (PYQ) और टॉपिक-वार रिवीज़न गाइड हिंदी में।",
  },
  "32-rajasthan-cet-previous-year-question-paper-answers-bilingual": {
    dbSlug: "rajasthan-cet-previous-year-question-paper-answers-bilingual",
    category: "Exam Guides & Strategy",
    focus: "Rajasthan CET Question Paper Answers 2026",
    seoTitle: "Rajasthan CET Question Paper with Answers 2026",
    seoDesc:
      "Rajasthan CET (12th व Graduate) 2026–27 Previous Year Question Papers with Answers, Google Drive PDF और 150 प्रश्न पैटर्न हिंदी-अंग्रेज़ी में।",
  },
  "33-reet-previous-year-question-paper-level-1-2-solved-mcq": {
    dbSlug: "reet-previous-year-question-paper-level-1-2-solved-mcq",
    category: "Exam Guides & Strategy",
    focus: "REET Previous Year Paper Solved MCQ",
    seoTitle: "REET Level 1 & 2 Solved PYQ & Analysis 2026",
    seoDesc:
      "REET Level 1 और Level 2 के हल किए गए प्रश्नपत्र (2025 PDF + Answer Key), विषय-वार वेटेज विश्लेषण और बिना नेगेटिव मार्किंग तैयारी रणनीति।",
  },
  "34-rajasthan-cet-2026-question-paper-pdf-all-shifts-hindi": {
    dbSlug: "rajasthan-cet-2026-question-paper-pdf-all-shifts-hindi",
    category: "Exam Guides & Strategy",
    focus: "Rajasthan CET 2026 question paper PDF",
    seoTitle: "Rajasthan CET 2026 Paper PDF: All Shifts & Answer Key",
    seoDesc:
      "Rajasthan CET 2026 (12th Level) के सभी shifts के question paper PDF, answer key status, pattern और पिछले papers की पूरी guide हिंदी में।",
  },
  "35-reet-mains-previous-year-question-paper-pdf-all-years-hindi": {
    dbSlug: "reet-mains-previous-year-question-paper-pdf-all-years-hindi",
    category: "Exam Guides & Strategy",
    focus: "REET Mains previous year question paper PDF",
    seoTitle: "REET Mains Previous Paper PDF: All Years & Answer Key",
    seoDesc:
      "REET Mains (3rd Grade) के सभी वर्षों के प्रश्न-पत्र PDF, उत्तर कुंजी स्थिति, shift व विषय सूची और अभ्यास guide हिंदी में — एक ही पृष्ठ पर।",
  },
  "36-disha-2020-book-new-edition-2026-pdf-app-practice-hindi": {
    dbSlug: "disha-2020-book-new-edition-2026-pdf-app-practice-hindi",
    category: "Book Reviews & App",
    focus: "Disha 2020 book new edition 2026 PDF",
    seoTitle: "Disha 2020 Book PDF 2026: New Edition & Free App Practice",
    seoDesc:
      "Disha 2020 book new edition 2026 PDF खोज रहे हैं? पुस्तक के सभी विषयों का free PYQ अभ्यास DishaPYQ app व website पर — chapter-wise Hindi practice guide।",
  },
  "37-ssc-cgl-chsl-gd-complete-exam-guide-hindi": {
    dbSlug: "ssc-cgl-chsl-gd-complete-exam-guide-hindi",
    category: "Exam Guides & Strategy",
    focus: "SSC CGL CHSL GD complete guide Hindi",
    seoTitle: "SSC CGL, CHSL & GD Complete Guide: Pattern & Syllabus",
    seoDesc:
      "SSC CGL, CHSL व GD की पूरी जानकारी हिंदी में: Eligibility, Age Limit, Tier 1/2 Pattern, Syllabus, Salary Pay Matrix और फ्री PYQ अभ्यास।",
  },
  "38-upsc-prelims-complete-exam-guide-syllabus-pyq-hindi": {
    dbSlug: "upsc-prelims-complete-exam-guide-syllabus-pyq-hindi",
    category: "Exam Guides & Strategy",
    focus: "UPSC Prelims complete guide Hindi",
    seoTitle: "UPSC Prelims Guide Hindi: Pattern, CSAT & Syllabus",
    seoDesc:
      "UPSC CSE Prelims की पूरी जानकारी हिंदी में: Eligibility, Age Limit, GS Paper 1 व CSAT Pattern, Syllabus, Booklist और फ्री PYQ अभ्यास।",
  },
  "39-rajasthan-police-si-complete-exam-guide-hindi": {
    dbSlug: "rajasthan-police-si-complete-exam-guide-hindi",
    category: "Exam Guides & Strategy",
    focus: "Rajasthan Police SI complete guide Hindi",
    seoTitle: "Rajasthan Police SI Guide: Pattern, Physical & Salary",
    seoDesc:
      "RPSC Rajasthan Police SI की पूरी जानकारी हिंदी में: Eligibility, Hindi & GK Pattern, 5th Option (E), Physical PET/PST, Pay Level-11 और PYQs।",
  },
  "40-rssb-ldc-complete-exam-guide-syllabus-pyq-hindi": {
    dbSlug: "rssb-ldc-complete-exam-guide-syllabus-pyq-hindi",
    category: "Exam Guides & Strategy",
    focus: "RSSB LDC complete guide Hindi",
    seoTitle: "RSSB LDC Complete Guide: Pattern, Typing & Syllabus",
    seoDesc:
      "RSSB (RSMSSB) LDC की पूरी जानकारी हिंदी में: CET पात्रता, Paper 1 व Paper 2 Pattern, Hindi/English Typing Test, Pay Matrix L-5 और PYQs।",
  },
  "41-rajasthan-cet-12th-level-complete-exam-guide-hindi": {
    dbSlug: "rajasthan-cet-12th-level-complete-exam-guide-hindi",
    category: "Exam Guides & Strategy",
    focus: "Rajasthan CET 12th level complete guide Hindi",
    seoTitle: "Rajasthan CET 12th Guide: Pattern, Syllabus & PYQs",
    seoDesc:
      "RSSB Rajasthan CET 12th Level की पूरी जानकारी हिंदी में: Eligibility, 150-प्रश्न Pattern, 1/3 Negative Marking, 3-Year Validity, Syllabus व PYQs।",
  },
};

const esc = (s = "") =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Markdown inline formatting -> HTML (text is escaped first). */
function inline(raw = "") {
  let out = esc(raw.trim());
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*\*([^*]+)\*\*\*/g, "<strong><em>$1</em></strong>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, "$1<em>$2</em>");
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
  return out;
}

/** Strip markdown to plain text (FAQ answers / excerpts). */
function plain(raw = "") {
  return String(raw)
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*\*([^*]+)\*\*\*/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** FAQ Q/A cleanup: drop manual "1." / "Q." / "प्र." numbering. */
function cleanFaq(raw = "") {
  return plain(raw)
    .replace(/^(?:Q|प्र|प्रश्न)?\s*\.?\s*\d+\s*[.)]\s*/i, "")
    .trim();
}

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) throw new Error("Frontmatter not found");
  const fm = {};
  for (const line of match[1].split(/\r?\n/)) {
    const m = line.match(/^([a-z_]+):\s*(.*)$/i);
    if (!m) continue;
    const [, key, value] = m;
    try {
      fm[key] = JSON.parse(value);
    } catch {
      fm[key] = value.replace(/^"|"$/g, "");
    }
  }
  return { fm, body: raw.slice(match[0].length) };
}

function splitTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((c) => c.trim());
}

const isTableSeparator = (line) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .every((c) => /^:?-{2,}:?$/.test(c.trim()));

/**
 * Convert one markdown article body to { h1, html, faqs }.
 */
function convertBody(body) {
  const lines = body.split(/\r?\n/);
  const out = [];
  const faqs = [];
  let h1 = "";
  let imagesSeen = 0;
  let i = 0;

  // Extract H1 (first non-empty line starting with "# ").
  while (i < lines.length) {
    const t = lines[i].trim();
    if (!t) {
      i++;
      continue;
    }
    if (t.startsWith("# ")) {
      h1 = t.slice(2).trim();
      i++;
    }
    break;
  }

  const isSpecial = (t) =>
    t === "---" ||
    t.startsWith("#") ||
    t.startsWith("|") ||
    t.startsWith("> ") ||
    /^[-*]\s+/.test(t) ||
    /^\d+\.\s+/.test(t) ||
    t.startsWith("![") ||
    t.startsWith("<ProductCallout");

  while (i < lines.length) {
    const t = lines[i].trim();
    if (!t) {
      i++;
      continue;
    }

    if (t === "---") {
      out.push('<hr class="seo-divider" />');
      i++;
      continue;
    }

    // Contextual ProductCallout block -> semantic <aside> with crawlable <a href>.
    if (t.startsWith("<ProductCallout")) {
      const tagLines = [lines[i]];
      while (!/\/>\s*$/.test(tagLines[tagLines.length - 1]) && i + 1 < lines.length) {
        i++;
        tagLines.push(lines[i]);
      }
      const tagText = tagLines.join(" ");
      const attr = (name) => {
        const m = tagText.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`, "i"));
        return m ? m[1] : "";
      };
      const title = attr("title");
      const description = attr("description");
      const rawHref = attr("href");
      const cta = attr("cta");
      const href = rawHref.startsWith("/") ? `${SITE}${rawHref}` : rawHref;
      out.push(
        `<aside class="seo-product-callout">` +
          `<p class="seo-callout-title"><strong>${inline(title)}</strong></p>` +
          `<p class="seo-callout-desc">${inline(description)}</p>` +
          `<p class="seo-callout-action"><a href="${esc(href)}" class="seo-callout-link">${inline(cta)}</a></p>` +
          `</aside>`
      );
      i++;
      continue;
    }

    if (t.startsWith("## ")) {
      const heading = t.slice(3).trim();

      // FAQ section: extract Q/A and leave it out of the body HTML.
      if (/faq|अक्सर पूछे|सवाल-जवाब|प्रश्न-उत्तर|प्रश्नोत्तर/i.test(heading)) {
        i++;
        let question = null;
        let answerParts = [];
        const flush = () => {
          if (!question) return;
          const answer = cleanFaq(answerParts.join(" "));
          if (answer) faqs.push({ question: cleanFaq(question), answer });
        };
        while (i < lines.length) {
          const l = lines[i].trim();
          if (/^##\s+/.test(l)) break;
          if (/^###\s+/.test(l)) {
            flush();
            question = l.replace(/^###\s+/, "");
            answerParts = [];
          } else if (l) {
            answerParts.push(l);
          }
          i++;
        }
        flush();
        continue;
      }

      out.push(`<h2>${inline(heading)}</h2>`);
      i++;
      continue;
    }

    if (t.startsWith("### ")) {
      out.push(`<h3>${inline(t.slice(4))}</h3>`);
      i++;
      continue;
    }

    // Image with optional "*Image Caption: ...*" on the next non-empty line.
    if (t.startsWith("![")) {
      const m = t.match(/^!\[([^\]]*)\]\(([^)]+)\)/);
      if (m) {
        const alt = m[1];
        const src = m[2].replace("/seo/articles/images/", "/images/news/");
        // Convention: the FIRST image in an article is its cover (rendered as the
        // page hero from cover_image_url), so it is not repeated in the body.
        imagesSeen++;
        let caption = "";
        let j = i + 1;
        while (j < lines.length && !lines[j].trim()) j++;
        if (
          j < lines.length &&
          /^\*.*\*$/.test(lines[j].trim()) &&
          /caption/i.test(lines[j])
        ) {
          caption = lines[j]
            .trim()
            .replace(/^\*/, "")
            .replace(/\*$/, "")
            .replace(/^Image Caption:\s*/i, "");
          i = j;
        }
        if (imagesSeen > 1) {
          out.push(
            `<figure class="seo-figure"><img src="${SITE}${src}" alt="${esc(
              alt
            )}" width="1200" height="675" loading="lazy" />${
              caption ? `<figcaption>${inline(caption)}</figcaption>` : ""
            }</figure>`
          );
        }
        i++;
        continue;
      }
    }

    // Blockquote (one or more "> " lines).
    if (t.startsWith("> ")) {
      const quote = [];
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        quote.push(lines[i].trim().slice(2));
        i++;
      }
      out.push(`<blockquote><p>${inline(quote.join(" "))}</p></blockquote>`);
      continue;
    }

    // Unordered list (tolerates blank lines between items).
    if (/^[-*]\s+/.test(t)) {
      const items = [];
      while (i < lines.length) {
        const l = lines[i].trim();
        if (/^[-*]\s+/.test(l)) {
          items.push(l.replace(/^[-*]\s+/, ""));
          i++;
          let j = i;
          while (j < lines.length && !lines[j].trim()) j++;
          if (j < lines.length && /^[-*]\s+/.test(lines[j].trim())) {
            i = j;
            continue;
          }
          break;
        }
        break;
      }
      out.push(`<ul>${items.map((x) => `<li>${inline(x)}</li>`).join("")}</ul>`);
      continue;
    }

    // Ordered list (tolerates blank lines between items).
    if (/^\d+\.\s+/.test(t)) {
      const items = [];
      while (i < lines.length) {
        const l = lines[i].trim();
        if (/^\d+\.\s+/.test(l)) {
          items.push(l.replace(/^\d+\.\s+/, ""));
          i++;
          let j = i;
          while (j < lines.length && !lines[j].trim()) j++;
          if (j < lines.length && /^\d+\.\s+/.test(lines[j].trim())) {
            i = j;
            continue;
          }
          break;
        }
        break;
      }
      out.push(`<ol>${items.map((x) => `<li>${inline(x)}</li>`).join("")}</ol>`);
      continue;
    }

    // Table.
    if (t.startsWith("|")) {
      const block = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        block.push(lines[i].trim());
        i++;
      }
      const rows = block.filter((r) => !isTableSeparator(r)).map(splitTableRow);
      const header = rows[0] || [];
      const bodyRows = rows.slice(1).filter((r) => r.some(Boolean));
      out.push(
        `<table><thead><tr>${header
          .map((c) => `<th>${inline(c)}</th>`)
          .join("")}</tr></thead><tbody>${bodyRows
          .map(
            (r) =>
              `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`
          )
          .join("")}</tbody></table>`
      );
      continue;
    }

    // Paragraph: join soft-wrapped lines until a blank line or block element.
    const para = [];
    while (i < lines.length) {
      const l = lines[i].trim();
      if (!l || isSpecial(l)) break;
      para.push(l);
      i++;
    }
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
  }

  // Skipping the cover figure can leave two dividers back-to-back — collapse them.
  const html = out.join("\n").replace(/(<hr class="seo-divider" \/>\n){2,}/g, '<hr class="seo-divider" />\n');
  return { h1, html, faqs };
}

function wordCount(html) {
  return plain(html.replace(/<[^>]+>/g, " ")).split(/\s+/).filter(Boolean)
    .length;
}

function main() {
  fs.mkdirSync(PUBLISH_DIR, { recursive: true });

  const files = fs
    .readdirSync(ARTICLES_DIR)
    .filter((f) => f.endsWith(".md"))
    .sort();

  const summary = [];
  for (const file of files) {
    const prefix = file.replace(/\.md$/, "");
    const config = ARTICLE_CONFIG[prefix];
    if (!config) throw new Error(`No config for ${file}`);

    const raw = fs.readFileSync(path.join(ARTICLES_DIR, file), "utf8");
    const { fm, body } = parseFrontmatter(raw);
    const { h1, html, faqs } = convertBody(body);

    const imageSrc = (body.match(/!\[[^\]]*\]\((\/seo\/articles\/images\/[^)]+)\)/) ||
      [])[1];
    if (!imageSrc) throw new Error(`No cover image in ${file}`);
    const imageFile = path.basename(imageSrc);
    const coverUrl = `${SITE}/images/news/${imageFile}`;

    const title = String(fm.title || h1).replace(/\s*\|\s*DishaPYQ\s*$/i, "");
    const seoTitle = config.seoTitle;
    const seoDesc = config.seoDesc;
    if (seoTitle.length > 60) {
      throw new Error(`seoTitle too long (${seoTitle.length}): ${seoTitle}`);
    }
    if (seoDesc.length > 160) {
      throw new Error(`seoDesc too long (${seoDesc.length}): ${seoDesc}`);
    }

    const now = new Date().toISOString();
    const payload = {
      id: crypto.randomUUID(),
      slug: config.dbSlug,
      title,
      subtitle: null,
      hindi_title: null,
      excerpt: seoDesc,
      content: html,
      blocks: [],
      category: config.category,
      tags: Array.isArray(fm.primary_keywords) ? fm.primary_keywords : [],
      language: "Hindi",
      cover_image_url: coverUrl,
      og_image_url: coverUrl,
      author_name: "DishaPYQ Editorial Team",
      author_bio: null,
      status: "published",
      focus_keyword: config.focus,
      seo_title: seoTitle,
      seo_description: seoDesc,
      seo_keywords: Array.isArray(fm.primary_keywords)
        ? fm.primary_keywords
        : [],
      faqs,
      canonical_url: null,
      published_at: now,
      created_at: now,
      layout_config: {},
      style_variant: "default",
      is_featured: false,
      is_pinned: false,
      views: 0,
    };

    const text = JSON.stringify(payload, null, 2);
    fs.writeFileSync(path.join(PUBLISH_DIR, `${config.dbSlug}.json`), text);

    const leftovers = [
      /\*\*/,
      /^\s*#{1,6}\s/m,
      /!\[[^\]]*\]\(/,
      /\]\(http/,
    ].filter((re) => re.test(html));

    summary.push({
      file,
      slug: config.dbSlug,
      titleChars: title.length,
      seoTitleChars: seoTitle.length,
      descChars: seoDesc.length,
      words: wordCount(html),
      faqs: faqs.length,
      htmlBytes: Buffer.byteLength(html),
      leftovers,
      imageFile,
    });
  }

  fs.writeFileSync(
    path.join(PUBLISH_DIR, "index.json"),
    JSON.stringify({ generatedAt: new Date().toISOString(), articles: summary }, null, 2)
  );

  console.log(
    "slug".padEnd(62),
    "words",
    "faqs",
    "htmlKB",
    "leftover"
  );
  for (const s of summary) {
    console.log(
      s.slug.padEnd(62),
      String(s.words).padStart(5),
      String(s.faqs).padStart(4),
      (s.htmlBytes / 1024).toFixed(1).padStart(6),
      s.leftovers.length ? s.leftovers.map(String).join(",") : "-"
    );
  }
  const totalWords = summary.reduce((a, s) => a + s.words, 0);
  console.log(
    `\n${summary.length} payloads, ${totalWords} words total -> seo/publish/`
  );
}

main();
