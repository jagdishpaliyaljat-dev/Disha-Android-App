-- Repair 3 of the 13 remaining truncated Match-the-Following (सूची-I / सूची-II)
-- questions in public.questions where all pairs are 100% recoverable from the
-- existing explanation + options[correct_answer] mapping.
-- Safe & idempotent: only updates rows where match_table IS NULL.
--
-- The other 10 flagged questions are intentionally NOT guessed because their
-- List-I/List-II items are missing or incomplete in the database:
--   8 empty explanations: f1678135, 1f3082ae, b64bdfba, 9f983439, f071ee90,
--                         a25fd550, 5335c292, 33be2ece
--   2 partial/ambiguous:  bd798025 (missing 4 districts & 4th species),
--                         af7431ab (only 3 pairs named, missing 4th mineral/district)

BEGIN;

-- 1. pyq-q-ddc18fb7 | options[1] = "a-II, b-IV, c-I, d-III"
UPDATE public.questions
SET question_type = 'match_following',
    match_table = '{"leftTitle":"सूची-I (लक्षित लाभार्थी वर्ग)","rightTitle":"सूची-II (राष्ट्रीय कल्याण पहल)","rows":[{"left":"(a) 70 वर्ष और उससे अधिक आयु के वरिष्ठ नागरिक","right":"(I) NAVYA पहल"},{"left":"(b) पारंपरिक कारीगर और शिल्पकार","right":"(II) आयुष्मान वय वंदना योजना"},{"left":"(c) आयु 16-18 वर्ष की किशोरियां","right":"(III) स्टैंड-अप इंडिया योजना"},{"left":"(d) एससी/एसटी और महिला ग्रीनफील्ड उद्यमी","right":"(IV) पीएम-विश्वकर्मा योजना"}]}'::jsonb,
    updated_at = now()
WHERE id = 'pyq-q-ddc18fb7' AND match_table IS NULL;

-- 2. usr-q-custom-topic-1797667343871-gjlqa-2f631ad9 | options[2] = "A-(i), B-(ii), C-(iii), D-(iv)"
UPDATE public.questions
SET question_type = 'match_following',
    match_table = '{"leftTitle":"सूची-I (सोलर पार्क)","rightTitle":"सूची-II (कम्पनी/उपक्रम)","rows":[{"left":"(A) फलौदी - पोखरण","right":"(i) एसेल सौर्य ऊर्जा कम्पनी"},{"left":"(B) फतेहगढ़ फेज़ - Iबी","right":"(ii) अडानी रिन्यूएबल एनर्जी कम्पनी"},{"left":"(C) नोख - जैसलमेर","right":"(iii) आर.एस.डी.सी.एल."},{"left":"(D) पूंगल - बीकानेर","right":"(iv) आर.एस.डी.सी.एल."}]}'::jsonb,
    updated_at = now()
WHERE id = 'usr-q-custom-topic-1797667343871-gjlqa-2f631ad9' AND match_table IS NULL;

-- 3. usr-q-custom-topic-1797687763687-7mmes-9c01f28d | options[2] = "a-III, b-I, c-II"
UPDATE public.questions
SET question_type = 'match_following',
    match_table = '{"leftTitle":"सूची-I (राष्ट्रीय उद्यान / अभयारण्य)","rightTitle":"सूची-II (जिला / विशेषता)","rows":[{"left":"(a) रणथंभौर नेशनल पार्क","right":"(I) भरतपुर (पक्षी अभयारण्य)"},{"left":"(b) केवलादेव घाना पक्षी अभयारण्य","right":"(II) जैसलमेर-बाड़मेर (गोडावण)"},{"left":"(c) डेजर्ट नेशनल पार्क","right":"(III) सवाई माधोपुर (बाघ परियोजना)"}]}'::jsonb,
    updated_at = now()
WHERE id = 'usr-q-custom-topic-1797687763687-7mmes-9c01f28d' AND match_table IS NULL;

COMMIT;
