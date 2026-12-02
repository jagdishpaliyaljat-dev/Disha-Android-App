-- ============================================================================
-- Migration: 20261202_seo_articles_seed.sql
-- Purpose: Publish 5 SEO-optimized Hindi articles with English search keywords
--          for DishaPYQ Website (dishapyq.online/news/:slug) and Android App.
-- ============================================================================

INSERT INTO public.news_articles (
  id,
  slug,
  title,
  subtitle,
  hindi_title,
  excerpt,
  content,
  blocks,
  category,
  tags,
  language,
  author_name,
  status,
  is_featured,
  is_pinned,
  focus_keyword,
  canonical_url,
  seo_title,
  seo_description,
  seo_keywords,
  faqs,
  published_at,
  created_at,
  updated_at
)
VALUES
-- ----------------------------------------------------------------------------
-- ARTICLE 1: Rajasthan CET Previous Year Question Paper with Answers (2026-27)
-- ----------------------------------------------------------------------------
(
  'seo_art_rajasthan_cet_pyq_2026',
  'rajasthan-cet-previous-year-question-paper-answers-bilingual',
  'Rajasthan CET Previous Year Question Paper with Answers (2026–27) | Bilingual PYQ Quiz',
  'RSSB CET 12th Level & Graduation Level परीक्षा के लिए पुराने प्रश्न पत्र, सिलेबस और फ्री ऑनलाइन प्रैक्टिस गाइड',
  'राजस्थान CET Previous Year Question Paper हल सहित (2026–27)',
  'Rajasthan CET Previous Year Question Paper with Answers की तलाश कर रहे हैं? RSSB CET Graduation Level और 12th Level के लिए Bilingual (Hindi & English) PYQ Quiz, पेपर पैटर्न और तैयारी की पूरी रणनीति यहाँ देखें।',
  $html$
<p><strong>Rajasthan CET Previous Year Question Paper with Answers</strong> हर उस अभ्यर्थी के लिए सबसे ज़रूरी स्टडी मटेरियल है जो राजस्थान कर्मचारी चयन बोर्ड (RSSB) की Common Eligibility Test (CET) परीक्षा पास करना चाहता है। चाहे आप <strong>RSSB CET 12th Level (Senior Secondary)</strong> की तैयारी कर रहे हों या <strong>CET Graduation Level</strong> (जनवरी 2027) की, पिछले वर्षों के प्रश्न पत्र (PYQs) हल किए बिना परीक्षा का असली स्तर समझना मुश्किल है।</p>

<h2>Rajasthan CET Exam Pattern &amp; Syllabus Overview (2026–27)</h2>
<p>RSSB द्वारा आयोजित की जाने वाली CET परीक्षा राजस्थान की कई बड़ी भर्तियों जैसे Patwari, LDC, Junior Accountant, Hostel Superintendent, और Police Constable के लिए अनिवार्य पात्रता परीक्षा है।</p>

<table>
  <thead>
    <tr>
      <th>परीक्षा विवरण (Exam Details)</th>
      <th>CET 12th Level (Senior Secondary)</th>
      <th>CET Graduation Level</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>आयोजक संस्था (Conducting Body)</td>
      <td>RSSB (राजस्थान कर्मचारी चयन बोर्ड)</td>
      <td>RSSB (राजस्थान कर्मचारी चयन बोर्ड)</td>
    </tr>
    <tr>
      <td>कुल प्रश्न (Total Questions)</td>
      <td>150 MCQs</td>
      <td>150 MCQs</td>
    </tr>
    <tr>
      <td>कुल अंक (Total Marks)</td>
      <td>300 Marks</td>
      <td>300 Marks</td>
    </tr>
    <tr>
      <td>समय अवधि (Duration)</td>
      <td>3 Hours (180 Minutes)</td>
      <td>3 Hours (180 Minutes)</td>
    </tr>
    <tr>
      <td>भाषा माध्यम (Language)</td>
      <td>Bilingual (Hindi &amp; English)</td>
      <td>Bilingual (Hindi &amp; English)</td>
    </tr>
  </tbody>
</table>

<h2>Rajasthan CET Previous Year Papers क्यों हल करने चाहिए?</h2>
<ul>
  <li><strong>Repeated Questions Pattern:</strong> RSSB अपनी परीक्षाओं में Rajasthan GK (इतिहास, कला-संस्कृति, भूगोल और राजव्यवस्था) के कई कॉन्सेप्ट्स और प्रश्न बार-बार दोहराता है।</li>
  <li><strong>Time Management &amp; Accuracy:</strong> 3 घंटे में 150 प्रश्न हल करने के लिए आपकी स्पीड और एक्यूरेसी मजबूत होनी चाहिए, जो केवल <strong>CET Mock Test in Hindi &amp; English</strong> से आती है।</li>
  <li><strong>5th Option (E) OMR Practice:</strong> राजस्थान की परीक्षाओं में अब 5वां विकल्प (अनुत्तरित प्रश्न) अनिवार्य है। DishaPYQ पर आप असली OMR पैटर्न के साथ अभ्यास कर सकते हैं।</li>
</ul>

<h2>DishaPYQ पर Rajasthan CET PYQ Quiz फ्री में कैसे हल करें?</h2>
<p>Static PDF पढ़ने के बजाय यदि आप <strong>Interactive Bilingual PYQ Quiz</strong> हल करते हैं, तो आपकी याद रखने की क्षमता दोगुनी हो जाती है। <strong>DishaPYQ App और Website (dishapyq.online)</strong> पर आपको मिलते हैं:</p>
<ol>
  <li><strong>Official CET Solved Papers:</strong> Graduation और 12th Level की सभी शिफ्ट के आधिकारिक प्रश्न पत्र।</li>
  <li><strong>Topic-Wise Practice:</strong> Rajasthan History, Geography, General Science, Computer, Reasoning और Maths के अलग-अलग टेस्ट।</li>
  <li><strong>Mistake Revision (Wrong Tab):</strong> जो प्रश्न आपसे गलत होते हैं, वे अपने-आप सेव हो जाते हैं ताकि आप परीक्षा से पहले उनका रिवीजन कर सकें।</li>
</ol>

<p><strong>अभी अभ्यास शुरू करें:</strong> <a href="/exam/cet">Rajasthan CET PYQ Vault खोलें</a> या <a href="/live-tests">Live Mock Tests</a> में अपनी रैंक चेक करें।</p>
$html$,
  $json$[
    {"id":"cet_b1","type":"paragraph","text":"Rajasthan CET Previous Year Question Paper with Answers हर उस अभ्यर्थी के लिए सबसे ज़रूरी स्टडी मटेरियल है जो RSSB CET 12th Level और CET Graduation Level परीक्षा की तैयारी कर रहा है।"},
    {"id":"cet_b2","type":"heading","level":2,"text":"Rajasthan CET Exam Pattern & Syllabus Overview (2026–27)"},
    {"id":"cet_b3","type":"table","tableHeaders":["परीक्षा विवरण","CET 12th Level","CET Graduation Level"],"tableRows":[["आयोजक संस्था","RSSB","RSSB"],["कुल प्रश्न","150 MCQs","150 MCQs"],["कुल अंक","300 Marks","300 Marks"],["समय अवधि","3 Hours","3 Hours"],["माध्यम","Hindi & English","Hindi & English"]]},
    {"id":"cet_b4","type":"heading","level":2,"text":"Rajasthan CET Previous Year Papers हल करने के फायदे"},
    {"id":"cet_b5","type":"list","listType":"unordered","listItems":["Repeated Questions Pattern: RSSB की परीक्षाओं में Rajasthan GK के टॉपिक्स बार-बार पूछे जाते हैं।","5th Option (E) OMR Practice: DishaPYQ पर असली परीक्षा जैसा 5-विकल्प अनुभव।","Bilingual Hindi & English Mode: दोनों भाषाओं में तुरंत स्विच करने की सुविधा।"]},
    {"id":"cet_b6","type":"cta","text":"DishaPYQ पर Rajasthan CET Previous Year Papers अभी हल करें","ctaText":"CET PYQ Quiz शुरू करें","ctaUrl":"/exam/cet"}
  ]$json$::jsonb,
  'Exam Guides',
  ARRAY['Rajasthan CET', 'RSSB CET PYQ', 'CET Previous Year Paper', 'CET Graduation Level', 'Bilingual Quiz'],
  'Both',
  'DishaPYQ Editorial Team',
  'published',
  true,
  true,
  'Rajasthan CET Previous Year Question Paper with Answers',
  'https://dishapyq.online/news/rajasthan-cet-previous-year-question-paper-answers-bilingual',
  'Rajasthan CET Previous Year Question Paper with Answers (2026-27) | DishaPYQ',
  'Rajasthan CET Previous Year Question Paper with Answers (Graduation & 12th Level) हिंदी और इंग्लिश में हल करें। RSSB CET PYQ Quiz और Mock Test DishaPYQ पर उपलब्ध।',
  ARRAY['Rajasthan CET Previous Year Question Paper with Answers', 'RSSB CET Graduation Level PYQ', 'CET 12th Level Solved Paper PDF', 'CET Mock Test Hindi English', 'DishaPYQ CET'],
  $json$[
    {"question":"Rajasthan CET Previous Year Question Paper कहाँ से डाउनलोड और प्रैक्टिस करें?","answer":"आप DishaPYQ Website (dishapyq.online) और DishaPYQ Android App के PYQ Vault सेक्शन में Rajasthan CET के सभी शिफ्ट के प्रश्न पत्र हिंदी और इंग्लिश में फ्री प्रैक्टिस कर सकते हैं।"},
    {"question":"क्या Rajasthan CET में 5th Option (E) लागू होता है?","answer":"हाँ, RSSB की CET परीक्षा में OMR शीट पर 5वां विकल्प (E) दिया जाता है। DishaPYQ पर आप इसी 5th Option OMR मोड में प्रैक्टिस कर सकते हैं।"},
    {"question":"CET Graduation Level 2027 की तैयारी के लिए कितने पुराने पेपर हल करने चाहिए?","answer":"कम से कम पिछले सभी CET शिफ्ट पेपर्स और RSSB के पिछले 5 वर्षों के GK पेपर्स (Patwari, VDO, LDC) जरूर हल करें।"}
  ]$json$::jsonb,
  NOW(),
  NOW(),
  NOW()
),

