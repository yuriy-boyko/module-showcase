'use strict';
/**
 * Takes a screenshot of the test store as a showcase "capture" describes it:
 *
 *   {
 *     "url": "/some-page",                relative to SHOWCASE_BASE_URL (or "base"), or absolute
 *     "base": "${STORE2_BASE_URL}",       another store host (optional)
 *     "admin": true,                      sign in to the admin first (SHOWCASE_ADMIN_* in local.env)
 *     "viewport": {"width": 1280, "height": 900},
 *     "scale": 2,                         device pixel ratio (sharp images)
 *     "steps": [ ... ],                   see runStep()
 *     "selector": ".mwe-banner", "nth": 0, capture this element (default: the viewport)
 *     "padding": 24,                      space around the element (page background)
 *     "maxHeight": 900,                   cut the capture at this height (CSS pixels)
 *     "hide": [".cookie-notice"],         hidden before the capture
 *     "css": "...",                       extra CSS for the capture
 *     "wait": 500                         milliseconds to wait before the capture
 *   }
 */
const fs = require('fs');
const path = require('path');
const { HOME, fail } = require('./common.cjs');

const AUTH_FILE = path.join(HOME, '.auth', 'admin.json');

function baseUrl(spec) {
    const base = spec.base || process.env.SHOWCASE_BASE_URL;
    if (!base) {
        fail('set SHOWCASE_BASE_URL in local.env');
    }
    return base.replace(/\/$/, '');
}

function absolute(url, spec) {
    if (/^https?:\/\//.test(url)) return url;
    if (url.startsWith('admin:')) {
        return `${baseUrl(spec)}/${process.env.SHOWCASE_ADMIN_PATH || 'admin'}/${url.slice(6).replace(/^\//, '')}`;
    }
    return baseUrl(spec) + (url.startsWith('/') ? url : `/${url}`);
}

/** Signs the admin in once per run and keeps the session in SHOWCASE_HOME/.auth/admin.json */
async function adminState(browser, spec) {
    if (adminState.done) return AUTH_FILE;
    const user = process.env.SHOWCASE_ADMIN_USER;
    const password = process.env.SHOWCASE_ADMIN_PASSWORD;
    if (!user || !password) {
        fail('this capture needs the admin: set SHOWCASE_ADMIN_USER and SHOWCASE_ADMIN_PASSWORD in local.env');
    }
    fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });
    const context = await browser.newContext({ ignoreHTTPSErrors: true });
    const page = await context.newPage();
    await page.goto(absolute('admin:', spec));
    if (await page.locator('#username').count()) {
        await page.locator('#username').fill(user);
        await page.locator('#login').fill(password);
        await page.locator('.action-login').click();
        await page.waitForURL(/dashboard/, { timeout: 60_000 });
    }
    await context.storageState({ path: AUTH_FILE });
    await context.close();
    adminState.done = true;
    return AUTH_FILE;
}

async function settle(page) {
    await page.waitForLoadState('load');
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
}

/**
 * Steps, run in order:
 *   {"goto": "/path"}                      ("admin:" prefix for admin paths, e.g. "admin:" for the dashboard)
 *   {"follow": "a[href*='/cms/page/']", "replace": ["page_id/\\d+", "page_id/${pageId}"]}
 *                                          open the href of the first matching element (admin URLs carry a secret key,
 *                                          so take them from links), optionally changed by a regular expression
 *   {"click": "selector", "nth": 0, "unlessVisible": "selector"}
 *   {"hover": "selector", "nth": 0}           move the mouse over it (toolbars that appear on hover); elements
 *                                          covered by an overlay are hovered anyway
 *   {"waitFor": "selector", "state": "visible", "timeout": 60000}
 *   {"scrollTo": "selector", "nth": 0}
 *   steps with "nth" pick the n-th match (0-based), otherwise the first
 *   {"evaluate": "javascript"}             runs in the page (async allowed)
 *   {"wait": 1000}
 */
