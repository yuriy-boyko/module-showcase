'use strict';
/**
 * run.sh preview <showcase> [--pages 1-4] [--dpi 60] [--sheet] [--compact]
 *
 * Renders the pages of output/<showcase>/<showcase>-guide.pdf to output/<showcase>/preview/page-NN.png with pdf.js
 * in Chromium (no PDF tools needed on the machine), to check a guide without opening it. --sheet also writes
 * contact-sheet.png with all rendered pages side by side. --compact previews the release PDF (guide --compact).
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const common = require('../lib/common.cjs');

async function main() {
    const args = common.parseArgs(process.argv.slice(2), ['sheet', 'compact']);
    const showcase = common.loadShowcase(args._[0]);
    const pdf = path.join(showcase.outDir, ...(args.compact ? ['release'] : []), `${showcase.name}-guide.pdf`);
    if (!fs.existsSync(pdf)) {
        common.fail(`no guide yet: run "run.sh guide ${showcase.name}" first`);
    }
    const pdfjs = path.join(common.HOME, 'node_modules', 'pdfjs-dist', 'build');
    const outDir = path.join(showcase.outDir, 'preview');
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.mkdirSync(outDir, { recursive: true });
    const scale = Number(args.dpi || 60) / 72;

    const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
    try {
        const page = await browser.newPage();
        const host = path.join(outDir, '_viewer.html');
        fs.writeFileSync(host, '<!doctype html><html><body style="margin:0;background:#fff"><canvas id="c"></canvas></body></html>');
        await page.goto(pathToFileURL(host).href);
        const count = await page.evaluate(async ({ lib, worker, file }) => {
            const pdfjsLib = await import(lib);
            pdfjsLib.GlobalWorkerOptions.workerSrc = worker;
            window.doc = await pdfjsLib.getDocument(file).promise;
            return window.doc.numPages;
        }, {
            lib: pathToFileURL(path.join(pdfjs, 'pdf.mjs')).href,
            worker: pathToFileURL(path.join(pdfjs, 'pdf.worker.mjs')).href,
            file: pathToFileURL(pdf).href,
        });
        let [from, to] = [1, count];
        if (args.pages) {
            [from, to] = String(args.pages).split('-').map(Number);
            to = Math.min(to || from, count);
        }
        const files = [];
        for (let n = from; n <= to; n++) {
            const size = await page.evaluate(async ({ n, scale }) => {
                const p = await window.doc.getPage(n);
                const viewport = p.getViewport({ scale });
                const canvas = document.getElementById('c');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                await p.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
                return { width: viewport.width, height: viewport.height };
            }, { n, scale });
            const file = path.join(outDir, `page-${String(n).padStart(2, '0')}.png`);
            await page.setViewportSize({ width: Math.ceil(size.width), height: Math.ceil(size.height) });
            await page.locator('#c').screenshot({ path: file });
            files.push(file);
        }
        if (args.sheet) {
            const sheet = await browser.newPage({ viewport: { width: 1600, height: 800 } });
            const sheetHtml = path.join(outDir, '_sheet.html');
            fs.writeFileSync(sheetHtml, `<body style="margin:0;background:#9ca3af;display:flex;flex-wrap:wrap;gap:12px;padding:12px;width:1600px">
                ${files.map((f) => `<img src="${path.basename(f)}" style="width:${Math.floor((1600 - 12 * 6) / 5)}px;box-shadow:0 2px 6px rgba(0,0,0,.3)">`).join('')}</body>`);
            await sheet.goto(pathToFileURL(sheetHtml).href);
            await sheet.screenshot({ path: path.join(outDir, 'contact-sheet.png'), fullPage: true });
            fs.rmSync(sheetHtml);
        }
        fs.rmSync(host);
        console.log(`${files.length} of ${count} page(s) in ${path.relative(common.TOOL_DIR, outDir)}`);
    } finally {
        await browser.close();
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