-- ----------------------------------------------------------------------------
-- ARTICLE 2: RPSC & RSSB Most Repeated Rajasthan GK Questions
-- ----------------------------------------------------------------------------
(
  'seo_art_most_repeated_raj_gk_pyq',
  'rpsc-rssb-most-repeated-rajasthan-gk-questions-pyq',
  'RPSC & RSSB Most Repeated Rajasthan GK Questions (Last 10 Years PYQ Quiz)',
  'राजस्थान इतिहास, भूगोल, कला एवं संस्कृति और राजव्यवस्था के वे टॉपिक्स जहाँ से हर परीक्षा में प्रश्न पूछे जाते हैं',
  'RPSC & RSSB Most Repeated Rajasthan GK Questions (PYQ गाइड)',
  'RPSC RSSB Most Repeated Rajasthan GK Questions की पूरी टॉपिक-वाइज लिस्ट और प्रैक्टिस गाइड। जानें Rajasthan History, Geography और Art & Culture के किन अध्यायों से सबसे ज्यादा PYQs आते हैं।',
  $html$
<p>अगर आप राजस्थान की किसी भी सरकारी भर्ती परीक्षा की तैयारी कर रहे हैं, तो आपने यह ज़रूर देखा होगा कि <strong>RPSC RSSB Most Repeated Rajasthan GK Questions</strong> हर पेपर में निर्णायक भूमिका निभाते हैं। चाहे वह RPSC RAS हो, REET हो, Patwari हो या CET—लगभग 40% से 55% सवाल सीधे या घुमा-फिराकर पिछले 10 वर्षों के <strong>Rajasthan GK Previous Year Questions</strong> के इर्द-गिर्द ही घूमते हैं।</p>

<h2>किन विषयों से सबसे ज्यादा Rajasthan GK PYQ पूछे जाते हैं?</h2>
<p>पिछले वर्षों के RPSC और RSMSSB (RSSB) प्रश्न पत्रों के पैटर्न के अनुसार नीचे दिए गए 4 मुख्य स्तंभ सबसे अधिक स्कोरिंग हैं:</p>

<table>
  <thead>
    <tr>
      <th>विषय (Subject)</th>
      <th>हाई-वेटेज टॉपिक्स (High-Yield Topics)</th>
      <th>प्रैक्टिस लिंक</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Rajasthan History</td>
      <td>मेवाड़ व मारवाड़ राजवंश, 1857 की क्रांति, प्रजामंडल आंदोलन, राजस्थान का एकीकरण</td>
      <td><a href="/topics/rajasthan-history">History PYQs</a></td>
    </tr>
    <tr>
      <td>Rajasthan Art &amp; Culture</td>
      <td>प्रमुख दुर्ग एवं महल, लोक देवता व लोक देवियाँ, मेले एवं त्योहार, चित्रकला व हस्तकला</td>
      <td><a href="/topics/rajasthan-art-culture">Art &amp; Culture PYQs</a></td>
    </tr>
    <tr>
      <td>Rajasthan Geography</td>
      <td>भौतिक प्रदेश, अपवाह तंत्र (नदियाँ व झीलें), जलवायु, खनिज संसाधन, वन एवं वन्यजीव अभयारण्य</td>
      <td><a href="/topics/rajasthan-geography">Geography PYQs</a></td>
    </tr>
    <tr>
      <td>Rajasthan Polity &amp; Economy</td>
      <td>राज्यपाल, मुख्यमंत्री, विधानसभा, पंचायती राज व्यवस्था, राज्य मानवाधिकार आयोग, प्रमुख योजनाएं</td>
      <td><a href="/topics">All Topics</a></td>
    </tr>
  </tbody>
</table>

<h2>Rajasthan GK Previous Year Questions याद रखने की स्मार्ट रणनीति</h2>
<ul>
  <li><strong>Subject-Wise &amp; Topic-Wise Segregation:</strong> एक साथ पूरा पेपर रटने के बजाय हर टॉपिक (जैसे केवल 'राजस्थान के दुर्ग' या '1857 की क्रांति') के सभी PYQs एक साथ हल करें।</li>
  <li><strong>Bilingual Terminology:</strong> कई बार भूगोल और राजव्यवस्था के शब्दों का हिंदी अनुवाद कठिन होता है। <strong>DishaPYQ App</strong> में आप एक क्लिक में प्रश्न को <strong>Hindi और English</strong> दोनों भाषाओं में देख सकते हैं।</li>
  <li><strong>Official Answer Key Verification:</strong> हमेशा बोर्ड (RPSC/RSSB) की फाइनल उत्तर कुंजी से सत्यापित प्रश्न ही पढ़ें ताकि नेगेटिव मार्किंग से बचा जा सके।</li>
</ul>

<h2>DishaPYQ Topic-Wise PYQ Bank का उपयोग कैसे करें?</h2>
<p><strong>DishaPYQ</strong> में हमने RPSC और RSSB के हजारों आधिकारिक प्रश्नों को विषय और अध्याय के अनुसार व्यवस्थित किया है। आप बिना किसी रुकावट के <a href="/topics">Topic-wise MCQ Practice</a> और <a href="/pyq-vault">Official PYQ Vault</a> में जाकर तुरंत प्रैक्टिस शुरू कर सकते हैं।</p>
$html$,
  $json$[
    {"id":"gk_b1","type":"paragraph","text":"RPSC RSSB Most Repeated Rajasthan GK Questions हर प्रतियोगी परीक्षा (RAS, CET, REET, Patwari, Police) में सफलता की कुंजी हैं।"},
    {"id":"gk_b2","type":"heading","level":2,"text":"Rajasthan GK के सबसे ज्यादा पूछे जाने वाले High-Yield Topics"},
    {"id":"gk_b3","type":"table","tableHeaders":["विषय","मुख्य टॉपिक्स"],"tableRows":[["Rajasthan History","1857 की क्रांति, प्रजामंडल, एकीकरण, राजवंश"],["Art & Culture","दुर्ग, लोक देवता, मेले-त्योहार, चित्रकला"],["Geography","भौतिक प्रदेश, नदियाँ, जलवायु, खनिज"],["Polity","राज्यपाल, विधानसभा, पंचायती राज"]]},
    {"id":"gk_b4","type":"heading","level":2,"text":"Topic-Wise PYQ Practice कैसे करें?"},
    {"id":"gk_b5","type":"list","listType":"unordered","listItems":["हर टॉपिक के पिछले 10 वर्षों के सवाल एक साथ हल करें।","Hindi और English दोनों माध्यमों में प्रश्न समझें।","गलत हुए प्रश्नों को Mistake Notebook में रिवाइज करें।"]},
    {"id":"gk_b6","type":"cta","text":"Rajasthan GK Topic-Wise PYQs अभी हल करें","ctaText":"Topic Practice खोलें","ctaUrl":"/topics"}
  ]$json$::jsonb,
  'Rajasthan GK',
  ARRAY['RPSC RSSB PYQ', 'Rajasthan GK MCQ', 'Most Repeated Questions', 'Rajasthan History', 'Rajasthan Geography'],
  'Both',
  'DishaPYQ Editorial Team',
  'published',
  true,
  false,
  'RPSC RSSB Most Repeated Rajasthan GK Questions',
  'https://dishapyq.online/news/rpsc-rssb-most-repeated-rajasthan-gk-questions-pyq',
  'RPSC & RSSB Most Repeated Rajasthan GK Questions (PYQ Quiz) | DishaPYQ',
  'RPSC RSSB Most Repeated Rajasthan GK Questions की टॉपिक-वाइज लिस्ट। Rajasthan History, Geography और Art & Culture के Previous Year Questions हिंदी व इंग्लिश में हल करें।',
  ARRAY['RPSC RSSB Most Repeated Rajasthan GK Questions', 'Rajasthan GK Previous Year Questions MCQ', 'RSSB Old Paper GK Hindi English', 'Rajasthan History Geography PYQ'],
  $json$[
    {"question":"क्या RPSC और RSSB की परीक्षाओं में Rajasthan GK के प्रश्न रिपीट होते हैं?","answer":"हाँ, राजस्थान के इतिहास, कला-संस्कृति और भूगोल से जुड़े कई तथ्य और प्रश्न पैटर्न हर परीक्षा में बार-बार दोहराए जाते हैं।"},
    {"question":"Rajasthan GK PYQs हिंदी और इंग्लिश दोनों में कहाँ प्रैक्टिस करें?","answer":"DishaPYQ Website और App पर सभी Rajasthan GK MCQs और PYQs Bilingual (Hindi & English) फॉर्मेट में उपलब्ध हैं।"}
  ]$json$::jsonb,
  NOW(),
  NOW(),
  NOW()
),