async function runStep(page, step, spec) {
    if (step.goto !== undefined) {
        await page.goto(absolute(step.goto, spec));
        await settle(page);
    } else if (step.follow) {
        const link = page.locator(step.follow).first();
        await link.waitFor({ state: 'attached', timeout: step.timeout || 60_000 });
        let href = await link.evaluate((el) => el.href || el.getAttribute('href'));
        if (step.replace) {
            href = href.replace(new RegExp(step.replace[0]), step.replace[1]);
        }
        await page.goto(absolute(href, spec));
        await settle(page);
    } else if (step.click) {
        if (step.unlessVisible && await page.locator(step.unlessVisible).first().isVisible().catch(() => false)) {
            return;
        }
        await page.locator(step.click).nth(step.nth || 0).click();
        await settle(page);
    } else if (step.hover) {
        const target = page.locator(step.hover).nth(step.nth || 0);
        await target.scrollIntoViewIfNeeded();
        await target.hover({ force: true });
    } else if (step.waitFor) {
        await page.locator(step.waitFor).first().waitFor({ state: step.state || 'visible', timeout: step.timeout || 60_000 });
    } else if (step.scrollTo) {
        await page.locator(step.scrollTo).nth(step.nth || 0).scrollIntoViewIfNeeded();
    } else if (step.evaluate) {
        await page.evaluate(`(async () => { ${step.evaluate} })()`);
    } else if (step.wait) {
        await page.waitForTimeout(step.wait);
    } else {
        fail(`unknown step ${JSON.stringify(step)}`);
    }
}

/** Waits until the images inside the element (or the page) are loaded and decoded. */
async function imagesReady(page, selector, nth) {
    await page.evaluate(async ({ selector, nth }) => {
        const root = selector ? document.querySelectorAll(selector)[nth] : document;
        if (!root) return;
        const images = [...root.querySelectorAll('img')];
        images.forEach((img) => { img.loading = 'eager'; });
        await Promise.all(images.map((img) => (img.complete ? img.decode() : new Promise((resolve) => {
            img.addEventListener('load', resolve, { once: true });
            img.addEventListener('error', resolve, { once: true });
        })).catch(() => {})));
    }, { selector, nth });
}

/**
 * @returns {Promise<{file: string, width: number, height: number, url: string}>} width and height in CSS pixels
 */
async function capture(browser, spec, file) {
    const viewport = spec.viewport || { width: 1280, height: 900 };
    const options = {
        viewport,
        deviceScaleFactor: spec.scale || 2,
        ignoreHTTPSErrors: true,
        reducedMotion: 'reduce',
        isMobile: Boolean(spec.mobile),
        hasTouch: Boolean(spec.mobile),
    };
    if (spec.admin) {
        options.storageState = await adminState(browser, spec);
    }
    const context = await browser.newContext(options);
    const page = await context.newPage();
    try {
        if (spec.url) {
            await page.goto(absolute(spec.url, spec));
            await settle(page);
        }
        for (const step of spec.steps || []) {
            await runStep(page, step, spec);
        }
        const css = [
            (spec.hide || []).map((selector) => `${selector} { visibility: hidden !important; }`).join('\n'),
            spec.css || '',
            // no caret or scrollbars in the picture
            '* { caret-color: transparent !important; } ::-webkit-scrollbar { display: none; }',
        ].join('\n');
        await page.addStyleTag({ content: css });

        const nth = spec.nth || 0;
        let clip;
        if (spec.selector) {
            const element = page.locator(spec.selector).nth(nth);
            await element.waitFor({ state: 'visible', timeout: 30_000 });
            await imagesReady(page, spec.selector, nth);
            const padding = spec.padding ?? 0;
            const box = await element.evaluate((el) => {
                const rect = el.getBoundingClientRect();
                return { x: rect.left + window.scrollX, y: rect.top + window.scrollY, width: rect.width, height: rect.height };
            });
            const height = Math.min(box.height + 2 * padding, spec.maxHeight || Infinity);
            if (height > viewport.height) {
                await page.setViewportSize({ width: viewport.width, height: Math.ceil(height) });
            }
            await page.evaluate((y) => window.scrollTo(0, y), Math.max(0, box.y - padding));
            await page.waitForTimeout(spec.wait ?? 400);
            const top = await element.evaluate((el) => el.getBoundingClientRect().top);
            clip = {
                x: Math.max(0, box.x - padding),
                y: Math.max(0, top - padding),
                width: Math.min(box.width + 2 * padding, viewport.width),
                height,
            };
        } else {
            await imagesReady(page, null, 0);
            await page.waitForTimeout(spec.wait ?? 400);
            clip = { x: 0, y: 0, width: viewport.width, height: Math.min(viewport.height, spec.maxHeight || Infinity) };
        }
        fs.mkdirSync(path.dirname(file), { recursive: true });
        await page.screenshot({ path: file, clip, animations: 'disabled' });
        return { file, width: Math.round(clip.width), height: Math.round(clip.height), url: page.url() };
    } finally {
        await context.close();
    }
}

module.exports = { capture };
