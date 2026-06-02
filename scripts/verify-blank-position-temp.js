const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1800 } });
  await page.goto('http://127.0.0.1:5500', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.emulateMedia({ media: 'print' });
  await page.waitForFunction(() => window.__rectoReportReady === true, undefined, { timeout: 180000 });

  const out = await page.evaluate(() => {
    const visible = Array.from(document.querySelectorAll('section.page')).filter(p => getComputedStyle(p).display !== 'none');
    const firstFive = visible.slice(0, 5).map((p, i) => ({
      displayIndex: i + 1,
      physicalIndex: Number(p.dataset.physicalPageIndex || i + 1),
      spreadSide: p.dataset.spreadSide || null,
      id: p.id || null,
      isBlank: p.classList.contains('recto-blank-page'),
      blankText: p.querySelector('.recto-blank-note')?.textContent?.trim() || null,
      ariaLabel: p.getAttribute('aria-label') || null,
      title: p.dataset.entryTitle || null,
    }));
    return {
      firstFive,
      report: window.__rectoParityReport || null,
    };
  });

  const report = out.report || {};
  const totals = report.totals || {};
  const rootCause = report.rootCauseAnalysis || {};

  console.log('Recto placement verification (spread-based)');
  console.log(`Total recipes checked: ${totals.recipesChecked ?? 0}`);
  console.log(`Total dividers checked: ${totals.dividersChecked ?? 0}`);
  console.log(`Recipes failing recto requirements: ${totals.recipesFailing ?? 0}`);
  console.log(`Dividers failing recto requirements: ${totals.dividersFailing ?? 0}`);
  console.log(`Total blank pages inserted: ${totals.totalBlankPagesInserted ?? 0}`);
  console.log(`Remaining failures: ${totals.remainingFailures ?? 0}`);

  console.log('Book layout model');
  console.log(`includeFrontCoverSpacer: ${Boolean(report.bookLayout?.includeFrontCoverSpacer)}`);
  console.log(`renderFrontCoverSpacer: ${Boolean(report.bookLayout?.renderFrontCoverSpacer)}`);

  console.log('Cover + spacer + first 10 interior pages');
  for (const item of report.layoutModel || []) {
    const label = item.type === 'cover'
      ? 'Cover'
      : item.type === 'front-cover-spacer'
        ? 'Front Cover Spacer'
        : `Interior: ${item.title}`;
    const renderHint = item.rendered ? 'rendered' : 'model-only';
    console.log(`${label}`);
    console.log(`Rendered Page Index: ${item.renderedPageIndex ?? 'n/a'} (${renderHint})`);
    console.log(`Physical Page Index: ${item.physicalPageIndex ?? 'n/a'}`);
    console.log(`Physical Side: ${item.physicalSpreadSide ?? 'n/a'}`);
  }

  console.log('Root cause analysis');
  console.log(`incorrectParityOrigin: ${Boolean(rootCause.incorrectParityOrigin)}`);
  console.log(`incorrectRectoDetection: ${Boolean(rootCause.incorrectRectoDetection)}`);
  console.log(`incorrectBlankPageInsertion: ${Boolean(rootCause.incorrectBlankPageInsertion)}`);
  console.log(`coverInteriorOffsetAssumptions: ${Boolean(rootCause.coverInteriorOffsetAssumptions)}`);
  console.log(`spreadPositionCalculationErrors: ${Boolean(rootCause.spreadPositionCalculationErrors)}`);

  console.log('--- Recipes ---');
  for (const item of report.recipes || []) {
    console.log(`Recipe: ${item.title}`);
    console.log(`Rendered Page Index: ${item.renderedPageIndex}`);
    console.log(`Physical Side: ${item.physicalSpreadSide}`);
    console.log(`Result: ${item.result}`);
  }

  console.log('--- Dividers ---');
  for (const item of report.dividers || []) {
    console.log(`Divider: ${item.title}`);
    console.log(`Rendered Page Index: ${item.renderedPageIndex}`);
    console.log(`Physical Side: ${item.physicalSpreadSide}`);
    console.log(`Result: ${item.result}`);
  }

  console.log('--- Raw JSON ---');
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})();
