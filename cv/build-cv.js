// Renders cv/cv.html to assets/cv_daniel_hanak.pdf (A4, one page).
// Usage: npm run cv
// Fails loudly if the content overflows onto a second page, so the CV can
// never silently grow past one page after an edit.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('@playwright/test');

const SOURCE = path.join(__dirname, 'cv.html');
const OUTPUT = path.join(__dirname, '..', 'assets', 'cv_daniel_hanak.pdf');

(async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await page.emulateMedia({ media: 'print' });
        await page.goto(pathToFileURL(SOURCE).href, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);

        // The fixed-height A4 sheet must contain the whole document; report how
        // far each column's content reaches so overflow is easy to fix
        const fit = await page.evaluate(() => {
            const sheet = document.querySelector('.page').getBoundingClientRect().height;
            const reach = (sel) => {
                const col = document.querySelector(sel);
                return Math.round(col.lastElementChild.getBoundingClientRect().bottom +
                    parseFloat(getComputedStyle(col).paddingBottom));
            };
            return {
                sheet: Math.round(sheet),
                document: document.documentElement.scrollHeight,
                main: reach('.main-col'),
                side: reach('.side-col'),
            };
        });
        if (Math.max(fit.document, fit.main, fit.side) > fit.sheet + 1) {
            throw new Error('CV content overflows the A4 sheet (px): ' + JSON.stringify(fit));
        }
        console.log(`Spare space (px): main ${fit.sheet - fit.main}, sidebar ${fit.sheet - fit.side}`);

        const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true });
        const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
        if (pages !== 1) {
            throw new Error(`Expected a one-page PDF, got ${pages} pages`);
        }

        fs.writeFileSync(OUTPUT, pdf);
        console.log(`CV written to ${path.relative(process.cwd(), OUTPUT)} (${(pdf.length / 1024).toFixed(0)} KB, 1 page)`);
    } finally {
        await browser.close();
    }
})().catch((err) => {
    console.error(err.message);
    process.exit(1);
});
