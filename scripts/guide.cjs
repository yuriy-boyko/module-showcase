'use strict';
/**
 * run.sh guide <showcase> [--template <name>] [--images <image template>] [--html] [--compact]
 *
 * Builds output/<showcase>/<showcase>-guide.pdf from the module's Markdown files, as the showcase's "guide" describes:
 *
 *   "guide": {
 *     "template": "default",              templates/guide/<name>/ (guide.css, template.json)
 *     "subtitle": "...",
 *     "images": "caption-card",           which rendered image set to use (run.sh images first)
 *     "sections": [
 *       {"type": "cover", "image": "overview"},
 *       {"type": "toc"},
 *       {"type": "markdown", "file": "README.md", "title": "Guide", "skip": ["Changelog"],
 *        "replace": {"How the code is organised": "A shorter text in Markdown"}},
 *       {"type": "gallery", "title": "Feature tour", "images": ["banner", ...]},
 *       {"type": "markdown", "file": "CHANGELOG.md", "title": "Changelog"}
 *     ]
 *   }
 *
 * "skip" leaves h2 sections out; "replace" swaps an h2 section's content for a shorter Markdown text (the docs stay
 * as they are, the guide gets the short version).
 *
 * --html also writes the HTML next to the PDF (to look at it in a browser while changing a template).
 * --compact embeds the images as JPEG (1400 px wide) for a much smaller file, written to
 * output/<showcase>/release/<showcase>-guide.pdf (for a GitHub release; the export command links to it).
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const { marked } = require('marked');
const common = require('../lib/common.cjs');
const { converter } = require('../lib/convert.cjs');

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const slug = (text) => String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

function loadGuideTemplate(name) {
    const dir = path.join(common.TOOL_DIR, 'templates', 'guide', name);
    const file = path.join(dir, 'template.json');
    if (!fs.existsSync(file)) {
        common.fail(`no guide template "${name}" in templates/guide/`);
    }
    return { name, dir, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
}

function imageSet(showcase, templateName) {
    const file = path.join(showcase.outDir, 'images', templateName, 'manifest.json');
    if (!fs.existsSync(file)) {
        common.fail(`no "${templateName}" images yet: run "run.sh images ${showcase.name} --template ${templateName}" first`);
    }
    const byId = {};
    for (const entry of JSON.parse(fs.readFileSync(file, 'utf8'))) {
        byId[entry.id] = { ...entry, src: pathToFileURL(path.join(showcase.outDir, entry.file)).href };
    }
    return byId;
}

function renderSections(showcase, guide, images, template) {
    const composer = common.composer(showcase.moduleDir);
    const version = common.moduleVersion(showcase.moduleDir);
    const authors = guide.authors === false ? '' : (composer.authors || []).map((a) => a.name).filter(Boolean).join(', ');
    const included = {};
    for (const section of guide.sections) {
        if (section.type === 'markdown') included[section.file] = `chapter-${slug(section.title || section.file)}`;
    }
    const html = [];
    for (const section of guide.sections) {
        if (section.type === 'cover') {
            const image = section.image && images[section.image];
            const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
            html.push(`<section class="cover">
                <div class="cover-text">
                    <p class="kicker">${esc(composer.name || '')}</p>
                    <h1>${esc(guide.title || showcase.title)}</h1>
                    ${guide.subtitle ? `<p class="subtitle">${esc(guide.subtitle)}</p>` : ''}
                    <p class="meta">${esc([version ? `Version ${version}` : 'Development version', date, authors].filter(Boolean).join(' · '))}</p>
                </div>
                ${image ? `<img class="cover-image" src="${image.src}" alt="">` : ''}
            </section>`);
        } else if (section.type === 'toc') {
            html.push(`<section class="toc"><h1>${esc(section.title || 'Contents')}</h1><ol class="toc-list"></ol></section>`);
        } else if (section.type === 'markdown') {
            const file = path.join(showcase.moduleDir, section.file);
            if (!fs.existsSync(file)) {
                common.fail(`${section.file} not found in ${showcase.moduleDir}`);
            }
            // relative images are relative to the Markdown file (as on GitHub); the page's base is the module folder
            const dir = path.posix.dirname(section.file.split(path.sep).join('/'));
            const body = marked.parse(fs.readFileSync(file, 'utf8'), { gfm: true })
                .replace(/(<img[^>]*\ssrc=")(?![a-z][a-z0-9+.-]*:|\/|#)([^"]+)"/gi,
                    (match, start, src) => `${start}${path.posix.normalize(path.posix.join(dir, src))}"`);
            const replace = Object.fromEntries(Object.entries(section.replace || {})
                .map(([title, text]) => [title.toLowerCase(), marked.parse(text, { gfm: true })]));
            html.push(`<section class="chapter markdown" id="${included[section.file]}" data-title="${esc(section.title || '')}"
                data-skip="${esc(JSON.stringify(section.skip || []))}" data-replace="${esc(JSON.stringify(replace))}">
                ${section.title ? `<h1 class="chapter-title">${esc(section.title)}</h1>` : ''}<div class="markdown-body">${body}</div></section>`);
        } else if (section.type === 'gallery') {
            const figures = (section.images || Object.keys(images)).map((id) => {
                const image = images[id];
                if (!image) {
                    common.fail(`gallery image "${id}" is not in the image set`);
                }
                const source = showcase.images.find((item) => item.id === id) || {};
                const bullets = source.bullets || [];
                return `<figure class="shot"><img src="${image.src}" alt="">
                    <figcaption>${template.captionTitles !== false ? `<strong>${esc(image.title)}</strong>` : ''}
                    ${bullets.length ? `<ul>${bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}</figcaption></figure>`;
            }).join('');
            html.push(`<section class="chapter gallery" id="chapter-${slug(section.title || 'gallery')}">
                <h1 class="chapter-title">${esc(section.title || 'Feature tour')}</h1>
                ${section.intro ? `<p class="intro">${esc(section.intro)}</p>` : ''}<div class="figures">${figures}</div></section>`);
        } else {
            common.fail(`unknown guide section type "${section.type}"`);
        }
    }
    return { html: html.join('\n'), included, version };
}

/** Runs in the page: skips sections, removes the duplicate title, cleans headings, links, builds the contents */
function postProcess(included) {
    const emoji = /^[\p{Extended_Pictographic}\p{Emoji_Presentation}️‍\s]+/u;
    const slugify = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
    for (const chapter of document.querySelectorAll('section.markdown')) {
        const body = chapter.querySelector('.markdown-body');
        // the document's own title: the chapter has one (or the cover shows it)
        const first = body.firstElementChild;
        if (first && first.tagName === 'H1') first.remove();
        // skipped sections: an h2 and everything up to the next h2
        // replaced sections: the h2 stays, its content becomes the shorter text
        const skip = JSON.parse(chapter.dataset.skip || '[]').map((s) => s.toLowerCase());
        const replace = JSON.parse(chapter.dataset.replace || '{}');
        for (const h2 of [...body.querySelectorAll('h2')]) {
            const title = h2.textContent.replace(emoji, '').trim().toLowerCase();
            if (!skip.includes(title) && !(title in replace)) continue;
            let node = h2.nextElementSibling;
            while (node && node.tagName !== 'H2') {
                const next = node.nextElementSibling;
                node.remove();
                node = next;
            }
            if (title in replace) {
                h2.insertAdjacentHTML('afterend', replace[title]);
            } else {
                h2.remove();
            }
        }
        // a horizontal rule right after the intro looks lost in print
        body.querySelectorAll('hr').forEach((hr) => hr.remove());
        // changelog-style "## [x.y.z]" headings stay; headings get ids
        body.querySelectorAll('h2, h3').forEach((heading) => {
            heading.textContent = heading.textContent.replace(emoji, '').trim();
            heading.id = `${chapter.id}-${slugify(heading.textContent)}`;
        });
        // links to other included Markdown files point into the PDF, other relative links become text
        body.querySelectorAll('a[href]').forEach((link) => {
            const href = link.getAttribute('href');
            if (/^(https?:|mailto:|#)/.test(href)) return;
            const target = included[href.replace(/^\.\//, '').split('#')[0]];
            if (target) {
                link.setAttribute('href', `#${target}`);
            } else {
                link.replaceWith(...link.childNodes);
            }
        });
    }
    // contents: chapters and their h2
    const list = document.querySelector('.toc-list');
    if (list) {
        for (const chapter of document.querySelectorAll('section.chapter')) {
            const title = chapter.querySelector('.chapter-title');
            if (!title) continue;
            const item = document.createElement('li');
            item.innerHTML = `<a href="#${chapter.id}">${title.textContent}</a>`;
            const subs = [...chapter.querySelectorAll('.markdown-body h2')];
            if (subs.length) {
                const sub = document.createElement('ol');
                subs.forEach((h2) => {
                    const li = document.createElement('li');
                    li.innerHTML = `<a href="#${h2.id}">${h2.textContent}</a>`;
                    sub.appendChild(li);
                });
                item.appendChild(sub);
            }
            list.appendChild(item);
        }
    }
}

async function main() {
    const args = common.parseArgs(process.argv.slice(2), ['html', 'compact']);
    const showcase = common.loadShowcase(args._[0]);
    const guide = showcase.guide;
    if (!guide || !guide.sections) {
        common.fail('the showcase has no "guide" with "sections"');
    }
    const template = loadGuideTemplate(args.template || guide.template || 'default');
    const setName = args.images || guide.images || showcase.template || 'caption-card';
    const images = imageSet(showcase, setName);
    const browser = await chromium.launch();
    if (args.compact) {
        const convert = await converter(browser);
        for (const image of Object.values(images)) {
            const dest = path.join(showcase.outDir, 'release', 'images', setName, `${image.id}.jpg`);
            await convert(path.join(showcase.outDir, image.file), dest, { width: 1400, type: 'jpeg', quality: 0.84, background: '#ffffff' });
            image.src = pathToFileURL(dest).href;
        }
        await convert.close();
    }
    const { html: sections, included } = renderSections(showcase, guide, images, template);
    const brand = { ...(template.brand || {}), ...(showcase.brand || {}), ...(guide.brand || {}) };
    const vars = Object.entries(brand).map(([k, v]) => `--${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}: ${v};`).join(' ');
    const css = fs.readFileSync(path.join(template.dir, 'guide.css'), 'utf8');
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
        <base href="${pathToFileURL(showcase.moduleDir).href}/">
        <title>${esc(guide.title || showcase.title)}</title>
        <style>${common.fontCss()}\n:root { ${vars} }\n${css}
        @page { @bottom-left { content: ${JSON.stringify(guide.title || showcase.title)}; } }</style></head>
        <body>${sections}</body></html>`;

    const outFile = path.join(showcase.outDir, ...(args.compact ? ['release'] : []), `${showcase.name}-guide.pdf`);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    try {
        const page = await browser.newPage();
        // file:// base: write the HTML to a file so relative images in the docs load
        const htmlFile = path.join(showcase.outDir, `${showcase.name}-guide.html`);
        fs.writeFileSync(htmlFile, html);
        await page.goto(pathToFileURL(htmlFile).href);
        await page.evaluate(postProcess, included);
        await page.evaluate(async () => {
            await document.fonts.ready;
            await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
        });
        if (args.html) {
            fs.writeFileSync(htmlFile, await page.content());
        } else {
            fs.rmSync(htmlFile);
        }
        await page.pdf({
            path: outFile,
            format: template.format || 'A4',
            printBackground: true,
            preferCSSPageSize: true,
            outline: true,
            tagged: true,
        });
    } finally {
        await browser.close();
    }
    console.log(path.relative(common.TOOL_DIR, outFile));
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
