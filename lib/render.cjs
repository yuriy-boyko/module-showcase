'use strict';
/**
 * Renders a template page to PNG. A template page is an HTML file with a global function render(data) that builds
 * the picture; the renderer opens the file, adds the shared styles (the Inter font, _shared/base.css), calls render()
 * and waits for fonts and images before the screenshot.
 */
const fs = require('fs');
const path = require('path');
const { TOOL_DIR, fontCss, fail } = require('./common.cjs');

async function renderTemplate(browser, { template, kind, data, file, scale }) {
    const page = template.kinds && template.kinds[kind];
    if (!page) {
        fail(`template "${template.name}" has no "${kind}" page`);
    }
    const { width, height } = template.size;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale || 2 });
    const tab = await context.newPage();
    const errors = [];
    tab.on('pageerror', (error) => errors.push(error.message));
    tab.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    try {
        await tab.goto(`file://${path.join(template.dir, page)}`);
        await tab.addStyleTag({ content: fontCss() });
        const shared = path.join(TOOL_DIR, 'templates', '_shared', 'base.css');
        if (fs.existsSync(shared)) {
            await tab.addStyleTag({ path: shared });
        }
        const hasRender = await tab.evaluate(() => typeof window.render === 'function');
        if (!hasRender) {
            fail(`${template.name}/${page} defines no render(data) function`);
        }
        await tab.evaluate(async (d) => window.render(d), data);
        await tab.evaluate(async () => {
            await document.fonts.ready;
            await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
        });
        if (errors.length) {
            fail(`${template.name}/${page}: ${errors.join('; ')}`);
        }
        fs.mkdirSync(path.dirname(file), { recursive: true });
        await tab.screenshot({ path: file, animations: 'disabled' });
    } finally {
        await context.close();
    }
}

module.exports = { renderTemplate };