-- ----------------------------------------------------------------------------
-- ARTICLE 3: Best App for RPSC & RSMSSB Previous Year Question Papers
-- ----------------------------------------------------------------------------
(
  'seo_art_best_app_rpsc_rsmssb_pyq',
  'best-app-for-rpsc-rssb-previous-year-question-papers',
  'Best App for RPSC & RSSB Previous Year Question Papers (Hindi & English) – DishaPYQ',
  'क्यों छात्रों के लिए Static PDF से बेहतर है एक Smart Bilingual PYQ Practice App?',
  'RPSC और RSSB Previous Year Question Papers के लिए Best App – DishaPYQ',
  'Best App for RPSC RSMSSB Previous Year Question Paper की खोज कर रहे हैं? जानें DishaPYQ App में Bilingual Hindi & English PYQs, 5th Option OMR टेस्ट और Mistake Revision कैसे आपकी तैयारी को आसान बनाते हैं।',
  $html$
<p>राजस्थान में सरकारी नौकरी की तैयारी करने वाले लाखों छात्र हर रोज़ Google पर सर्च करते हैं — <strong>Best App for RPSC RSMSSB Previous Year Question Paper</strong>। इंटरनेट पर पुरानी PDF फाइलें तो बहुत मिल जाती हैं, लेकिन उनमें न तो आधिकारिक उत्तर कुंजी सही से जुड़ी होती है, न ही टॉपिक-वाइज फिल्टर मिलता है और न ही रियल-टाइम टेस्ट का अनुभव।</p>

<h2>Static PDF बनाम DishaPYQ App: क्या अंतर है?</h2>
<table>
  <thead>
    <tr>
      <th>फीचर (Feature)</th>
      <th>साधारण PDF फाइलें</th>
      <th>DishaPYQ App &amp; Website</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>भाषा माध्यम (Language)</td>
      <td>अधिकतर केवल एक भाषा में</td>
      <td>100% Bilingual (Hindi + English स्विच)</td>
    </tr>
    <tr>
      <td>प्रैक्टिस मोड (Practice Mode)</td>
      <td>कोई टाइमर या स्कोर नहीं</td>
      <td>Timed MCQ Quiz + 5th Option (E) OMR</td>
    </tr>
    <tr>
      <td>टॉपिक फिल्टर (Topic Filter)</td>
      <td>पूरा पेपर स्क्रॉल करना पड़ता है</td>
      <td>Exam-wise, Subject-wise और Topic-wise</td>
    </tr>
    <tr>
      <td>गलत प्रश्नों का रिवीजन</td>
      <td>अलग से नोट करना पड़ता है</td>
      <td>ऑटोमैटिक Wrong Tab / Mistake Revision</td>
    </tr>
  </tbody>
</table>

<h2>DishaPYQ App की 5 सबसे बड़ी खासियतें (Key Features)</h2>
<ol>
  <li><strong>Complete Exam Coverage:</strong> RPSC RAS, REET (Level 1 &amp; 2), RSSB CET (12th &amp; Graduation), Patwari, Police Constable/SI, SSC और UPSC के प्रश्न।</li>
  <li><strong>5th Option (E) OMR Simulation:</strong> राजस्थान की नई परीक्षा नीति के अनुसार 5 विकल्पों और 1/3rd नेगेटिव मार्किंग के साथ लाइव प्रैक्टिस।</li>
  <li><strong>AI Tutor Support:</strong> किसी कठिन प्रश्न का कॉन्सेप्ट समझ न आए, तो तुरंत AI Tutor से हिंदी या इंग्लिश में सरल व्याख्या प्राप्त करें।</li>
  <li><strong>Offline &amp; Lightweight Experience:</strong> कम इंटरनेट में भी तेज़ चलने वाला मोबाइल ऐप और वेब प्लेटफॉर्म (<code>dishapyq.online</code>)।</li>
  <li><strong>Live Mock Tests &amp; Merit Rank:</strong> पूरे राज्य के छात्रों के साथ लाइव टेस्ट देकर अपनी वास्तविक रैंक और एक्यूरेसी जांचें।</li>
</ol>

<h2>आज ही DishaPYQ से अपनी तैयारी शुरू करें</h2>
<p>अगर आप RPSC या RSSB (RSMSSB) की आने वाली परीक्षाओं में अपनी सीट पक्की करना चाहते हैं, तो आज ही <a href="/pyq-vault">DishaPYQ Vault</a> पर जाएं या <a href="/live-tests">Live Mock Test</a> देकर अपनी तैयारी का स्तर परखें।</p>
$html$,
  $json$[
    {"id":"app_b1","type":"paragraph","text":"Best App for RPSC RSMSSB Previous Year Question Paper चुनते समय यह देखना ज़रूरी है कि ऐप में Bilingual Support, Official Answer Key और Topic-wise Practice हो।"},
    {"id":"app_b2","type":"heading","level":2,"text":"Static PDF बनाम DishaPYQ App"},
    {"id":"app_b3","type":"table","tableHeaders":["फीचर","PDF फाइल","DishaPYQ App"],"tableRows":[["भाषा","Single Language","Bilingual (Hindi + English)"],["OMR पैटर्न","नहीं","5th Option (E) OMR Simulation"],["रिवीजन","मैनुअल","ऑटोमैटिक Wrong Tab"],["रैंक","नहीं","All-Rajasthan Live Rank"]]},
    {"id":"app_b4","type":"heading","level":2,"text":"DishaPYQ App की मुख्य विशेषताएं"},
    {"id":"app_b5","type":"list","listType":"ordered","listItems":["RPSC, RSSB, REET, CET, Patwari और SSC के सभी PYQs एक जगह।","1/3rd Negative Marking और 5th Option OMR प्रैक्टिस।","कठिन सवालों के लिए इन-बिल्ट AI Tutor।"]},
    {"id":"app_b6","type":"cta","text":"DishaPYQ पर फ्री प्रैक्टिस शुरू करें","ctaText":"PYQ Vault देखें","ctaUrl":"/pyq-vault"}
  ]$json$::jsonb,
  'App Guide',
  ARRAY['Best PYQ App', 'RPSC RSMSSB App', 'DishaPYQ App', 'Bilingual MCQ App', 'Rajasthan Exam App'],
  'Both',
  'DishaPYQ Editorial Team',
  'published',
  true,
  false,
  'Best App for RPSC RSMSSB Previous Year Question Paper',
  'https://dishapyq.online/news/best-app-for-rpsc-rssb-previous-year-question-papers',
  'Best App for RPSC & RSSB Previous Year Question Papers | DishaPYQ',
  'Best App for RPSC RSMSSB Previous Year Question Paper: DishaPYQ App पर Bilingual (Hindi & English) PYQs, 5th Option OMR टेस्ट और लाइव रैंक के साथ फ्री तैयारी करें।',
  ARRAY['Best App for RPSC RSMSSB Previous Year Question Paper', 'Rajasthan Exam PYQ Practice App', 'Bilingual MCQ Quiz App', 'DishaPYQ App'],
  $json$[
    {"question":"RPSC और RSMSSB के पिछले वर्षों के पेपर प्रैक्टिस करने के लिए सबसे अच्छा ऐप कौन सा है?","answer":"DishaPYQ App विशेष रूप से RPSC, RSSB (RSMSSB), CET, REET और Patwari परीक्षाओं के Bilingual PYQs और 5th Option OMR प्रैक्टिस के लिए बनाया गया है।"},
    {"question":"क्या DishaPYQ वेबसाइट और ऐप दोनों पर उपलब्ध है?","answer":"हाँ, आप इसे dishapyq.online वेबसाइट और Android मोबाइल ऐप दोनों पर इस्तेमाल कर सकते हैं।"}
  ]$json$::jsonb,
  NOW(),
  NOW(),
  NOW()
),

