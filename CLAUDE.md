# CLAUDE.md — module-showcase

## What this is

A small Node tool that makes **marketing images and a PDF guide** for a Magento module, from

- **real screenshots** of the module running in a test store (any Magento / Mage-OS store the browser can open:
  local, Docker, staging), and
- **the module's own docs** (README.md, CHANGELOG.md, …) for the texts and the guide.

It is **not a Magento module**: it is never registered or installed in Magento, and nothing in it ships with a module.
Its output (images, PDFs) is a deliverable copied wherever needed (marketplace listing, README, release).

## Repository: what never gets committed or pushed

This folder is a public git repository (`git@github.com:yuriy-boyko/module-showcase.git`). It holds **the tool only**:
`run.sh`, `lib/`, `scripts/`, `templates/`, `package.json`, the docs, `local.env.example` and the generic
`showcases/example/`. Before every commit, check `git status` and the staged diff; never commit or push:

- **secrets**: passwords, admin users, API keys, tokens, `auth.json` contents, private package repository URLs,
  admin URLs (they carry a secret key), cookies or saved sign-in state;
- **local configuration**: `local.env`, `CLAUDE.local.md`, host names and paths of the local store or machine;
- **the real showcases**: everything in `showcases/` except `showcases/example/` (they name the modules being
  captured, their paths, store pages and selectors);
- **the local test environment**: which store, stack, versions or installed modules it has, its fixtures and
  demo content;
- **output**: `output/` (screenshots, images, PDFs; they show the local store).

`.gitignore` covers these paths; it is not a reason to skip the check. Examples, comments and docs use placeholders
(`shop.example.test`, `/some-page`, `example-module`). Machine-specific notes go in `CLAUDE.local.md` (ignored).

## Commands (from this folder)

```bash
./run.sh templates                                   # list image and guide templates
./run.sh images <showcase>                           # screenshots + images (showcase's template)
./run.sh images <showcase> --template split --no-capture   # same shots, other template
./run.sh images <showcase> --only storefront,phone   # some images only
./run.sh guide <showcase>                            # PDF guide (needs the images first)
./run.sh guide <showcase> --images split --html      # other image set; keep the HTML too
./run.sh preview <showcase> --sheet                  # PDF pages as PNG + contact sheet
./run.sh guide <showcase> --compact                  # small PDF for a GitHub release (output/<showcase>/release/)
./run.sh export <showcase>                           # web images + README section + .gitattributes in the module
```

- The store must be running and the module installed, with any demo content the showcase captures.
- `run.sh` installs its dependencies (Playwright, marked, pdf.js, the Inter font) in `~/.cache/module-showcase`
  (`SHOWCASE_HOME`), never in this folder or next to module code (`node_modules` must stay out of module folders).
  The Chromium build is the one Playwright keeps in `~/.cache/ms-playwright`.
- `local.env` (never shared; copy `local.env.example`): `SHOWCASE_BASE_URL`, admin user/password/path for admin
  captures, `SHOWCASE_EXEC_DIR` (where `exec` vars run), extra hosts like `STORE2_BASE_URL`. Never print or commit it.
- To look at results: read the PNGs directly; for the PDF use `run.sh preview` (it needs no poppler) and read
  `output/<showcase>/preview/contact-sheet.png` or single `page-NN.png`.

## Layout

```
run.sh                       entry point (images | guide | preview | templates)
lib/common.cjs               arguments, showcase/template loading, ${VAR} substitution, font, composer/version
lib/capture.cjs              screenshots of the store (steps, admin sign-in, element clip, padding, hide/css)
lib/render.cjs               opens a template page, calls render(data), screenshots it
scripts/images.cjs           capture + render every image of a showcase, writes manifest.json per image set
scripts/guide.cjs            Markdown docs -> HTML -> PDF (cover, contents, chapters, feature tour)
scripts/preview.cjs          PDF pages -> PNG with pdf.js in Chromium
scripts/export.cjs           images + README section into the module (for its GitHub page)
lib/convert.cjs              resize / re-encode images (WebP, JPEG) with Chromium's canvas
scripts/templates.cjs        lists templates
templates/<name>/            image templates: template.json + one HTML page per kind
templates/_shared/           base.css (added to every template) and helpers.js (esc, icons, brand colours)
templates/guide/<name>/      guide templates: template.json + guide.css
showcases/<module>/showcase.json   one per module (local, not committed; showcases/example/ is the template)
output/<showcase>/           captures/, images/<template>/, <showcase>-guide.pdf, preview/  (local, not committed)
```

## Showcases

`showcases/<name>/showcase.json` describes one module; start from a copy of `showcases/example/`. The main keys:

- `module`: path to the module clone, relative to the showcase folder (e.g. `../../../example-module`).
- `title`, `template` (default image template), `badge` (`"main|small"`), `brand` (colour overrides, see below).
- `vars`: values for `${name}` in captures; `{"exec": "shell command"}` runs in `SHOWCASE_EXEC_DIR`
  (else the showcase folder), e.g. to look up a CMS page id in the database. Environment variables work too
  (`${STORE2_BASE_URL}`).
- `captureDefaults`: merged into every capture (viewport, scale, CSS that hides demo-only headings, …).
- `images[]`: `id`, `kind` (`shot` default, or `overview`), `title`, `subtitle`, `label`, `bullets[]`, and for overviews
  `highlightsTitle`, `highlights[] {icon, text}`, `featuresTitle`, `features[]`; `capture` is one capture or a list
  (two captures = a pair, e.g. two themes or stores, each with a `label`); `template` / `templateOptions` per image.
