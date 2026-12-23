# DishaPYQ — Incremental Refactor Roadmap (Monolithic Files)

रिपॉज़िटरी की **6 सबसे बड़ी फ़ाइलें** मिलकर **`26,070` lines** बनाती हैं। इन्हें एक साथ (big-bang) तोड़ना `coreAppAndQuiz` लॉक्ड ग्रुप के लिए अत्यधिक जोखिमभरा है। नीचे सुरक्षित **1-file-per-PR** रणनीति दी गई है।

## सिद्धांत (Guardrails)

1. **हर PR में केवल 1 फ़ाइल** का विभाजन करें।
2. **Barrel Re-export** बनाए रखें ताकि बाहर के किसी भी caller/import को बदलना न पड़े (zero breaking change)।
3. हर PR से पहले और बाद ये गेट्स अनिवार्य हैं:
   - `pnpm run lint:all` (`tsc`, `lint:js`, `lint:ts`, `lint:strict`)
   - संबंधित Vitest सूट्स
   - `pnpm run build`
   - `node scripts/code_lock.mjs seal --unlock-group coreAppAndQuiz ...` व `node scripts/code_lock.mjs verify`
4. जिस मॉड्यूल से `any` हटाया जाए, उसे साथ ही `tsconfig.strict.json` के ratchet scope में जोड़ दें।

---

## प्रस्तावित क्रम (Extraction Order)

| क्रम | फ़ाइल | लाइन्स | Exports | `any` | क्यों पहले / लक्षित मॉड्यूल संरचना |
|---:|---|---:|---:|---:|---|
| 1 | `src/utils/supabaseSyncService.ts` | `4,059` | `60` | `113` | शुद्ध सेवा लेयर (UI नहीं), सबसे ज़्यादा `any` और स्पष्ट डोमेन सीमाएँ:<br/>• `src/utils/sync/types.ts`<br/>• `src/utils/sync/curriculumSync.ts`<br/>• `src/utils/sync/questionsSync.ts`<br/>• `src/utils/sync/attemptsSync.ts`<br/>• `supabaseSyncService.ts` → thin barrel re-export |
| 2 | `src/utils/questionsStorage.ts` | `3,545` | `56` | `70` | IndexedDB व R2 लॉजिक का स्पष्ट पृथक्करण:<br/>• `src/utils/storage/idbStore.ts`<br/>• `src/utils/storage/r2Hydration.ts`<br/>• `src/utils/storage/questionQueries.ts`<br/>• `src/utils/storage/mutations.ts` |
| 3 | `src/components/AIImportModal.tsx` | `4,096` | `1` | `42` | **पहले** P1 से पकड़े गए `117` `react-hooks/rules-of-hooks` (early `if (!isOpen) return null;`) ठीक करें और `eslint.config.js` का ओवरराइड हटाएँ। फिर बाँटें:<br/>• `aiImport/useAIImportState.ts`<br/>• `aiImport/ParserStep.tsx`<br/>• `aiImport/PreviewStep.tsx`<br/>• `aiImport/CommitBar.tsx` |
| 4 | `src/components/AddQuestionsModal.tsx` | `4,373` | `3` | `29` | • `addQuestions/useQuestionForm.ts`<br/>• `addQuestions/ManualEntryForm.tsx`<br/>• `addQuestions/BulkPastePanel.tsx`<br/>• `addQuestions/ValidationSummary.tsx` |
| 5 | `src/components/MCQSessionModal.tsx` | `4,441` | `1` | — | • `mcqSession/useSessionTimerAndBack.ts`<br/>• `mcqSession/QuestionCard.tsx`<br/>• `mcqSession/PaletteDrawer.tsx`<br/>• `mcqSession/ResultSummary.tsx` |
| 6 | `src/App.tsx` | `5,556` | `1` | `54` | • `hooks/useSubscriptionSync.ts`<br/>• `hooks/useDeepLinksAndPush.ts`<br/>• `hooks/useAdminServerGate.ts`<br/>• `App.tsx` → clean route & modal shell |

---

## संबंधित Pre-existing Hooks Backlog (`eslint.config.js`)

इन `4` छोटी फ़ाइलों को भी अलग छोटे PR में ठीक करके `eslint.config.js` से अस्थायी `rules-of-hooks: 'warn'` ओवरराइड पूरी तरह हटाएँ:
- `src/components/QuestionTable.tsx` (`2` warnings)
- `src/components/admin/AdminThemeToggle.tsx` (`1` warning)
- `src/components/news/ArticleTable.tsx` (`4` warnings)
- `src/components/payment/PremiumUpgradeModal.tsx` (`2` warnings)

साथ ही `pnpm run type:debt` में अभी सिर्फ़ **`35` `strictNullChecks` एरर्स** शेष हैं — इन्हें ठीक करके `tsconfig.json` में `strictNullChecks: true` चालू किया जा सकता है।
