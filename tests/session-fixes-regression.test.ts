import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const readFile = (relPath: string) =>
  fs.readFileSync(path.resolve(import.meta.dirname, '..', relPath), 'utf8');

describe('DishaPYQ Session Regression Suite (AdMob, Dialogs, SEO, Android)', () => {
  it('AdminAdMobControlSection uses minimal 4-tab UI and cloud save fallback', () => {
    const src = readFile('src/components/admin/AdminAdMobControlSection.tsx');
    expect(src).toContain("'overview'");
    expect(src).toContain("'units'");
    expect(src).toContain("'placements'");
    expect(src).toContain("'limits'");
    expect(src).toContain('syncAdMobConfigToCloud');
    expect(src).not.toContain("triggerHaptic('heavy')");
    expect(src).not.toContain('triggerHaptic("heavy")');
  });

  it('Student-facing and fixed Admin components use zero native alert/confirm/prompt dialogs', () => {
    const filesToCheck = [
      'src/App.tsx',
      'src/components/NotificationsPage.tsx',
      'src/components/analyzer/AnalysesHistoryModal.tsx',
      'src/components/AddQuestionsModal.tsx',
      'src/components/LiveTestsTab.tsx',
      'src/components/ManageExamCategoriesModal.tsx',
      'src/components/ManageLiveTestsModal.tsx',
      'src/components/ManagePYQVaultModal.tsx',
      'src/components/ManageQuestionsDialogs.tsx',
      'src/components/admin/AdminAdMobControlSection.tsx',
      'src/components/admin/AdminMessagesSection.tsx',
      'src/components/admin/AdminNewsSectionV2.tsx',
      'src/components/admin/AutoLinkRulesManagerModal.tsx',
      'src/components/admin/QuestionReportDesk.tsx',
      'src/components/admin/ManageCoachingHierarchyModal.tsx',
      'src/components/admin/McqDuplicateScannerWidget.tsx',
      'src/components/admin/AIApiManagementSection.tsx',
      'src/components/admin/ApiSettingsModal.tsx',
      'src/components/admin/ArticleSEOControlPanel.tsx',
      'src/components/admin/ExcelCsvQuestionImporter.tsx',
      'src/components/admin/SmartArticleImportModal.tsx',
    ];

    const nativeDialogPattern = /\b(?:window\.)?(?:alert|confirm|prompt)\s*\(/;
    for (const file of filesToCheck) {
      const content = readFile(file);
      expect(content, `Native dialog found in ${file}`).not.toMatch(nativeDialogPattern);
    }
  });

  it('AUTO_INTERNAL_LINK_RULES uses canonical kebab-case URLs (/live-tests, /pyq-vault)', () => {
    const src = readFile('src/utils/smartArticleImporter.ts');
    expect(src).toContain('url: "/live-tests"');
    expect(src).toContain('url: "/pyq-vault"');
    expect(src).not.toContain('url: "/live_tests"');
    expect(src).not.toContain('url: "/pyq_vault"');
  });

  it('index.html includes semantic HTML table and FAQ section, and brand-logo.png is optimized (<100 KB)', () => {
    const html = readFile('index.html');
    expect(html).toContain('<table');
    expect(html).toContain('<caption>');
    expect(html).toContain('Frequently Asked Questions');

    const logoStats = fs.statSync(
      path.resolve(import.meta.dirname, '..', 'public/brand-logo.png')
    );
    expect(logoStats.size).toBeLessThan(100 * 1024);
  });

  it('AndroidManifest.xml has production AdMob APPLICATION_ID configured', () => {
    const manifest = readFile('android/app/src/main/AndroidManifest.xml');
    expect(manifest).toContain('ca-app-pub-8710848389757066~5967246078');
    expect(manifest).not.toContain('ca-app-pub-3940256099942544~3347511713');
  });
});