- `guide`: `template`, `subtitle`, `images` (which image set the PDF uses), `sections[]` of
  `cover` (`image`), `toc`, `markdown` (`file`, `title`, `skip` = h2 titles to leave out, `replace` = {h2 title: shorter Markdown} for the guide only), `gallery` (`title`, `images`).

- `export` (for `run.sh export`): `images` (image set, e.g. `browser-frame`), `dir` (default `docs/images`), `first`
  (the large top image), `list` (ids and order), `inline` (images shown before "More screenshots", default 2),
  `width`/`format`/`quality` (default 1600 px WebP 0.82), `readme`, `guide` (PDF link; default the "latest release"
  download of `<showcase>-guide.pdf` on the module's GitHub repo, from its `origin` remote; `false` for none).

**Module README export.** `run.sh export` writes web-sized images into the module and a generated block between
`<!-- showcase:start -->` and `<!-- showcase:end -->` in its README (added before the first `---`/`## ` when missing),
and `/<dir> export-ignore` to its `.gitattributes` so Composer archives don't ship the images. It commits nothing:
the module's git diff is reviewed and committed in the module repo. The PDF is not committed to the module: build it
with `guide --compact` (JPEG images, a few MB) and attach it to a GitHub release as `<showcase>-guide.pdf`.

Capture options (see the comment at the top of `lib/capture.cjs`): `url` (relative to `SHOWCASE_BASE_URL`, or
`base` for another host, `admin:` prefix for admin paths), `admin: true`, `viewport`, `scale`, `mobile`, `steps[]`
(`goto`, `follow` + `replace`, `click` + `unlessVisible`, `hover`, `waitFor`, `scrollTo`, `evaluate`, `wait`; `nth` picks a match), `selector` + `nth`,
`padding`, `maxHeight`, `hide[]`, `css`, `wait`. Admin URLs carry a secret key: reach admin pages by `follow`ing links
from the dashboard; the key is the same for every id of one action, so `replace` can swap the id.

Texts come from the module's docs: keep titles short benefits (one line on a caption card, about 50 characters),
bullets three per image, true to what the module does. Don't invent features; don't name the local store, hosts,
other vendors' products or local fixtures in texts meant for the public.

## Templates

An **image template** is `templates/<name>/template.json`:

```json
{ "description": "...", "size": {"width": 960, "height": 704},
  "kinds": {"shot": "shot.html", "overview": "overview.html"},
  "options": {"tilt": false} }
```

Each page is a plain HTML file that loads `../_shared/helpers.js` and defines a global `render(data)` which builds the
picture (the renderer adds the Inter font and `_shared/base.css`, calls `render`, waits for fonts and images, and takes
a screenshot of exactly `size` at `scale`, default 2). `data` has: `kind`, `id`, `title`, `subtitle`, `label`,
`bullets`, `highlights`, `features`, `highlightsTitle`, `featuresTitle`, `image` and `images[]`
(`{src, width, height, portrait, url, label}`, CSS pixels), `brand` (template defaults < showcase < image; applied as
CSS custom properties by `Showcase.applyBrand`, camelCase keys become `--kebab-case`, e.g. `surfaceDim` → `--surface-dim`), `badge`,
`module {title, package, version}`, `options`, `index`, `total`. Escape every text with `Showcase.esc`.
A template without a page for a kind (browser-frame has no overview) falls back to the showcase's template for it.

Templates handle: one landscape screenshot, one portrait (phone frame), and two screenshots (pair: side by side or
stacked). Check all three cases when changing a template (`--no-capture` makes this quick).

**Look (all templates):** a calm, light corporate style inspired by the Mage-OS M137 design system (white surfaces,
light grey page with a faint dot grid, near-black text and pills, one blue accent, the orange only as small markers).
No gradients, glows or coloured backgrounds; the screenshot is the only colourful thing. The palette is defined once in
`templates/_shared/base.css` (`--page`, `--dots`, `--surface`, `--surface-dim`, `--line`, `--text`, `--muted`,
`--primary`, `--primary-tint`, `--accent`, `--ink`, `--ink-text`) with shared classes `.dots`, `.chip` (grey pill with
an orange square), `.pill` (dark), `.tonal-icon`, `.surface`, `.phone-frame`. A showcase's `brand` overrides any of
them. Don't copy the layouts or colours of other vendors' marketplace images.

A **guide template** is `templates/guide/<name>/` with `template.json` (`description`, `format`, `brand`) and
`guide.css`. The script adds the font, the brand variables and the footer title (`@page @bottom-left`); page numbers
and the cover without footer are CSS page margin boxes in `guide.css`.

Current templates: image `caption-card` (960×704: chip and module name on top, large dark headline, the screenshot in
a white card running off the bottom edge; plus overview with highlight and feature cards), `split` (1280×720, text
left, screenshot card right, optional `tilt`; overview with a white intro panel and a feature list), `browser-frame`
(1280×800, screenshot in a neutral browser window, chip and caption below; shots only); guide `default` (A4, light
dotted cover with the overview image, same palette; brand keys in its template.json).

## Rules

- Screenshots are real: take them from the running store, don't fake UI in templates. Fix the store setup (demo
  content, config) rather than editing captures.
- Never commit or push anything listed under "Repository" above; ask before every commit and push.
- Keep the tool generic: module-specific things go in that module's showcase.json, not in `lib/` or templates.
- Fonts and libraries come from npm via `package.json` (exact versions). Images used by templates are drawn in CSS/SVG;
  don't add third-party artwork or other brands' logos.
- After changing code here, run it for at least one showcase and look at the result (images and `preview`).
