# Contributing

Bug reports and pull requests are welcome. For a larger change open an issue first. Report a security problem privately: see
[SECURITY.md](SECURITY.md).

## Development

You need Node 22.12 or later (the package itself runs on Node 20).

```sh
npm install
npx playwright install   # the browsers, once
npm run dev              # the examples, with OpenFreeMap tiles
npm run check            # lint, types, unit tests (95 % of lines covered), build, package shape, size budgets
npm run e2e              # Playwright: Chromium, WebKit, Firefox, desktop and touch
```

The e2e tests run the examples without network, on a fixture style, glyphs and routes in `test/fixtures`: mouse drags and two-finger
picks, arrows that cover nothing at any size, switches between routes without a camera flight, `park()` and `attach()` on one WebGL
context, the print map, languages and accessibility (axe). The geometry is checked against saved results for four real routes.

## A change

- Add a test that fails without it.
- Describe it for the changelog with `npx changeset`, unless users do not notice it.
- Public things (see [Versions and stability](docs/stability.md)) need a line in [`docs/`](docs/README.md). A test checks that every export
  is there and that the links work.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org).

A new language is a file in `src/locales/`, typed like the others.

## A release

```sh
npx changeset version                # the version in package.json, and CHANGELOG.md
npm install --package-lock-only
git add package.json package-lock.json CHANGELOG.md .changeset && git commit -m "chore: release X.Y.Z"
git tag vX.Y.Z
git push --atomic origin main vX.Y.Z
```

The tag starts the Release workflow: all of CI on that commit, then `npm publish` with provenance by npm's trusted
publishing, and a GitHub release with the changelog's notes.