-- ----------------------------------------------------------------------------
-- ARTICLE 4: REET Previous Year Question Paper (Level 1 & 2) Solved MCQ
-- ----------------------------------------------------------------------------
(
  'seo_art_reet_pyq_level_1_2',
  'reet-previous-year-question-paper-level-1-2-solved-mcq',
  'REET Previous Year Question Paper (Level 1 & 2) Solved MCQ & Subject-Wise Analysis',
  'REET Level 1, Level 2 और REET Mains (3rd Grade Teacher) परीक्षा के लिए पुराने प्रश्न पत्र और विषयवार तैयारी रणनीति',
  'REET Previous Year Question Paper (Level 1 & 2) हल सहित प्रैक्टिस गाइड',
  'REET Previous Year Question Paper Level 1 and 2 की तैयारी के लिए विषयवार पैटर्न, Child Development & Pedagogy (CDP), Hindi, English और Rajasthan GK PYQ प्रैक्टिस गाइड यहाँ पढ़ें।',
  $html$
<p>राजस्थान में शिक्षक बनने का सपना देखने वाले हर अभ्यर्थी के लिए <strong>REET Previous Year Question Paper Level 1 and 2</strong> सफलता की पहली सीढ़ी है। चाहे आप प्राथमिक शिक्षक (Level 1: कक्षा 1 से 5) की तैयारी कर रहे हों या उच्च प्राथमिक (Level 2: कक्षा 6 से 8) व <strong>REET Mains (3rd Grade Teacher)</strong> की, पुराने पेपर्स हल करने से आपको प्रश्नों की कठिनाई और सिलेबस की गहराई का सटीक अंदाज़ा मिलता है।</p>

<h2>REET Level 1 &amp; Level 2 Exam Structure</h2>
<table>
  <thead>
    <tr>
      <th>खंड (Section)</th>
      <th>REET Level 1 (प्रश्नों की संख्या)</th>
      <th>REET Level 2 (प्रश्नों की संख्या)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>बाल विकास एवं शिक्षाशास्त्र (Child Development &amp; Pedagogy)</td>
      <td>30 Questions (30 Marks)</td>
      <td>30 Questions (30 Marks)</td>
    </tr>
    <tr>
      <td>भाषा-I (Hindi / English / Sanskrit आदि)</td>
      <td>30 Questions (30 Marks)</td>
      <td>30 Questions (30 Marks)</td>
    </tr>
    <tr>
      <td>भाषा-II (Hindi / English / Sanskrit आदि)</td>
      <td>30 Questions (30 Marks)</td>
      <td>30 Questions (30 Marks)</td>
    </tr>
    <tr>
      <td>गणित एवं पर्यावरण अध्ययन (Level 1) / Maths-Science या SST (Level 2)</td>
      <td>60 Questions (60 Marks)</td>
      <td>60 Questions (60 Marks)</td>
    </tr>
    <tr>
      <td><strong>कुल योग (Total)</strong></td>
      <td><strong>150 Questions (150 Marks)</strong></td>
      <td><strong>150 Questions (150 Marks)</strong></td>
    </tr>
  </tbody>
</table>

<h2>REET PYQs से तैयारी करने के 3 ज़रूरी नियम</h2>
<ul>
  <li><strong>CDP (शिक्षा मनोविज्ञान) के सिद्धांतों पर पकड़:</strong> पियाजे, वाइगोत्सकी, कोहलबर्ग और NCF/NEP से जुड़े प्रश्न हर बार घुमाकर पूछे जाते हैं। पुराने पेपर्स से इनकी भाषा समझें।</li>
  <li><strong>REET Mains के लिए Rajasthan GK:</strong> पात्रता परीक्षा के बाद मुख्य परीक्षा (RSSB 3rd Grade) में राजस्थान का भूगोल, इतिहास और शैक्षिक परिदृश्य बहुत महत्वपूर्ण होता है।</li>
  <li><strong>Timed Practice:</strong> 150 मिनट में 150 प्रश्न बिना किसी गलती के हल करने के लिए ऑनलाइन क्विज़ मोड में अभ्यास करें।</li>
</ul>

<p><strong>DishaPYQ पर प्रैक्टिस करें:</strong> <a href="/exam/reet">REET Previous Year Questions &amp; Mock Tests</a> सेक्शन में जाकर आप Level 1 और Level 2 के लिए तुरंत ऑनलाइन टेस्ट दे सकते हैं।</p>
$html$,
  $json$[
    {"id":"reet_b1","type":"paragraph","text":"REET Previous Year Question Paper Level 1 and 2 हल करना शिक्षक पात्रता और REET Mains परीक्षा में उच्च अंक लाने का सबसे भरोसेमंद तरीका है।"},
    {"id":"reet_b2","type":"heading","level":2,"text":"REET Level 1 & Level 2 परीक्षा पैटर्न"},
    {"id":"reet_b3","type":"table","tableHeaders":["विषय","Level 1","Level 2"],"tableRows":[["CDP (बाल विकास)","30 प्रश्न","30 प्रश्न"],["भाषा-I","30 प्रश्न","30 प्रश्न"],["भाषा-II","30 प्रश्न","30 प्रश्न"],["Maths & EVS / SST-Science","60 प्रश्न","60 प्रश्न"]]},
    {"id":"reet_b4","type":"heading","level":2,"text":"REET Mains और पात्रता परीक्षा की रणनीति"},
    {"id":"reet_b5","type":"list","listType":"unordered","listItems":["CDP के मनोवैज्ञानिक सिद्धांतों के PYQs अलग से हल करें।","REET Mains के लिए Rajasthan GK और शैक्षिक परिदृश्य मजबूत करें।","DishaPYQ पर 150 प्रश्नों का फुल मॉक टेस्ट दें।"]},
    {"id":"reet_b6","type":"cta","text":"REET Level 1 & 2 PYQs अभी हल करें","ctaText":"REET PYQ पोर्टल खोलें","ctaUrl":"/exam/reet"}
  ]$json$::jsonb,
  'Exam Guides',
  ARRAY['REET PYQ', 'REET Level 1', 'REET Level 2', 'REET Mains', 'Teacher Exam'],
  'Both',
  'DishaPYQ Editorial Team',
  'published',
  false,
  false,
  'REET Previous Year Question Paper Level 1 and 2',
  'https://dishapyq.online/news/reet-previous-year-question-paper-level-1-2-solved-mcq',
  'REET Previous Year Question Paper Level 1 & 2 Solved MCQ | DishaPYQ',
  'REET Previous Year Question Paper Level 1 and 2 हिंदी व इंग्लिश में हल करें। REET Mains PYQ Quiz, CDP व Rajasthan GK प्रैक्टिस सेट DishaPYQ पर।',
  ARRAY['REET Previous Year Question Paper Level 1 and 2', 'REET Mains PYQ Quiz', 'REET Solved Paper Hindi English', 'REET CDP PYQ'],
  $json$[
    {"question":"REET Level 1 और Level 2 में कितने प्रश्न आते हैं?","answer":"दोनों स्तरों में कुल 150 बहुविकल्पीय प्रश्न (150 अंक) पूछे जाते हैं, जिनके लिए 2 घंटे 30 मिनट का समय मिलता है।"},
    {"question":"REET के पुराने पेपर ऑनलाइन क्विज़ के रूप में कहाँ मिलेंगे?","answer":"DishaPYQ के /exam/reet सेक्शन में आप REET के पिछले वर्षों के प्रश्न और विषय-वार टेस्ट हल कर सकते हैं।"}
  ]$json$::jsonb,
  NOW(),
  NOW(),
  NOW()
),

