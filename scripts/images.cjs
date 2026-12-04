'use strict';
/**
 * run.sh images <showcase> [--template <name>] [--only <id,id>] [--no-capture] [--scale <n>]
 *
 * 1. Captures the screenshots of each image (output/<showcase>/captures/<id>-<n>.png); --no-capture reuses them.
 * 2. Renders each image with a template (output/<showcase>/images/<template>/<nn>-<id>.png) and writes manifest.json.
 *
 * The template is --template, else the image's "template", else the showcase's "template", else caption-card.
 * When that template has no page for the image's kind (e.g. "overview"), the showcase's template is used for it.
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const common = require('../lib/common.cjs');
const { capture } = require('../lib/capture.cjs');
const { renderTemplate } = require('../lib/render.cjs');

async function main() {
    const args = common.parseArgs(process.argv.slice(2), ['no-capture']);
    const showcase = common.loadShowcase(args._[0]);
    const only = args.only ? args.only.split(',').map((id) => id.trim()) : null;
    const fallbackName = showcase.template || 'caption-card';
    const mainName = args.template || null;
    const images = showcase.images.filter((image) => !only || only.includes(image.id));
    if (!images.length) {
        common.fail(`no images match --only ${args.only}`);
    }
    const composer = common.composer(showcase.moduleDir);
    const module = {
        title: showcase.title,
        package: composer.name || '',
        version: common.moduleVersion(showcase.moduleDir),
    };
    const outputName = mainName || fallbackName;
    const outDir = path.join(showcase.outDir, 'images', outputName);
    const manifestFile = path.join(outDir, 'manifest.json');
    const manifest = fs.existsSync(manifestFile) && only ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : [];

    const browser = await chromium.launch();
    try {
        for (const image of images) {
            const index = showcase.images.indexOf(image);
            const kind = image.kind || 'shot';
            let template = common.loadTemplate(mainName || image.template || fallbackName);
            if (!template.kinds[kind]) {
                console.warn(`  ${image.id}: template "${template.name}" has no "${kind}" page, using "${fallbackName}"`);
                template = common.loadTemplate(fallbackName);
            }

            const captures = [];
            const specs = image.capture ? [].concat(image.capture) : [];
            for (const [n, rawSpec] of specs.entries()) {
                const spec = common.substitute({ ...(showcase.captureDefaults || {}), ...rawSpec }, showcase.vars);
                const file = path.join(showcase.outDir, 'captures', `${image.id}-${n + 1}.png`);
                const metaFile = `${file}.json`;
                let shot;
                if (args['no-capture'] && fs.existsSync(file) && fs.existsSync(metaFile)) {
                    shot = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
                } else {
                    process.stdout.write(`  capturing ${image.id} (${spec.url || 'steps'})\n`);
                    shot = await capture(browser, spec, file);
                    fs.writeFileSync(metaFile, JSON.stringify(shot, null, 2));
                }
                captures.push({
                    src: pathToFileURL(file).href,
                    width: shot.width,
                    height: shot.height,
                    portrait: shot.height > shot.width,
                    url: shot.url,
                    label: rawSpec.label || '',
                });
            }

            const data = {
                kind,
                id: image.id,
                title: image.title || '',
                subtitle: image.subtitle || '',
                bullets: image.bullets || [],
                label: image.label || '',
                highlights: image.highlights || [],
                features: image.features || [],
                featuresTitle: image.featuresTitle || '',
                highlightsTitle: image.highlightsTitle || '',
                image: captures[0] || null,
                images: captures,
                brand: { ...(template.brand || {}), ...(showcase.brand || {}), ...(image.brand || {}) },
                badge: image.badge ?? showcase.badge ?? '',
                module,
                options: { ...(template.options || {}), ...((showcase.templateOptions || {})[template.name] || {}),
                    ...((image.templateOptions || {})[template.name] || {}) },
                index: index + 1,
                total: showcase.images.length,
            };
            const file = path.join(outDir, `${String(index + 1).padStart(2, '0')}-${image.id}.png`);
            await renderTemplate(browser, { template, kind, data, file, scale: Number(args.scale || showcase.scale || 2) });
            const entry = { id: image.id, kind, title: data.title, subtitle: data.subtitle, template: template.name,
                file: path.relative(showcase.outDir, file) };
            const existing = manifest.findIndex((item) => item.id === image.id);
            if (existing >= 0) manifest[existing] = entry; else manifest.push(entry);
            console.log(`  ${path.relative(common.TOOL_DIR, file)}`);
        }
    } finally {
        await browser.close();
    }
    manifest.sort((a, b) => a.file.localeCompare(b.file));
    fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
    console.log(`${images.length} image(s) in ${path.relative(common.TOOL_DIR, outDir)}`);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
