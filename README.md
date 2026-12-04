# module-showcase

Marketing images and a PDF guide for a Magento module, made from real screenshots of the module running in a test
store and from the module's own Markdown docs.

```bash
cp local.env.example local.env                  # store address, admin account (for admin screenshots)
cp -r showcases/example showcases/my-module      # then describe your module in showcase.json
./run.sh images my-module                        # output/my-module/images/caption-card/*.png
./run.sh images my-module --template split --no-capture
./run.sh guide my-module                         # output/my-module/my-module-guide.pdf
./run.sh preview my-module --sheet
./run.sh guide my-module --compact              # small PDF for a GitHub release
./run.sh export my-module                        # images + README section in the module (nothing committed)
./run.sh templates
```

- **Images:** each image of a showcase is captured from the store (Playwright) and laid out with a template:
  `caption-card` (960×704), `split` (1280×720), `browser-frame` (1280×800). Pick one with `--template`;
  `--no-capture` reuses the last screenshots.
- **Guide:** cover, contents, the module's README as chapters, a feature tour with the images, the changelog (A4).
- **Module README:** `export` puts web-sized images into the module (`docs/images/`), writes a screenshots block into
  its README and links the PDF guide of the latest GitHub release.
- **New module:** copy `showcases/example/` to `showcases/<name>/`. Your showcases, `local.env` and `output/` stay
  local (git-ignored).
- **New template:** add `templates/<name>/` with `template.json` and an HTML page per kind that defines `render(data)`.

Requires Node.js 24. Dependencies are installed in `~/.cache/module-showcase`. Details: [CLAUDE.md](CLAUDE.md).

## License

MIT, see [LICENSE](LICENSE).
