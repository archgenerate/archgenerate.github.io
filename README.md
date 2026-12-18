# archgenerate.github.io

The landing page for [ArchGenerate](https://github.com/Subhagatoadak/ArchGenerate): a cinematic, scroll-driven story
of a house being designed and built, with Arc (a guide that turns into a car), a playground and a game layer.

Static files only: no build step. GitHub Pages serves this folder as it is.

## Run locally

```sh
uv run --no-project python -m http.server 8777
# open http://localhost:8777
```

## Publish

1. Create a public repository named `archgenerate.github.io` in the `archgenerate` organization.
2. Push this folder to its `main` branch.
3. In the repository, open Settings → Pages and choose "Deploy from a branch", `main`, `/ (root)`.
4. The site goes live at https://archgenerate.github.io after a minute or two.

## Files

- `index.html`: markup for every section
- `styles.css`, `hero.css`, `fx.css`, `game.css`, `modern.css`: base styles, hero, motion, game layer, final palette
- `js/main.js`: loader, title sequence, sections, tour script
- `js/story.js`: the Three.js scene (story and hero)
- `js/agent.js`, `js/car.js`: Arc the guide and its car form
- `js/playground.js`: in-browser layout engine
- `js/fx.js`, `js/game.js`: motion effects, XP and achievements

Three.js and fonts load from public CDNs (jsDelivr, Google Fonts).