-- ----------------------------------------------------------------------------
-- ARTICLE 5: RPSC RAS Prelims Previous Year Papers (2013-2026)
-- ----------------------------------------------------------------------------
(
  'seo_art_rpsc_ras_prelims_pyq',
  'rpsc-ras-prelims-previous-year-papers-subject-weightage',
  'RPSC RAS Prelims Previous Year Papers (2013–2026): Subject-Wise Weightage & Practice',
  'RAS प्रारंभिक परीक्षा में 5th Option, नेगेटिव मार्किंग और विषयवार वेटेज को समझने की संपूर्ण गाइड',
  'RPSC RAS Prelims Previous Year Papers: Subject-Wise Weightage और तैयारी गाइड',
  'RPSC RAS Prelims Previous Year Papers की मदद से जानें किस विषय से कितने प्रश्न आते हैं। RAS Prelims Subject-Wise Weightage, 1/3rd Negative Marking रणनीति और DishaPYQ पर फ्री प्रैक्टिस की जानकारी।',
  $html$
<p>राजस्थान प्रशासनिक सेवा (RAS) की तैयारी करने वाले हर गंभीर अभ्यर्थी की मेज़ पर सबसे पहले <strong>RPSC RAS Prelims Previous Year Papers</strong> होने चाहिए। RPSC द्वारा आयोजित RAS प्रारंभिक परीक्षा में कुल 150 प्रश्न (200 अंक) पूछे जाते हैं, जिनमें <strong>1/3rd Negative Marking</strong> और <strong>5th Option (E)</strong> का नियम लागू होता है।</p>

<h2>RPSC RAS Prelims Exam Pattern (एक नज़र में)</h2>
<ul>
  <li><strong>कुल प्रश्न:</strong> 150 Objective MCQs</li>
  <li><strong>कुल अंक:</strong> 200 Marks</li>
  <li><strong>समय अवधि:</strong> 3 Hours</li>
  <li><strong>Negative Marking:</strong> प्रत्येक गलत उत्तर पर 1/3 अंक की कटौती</li>
  <li><strong>माध्यम:</strong> Bilingual (Hindi &amp; English)</li>
</ul>

<h2>RAS Prelims Subject-Wise Priority (किन विषयों पर ज्यादा फोकस करें?)</h2>
<table>
  <thead>
    <tr>
      <th>विषय (Subject)</th>
      <th>प्रमुख फोकस क्षेत्र (Focus Areas)</th>
      <th>प्रैक्टिस सेक्शन</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Rajasthan GK (History, Culture, Geo, Polity)</td>
      <td>आर्थिक समीक्षा (Economic Survey), बजट, राजवंश, भूगोल और राज्य प्रशासन</td>
      <td><a href="/exam/ras">RAS PYQ Vault</a></td>
    </tr>
    <tr>
      <td>Indian Polity &amp; Economy</td>
      <td>संविधान संशोधन, मूल अधिकार, संसद, RBI, नीति आयोग और राष्ट्रीय योजनाएं</td>
      <td><a href="/topics">Topic Practice</a></td>
    </tr>
    <tr>
      <td>Science &amp; Technology</td>
      <td>रक्षा एवं अंतरिक्ष प्रौद्योगिकी, जैव प्रौद्योगिकी, दैनिक विज्ञान</td>
      <td><a href="/topics">Science PYQs</a></td>
    </tr>
    <tr>
      <td>Reasoning, Maths &amp; Current Affairs</td>
      <td>डेटा इंटरप्रिटेशन, लॉजिकल रीजनिंग और राष्ट्रीय-अंतरराष्ट्रीय समसामयिकी</td>
      <td><a href="/live-tests">Live Mock Tests</a></td>
    </tr>
  </tbody>
</table>

<h2>RAS Prelims में 5th Option (E) और Negative Marking से कैसे बचें?</h2>
<p>RAS Prelims में अक्सर छात्र केवल 4 विकल्पों की आदत के कारण नेगेटिव मार्किंग का शिकार हो जाते हैं। <strong>DishaPYQ App</strong> पर मौजूद <strong>5th Option OMR Simulator</strong> आपको बिल्कुल वास्तविक परीक्षा हॉल जैसा अनुभव देता है—जहाँ आप यह सीखते हैं कि कब प्रश्न को <em>Skip (Option E)</em> करना है और कब जोखिम लेना है।</p>

<p><strong>अभी प्रैक्टिस शुरू करें:</strong> <a href="/exam/ras">RPSC RAS Prelims PYQ Papers</a> हल करें और अपनी राज्य-स्तरीय रैंक देखें।</p>
$html$,
  $json$[
    {"id":"ras_b1","type":"paragraph","text":"RPSC RAS Prelims Previous Year Papers का विश्लेषण करके आप आसानी से समझ सकते हैं कि किन विषयों से सबसे अधिक और स्कोरिंग प्रश्न पूछे जाते हैं।"},
    {"id":"ras_b2","type":"heading","level":2,"text":"RPSC RAS Prelims परीक्षा पैटर्न"},
    {"id":"ras_b3","type":"list","listType":"unordered","listItems":["कुल 150 प्रश्न और 200 अंक (3 घंटे समय)।","प्रत्येक गलत उत्तर पर 1/3rd Negative Marking।","OMR में 5th Option (E) अनिवार्य।"]},
    {"id":"ras_b4","type":"heading","level":2,"text":"RAS Prelims Subject-Wise फोकस एरिया"},
    {"id":"ras_b5","type":"table","tableHeaders":["विषय","मुख्य फोकस"],"tableRows":[["Rajasthan GK & Economic Survey","बजट, आर्थिक समीक्षा, इतिहास, भूगोल"],["Indian Polity & Economy","संविधान, संसद, मौद्रिक नीति"],["Science & Tech","अंतरिक्ष, रक्षा, जैव प्रौद्योगिकी"],["Maths, Reasoning & Current Affairs","DI, लॉजिकल रीजनिंग, करंट अफेयर्स"]]},
    {"id":"ras_b6","type":"cta","text":"RPSC RAS Prelims PYQs 5th Option OMR के साथ हल करें","ctaText":"RAS PYQ Vault खोलें","ctaUrl":"/exam/ras"}
  ]$json$::jsonb,
  'RAS Strategy',
  ARRAY['RPSC RAS Prelims', 'RAS Previous Year Paper', 'RAS Weightage', '5th Option OMR', 'RAS Mock Test'],
  'Both',
  'DishaPYQ Editorial Team',
  'published',
  true,
  false,
  'RPSC RAS Prelims Previous Year Papers',
  'https://dishapyq.online/news/rpsc-ras-prelims-previous-year-papers-subject-weightage',
  'RPSC RAS Prelims Previous Year Papers & Subject Weightage | DishaPYQ',
  'RPSC RAS Prelims Previous Year Papers (2013–2026) हिंदी व इंग्लिश में हल करें। RAS Prelims Subject-Wise Weightage, 5th Option OMR और Mock Test DishaPYQ पर।',
  ARRAY['RPSC RAS Prelims Previous Year Papers', 'RAS Prelims Subject Wise Weightage', 'RPSC RAS Solved Questions Hindi', 'RAS Mock Test'],
  $json$[
    {"question":"RPSC RAS Prelims में नेगेटिव मार्किंग कितनी होती है?","answer":"RAS प्रारंभिक परीक्षा में प्रत्येक गलत उत्तर के लिए 1/3 अंक (one-third negative marking) काटा जाता है।"},
    {"question":"RAS Prelims के पुराने पेपर 5th Option OMR मोड में कहाँ हल करें?","answer":"DishaPYQ Website (/exam/ras) और DishaPYQ Android App पर आप आधिकारिक RAS Prelims PYQs 5th Option OMR मोड में प्रैक्टिस कर सकते हैं।"}
  ]$json$::jsonb,
  NOW(),
  NOW(),
  NOW()
)

ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  subtitle = EXCLUDED.subtitle,
  hindi_title = EXCLUDED.hindi_title,
  excerpt = EXCLUDED.excerpt,
  content = EXCLUDED.content,
  blocks = EXCLUDED.blocks,
  category = EXCLUDED.category,
  tags = EXCLUDED.tags,
  language = EXCLUDED.language,
  author_name = EXCLUDED.author_name,
  status = EXCLUDED.status,
  is_featured = EXCLUDED.is_featured,
  is_pinned = EXCLUDED.is_pinned,
  focus_keyword = EXCLUDED.focus_keyword,
  canonical_url = EXCLUDED.canonical_url,
  seo_title = EXCLUDED.seo_title,
  seo_description = EXCLUDED.seo_description,
  seo_keywords = EXCLUDED.seo_keywords,
  faqs = EXCLUDED.faqs,
  published_at = COALESCE(public.news_articles.published_at, EXCLUDED.published_at),
  updated_at = NOW();
