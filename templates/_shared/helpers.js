/* Shared by the image templates: escaping, icons, the screenshot element. Templates load it with
   <script src="../_shared/helpers.js"></script> */
(function () {
    const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

    /* 24×24 line icons (stroke = currentColor). Showcases name them in "highlights": [{"icon": "...", "text": "..."}] */
    const ICONS = {
        check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
        layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
        slides: '<rect x="5" y="5" width="14" height="12" rx="2"/><path d="M2 8v6M22 8v6"/><circle cx="9" cy="20.5" r=".6"/><circle cx="12" cy="20.5" r=".6"/><circle cx="15" cy="20.5" r=".6"/>',
        play: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.2v5.6l4.8-2.8z"/>',
        cart: '<path d="M3 4h2.2l2.2 11h10.4l2-8H6.5"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
        eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
        palette: '<path d="M12 3a9 9 0 100 18c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.2-1.6-1.2-2.8 0-1 .8-1.5 1.8-1.5H17a4 4 0 004-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
        code: '<path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15"/>',
        terminal: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 9.5l3 2.5-3 2.5M12.5 15H17"/>',
        shield: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6L12 3z"/><path d="M8.8 12l2.2 2.2 4.2-4.4"/>',
        phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
        grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
        question: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 014.8.9c0 1.7-2.4 2.1-2.4 3.6"/><circle cx="12" cy="17" r=".7"/>',
        sparkles: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
        puzzle: '<path d="M10 3.5h4v2.2a1.8 1.8 0 103.6 0V3.5H20v6h-2.2a1.8 1.8 0 100 3.6H20v7.4h-6v-2.2a1.8 1.8 0 10-3.6 0v2.2H4v-6h2.2a1.8 1.8 0 100-3.6H4V3.5h6z"/>',
        image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-9 9"/>',
        bolt: '<path d="M13 2.5L4.5 13.5H11l-1 8 8.5-11H12l1-8z"/>',
    };
    const icon = (name, size = 24, width = 1.8) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.check}</svg>`;

    /* Applies data.brand as CSS custom properties: brand.from → --from, brand.primary → --primary, ... */
    const applyBrand = (brand) => {
        for (const [key, value] of Object.entries(brand || {})) {
            document.documentElement.style.setProperty(`--${key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}`, value);
        }
    };

    /* A host + path for an address bar, e.g. "shop.example.test/some-page" */
    const shortUrl = (url) => {
        try {
            const u = new URL(url);
            return (u.host + u.pathname).replace(/\/$/, '').replace(/\/key\/[0-9a-f]+/, '');
        } catch (e) {
            return '';
        }
    };

    window.Showcase = { esc, icon, applyBrand, shortUrl, ICONS };
})();
