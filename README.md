# tahap0l.github.io

The personal site of **tahap0l**, the developer of [Nobi](https://github.com/tahap0l/nobi) and
[Ders Özetim](https://github.com/tahap0l/DersOzet): **https://tahap0l.github.io**

Plain HTML, CSS and JavaScript. No framework, no build step, no trackers or cookies. The only outside
request asks the GitHub API for Nobi's latest version.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The Turkish page |
| `en/index.html` | The English page. Same markup, so a change to one belongs in the other too |
| `assets/site.css` | All styles, light and dark |
| `assets/site.js` | The sample approval card, the owl, Nobi's current version and the remembered language. The pages read fine without it |
| `assets/nobi-mascot.js` | Nobi's own drawing engine, copied from [its repository](https://github.com/tahap0l/nobi) (MIT) |
| `404.html` | The page for addresses that don't exist |
| `sitemap.xml`, `robots.txt`, `llms.txt` | For search engines and AI assistants |

A browser without Turkish in its language list goes from `/` to `/en/`. The language picked by hand is remembered.

## Preview

```sh
npx serve .
```

## Publish

GitHub Pages serves the root of the `main` branch, so a push to `main` is live within a minute or two.

## Credits

The typeface is [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/) by the Braille
Institute, under the SIL Open Font License (`assets/fonts/`).
