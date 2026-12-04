'use strict';
/**
 * Resizes and re-encodes images (PNG in, WebP or JPEG out) with Chromium's canvas, so the tool needs no image library.
 *
 *   const convert = await converter(browser);
 *   await convert(src, dest, { width: 1600, type: 'webp', quality: 0.82 });
 *   await convert.close();
 *
 * Images are never enlarged; the aspect ratio is kept.
 */
const fs = require('fs');
const path = require('path');

const TYPES = { webp: 'image/webp', jpeg: 'image/jpeg', jpg: 'image/jpeg', png: 'image/png' };

async function converter(browser) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.setContent('<!doctype html><title>convert</title>');
    async function convert(src, dest, { width = 1600, type = 'webp', quality = 0.82, background = null } = {}) {
        const mime = TYPES[type];
        if (!mime) throw new Error(`unknown image type "${type}"`);
        const input = `data:image/png;base64,${fs.readFileSync(src).toString('base64')}`;
        const result = await page.evaluate(async ({ input, width, mime, quality, background }) => {
            const img = new Image();
            img.src = input;
            await img.decode();
            const w = Math.min(width, img.naturalWidth);
            const h = Math.round(img.naturalHeight * (w / img.naturalWidth));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.imageSmoothingQuality = 'high';
            if (background) {
                ctx.fillStyle = background;
                ctx.fillRect(0, 0, w, h);
            }
            ctx.drawImage(img, 0, 0, w, h);
            return { data: canvas.toDataURL(mime, quality), width: w, height: h };
        }, { input, width, mime, quality, background });
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, Buffer.from(result.data.split(',')[1], 'base64'));
        return { file: dest, width: result.width, height: result.height, bytes: fs.statSync(dest).size };
    }
    convert.close = () => context.close();
    return convert;
}

module.exports = { converter };
