# Dependencies

Every direct dependency has one line here: what it is for, its licence, how
to update it and what could replace it. No dependency is added without its
line (`AGENTS.md`, "Architecture", rule 8).

## How versions are chosen

- A version is taken when it is supported and has been out for a while. A
  security fix is taken at once, whatever its age.
- Versions in `package.json` are exact, with no `^` or `~`. `.npmrc` sets
  `save-exact`, so `npm install <package>` keeps it that way.
- `package-lock.json` is committed. `npm ci` installs exactly what it lists.
- Node.js is fixed to 24.24.0 in `.nvmrc`, and to the 24 line (an LTS line)
  in `engines` of `package.json`. `.npmrc` sets `engine-strict`, so an
  install on another Node.js line stops with an error.
- `npm audit` reports no known vulnerability.
- The dependency tree is clean: `npm install` and `npm ci` print no peer
  warning and `npm ls` ends without an error. No install is forced.

To update a package: read its release notes and check the date of the
release, install the exact version (`npm install <package>@<version>`), run
the checks listed in `AGENTS.md` under "Done means", then `npm audit` and
`npm ls`. Packages that are updated together are named in the table.

## Used by the app

| Package | Version | What it is for | Licence | How to update | What could replace it |
|---|---|---|---|---|---|
| `next` | 16.4.6 | the framework: routing, rendering on the server, the build | MIT | together with `@next/eslint-plugin-next`, the same version | React Router in framework mode; Vite if no server is needed |
| `react` | 19.3.1 | the interface library | MIT | together with `react-dom`, the same version; `next` names the React versions it accepts | nothing without rewriting the screens |
| `react-dom` | 19.3.1 | renders React on the server and in the browser | MIT | together with `react` | nothing, it belongs to React |

## Used in development only

| Package | Version | What it is for | Licence | How to update | What could replace it |
|---|---|---|---|---|---|
| `typescript` | 6.0.3 | the type check (`npm run typecheck`) | Apache-2.0 | stay inside the range `typescript-eslint` accepts (now below 6.1); TypeScript 7 waits for that | nothing, the code is TypeScript |
| `@types/node` | 24.19.2 | types of the Node.js API | MIT | keep the same major as the Node.js line in `.nvmrc` | nothing while code runs on Node.js |
| `@types/react` | 19.3.0 | types of React | MIT | together with `react`, the same major and minor | nothing while React is used |
| `@types/react-dom` | 19.3.0 | types of `react-dom` | MIT | together with `@types/react` | nothing while React is used |
| `tailwindcss` | 4.3.3 | styling with utility classes | MIT | together with `@tailwindcss/postcss`, the same version | CSS Modules, which Next.js supports without a package |
| `@tailwindcss/postcss` | 4.3.3 | runs Tailwind inside the Next.js build (`postcss.config.mjs`) | MIT | together with `tailwindcss` | `@tailwindcss/turbopack`, first released on 2026-07-31 |
| `eslint` | 10.15.0 | the linter for the code rules (`npm run lint:eslint`) | MIT | inside the 10 line as usual; for a new major, update `eslint` first and `@eslint/js` in a second `npm install` | Biome alone, with fewer rules for hooks, Next.js and types |
| `@eslint/js` | 10.0.1 | the recommended JavaScript rules of ESLint | MIT | the same major as `eslint`, installed after it | nothing while ESLint is used |
| `typescript-eslint` | 8.74.0 | the TypeScript parser and rules for ESLint, the rules that use type information among them | MIT | it must accept the installed `eslint` and `typescript` versions | the type rules of Biome, which are still experimental |
| `eslint-plugin-react-hooks` | 7.1.1 | the rules of hooks and of the React Compiler | MIT | together with a React update | the hook rules of Biome, which are fewer |
| `@next/eslint-plugin-next` | 16.4.6 | the Next.js rules | MIT | together with `next`, the same version | the Next.js rules of Biome, which cover 12 of the 22 |
| `@biomejs/biome` | 2.6.9 | the accessibility and JSX rules, the formatting, the order of imports (`npm run lint:biome`, `npm run format`) | MIT OR Apache-2.0 | run `npx biome migrate` after the update; a change in formatting goes into a commit of its own | `eslint-plugin-jsx-a11y` and `eslint-plugin-react` for the rules, Prettier for the formatting |

## Lint and format: two tools, one job each

| Tool | What it checks |
|---|---|
| ESLint | JavaScript and TypeScript rules, the strict set with type information; React Hooks; Next.js |
| Biome | accessibility, the whole `a11y` group; five JSX rules - a missing `key` in a list, `target="_blank"` without `rel`, a comment written as text, `children` passed as a prop, `dangerouslySetInnerHTML` together with children; the formatting; the order of imports |

A rule lives in one tool only, so one problem is reported once. In Biome
every other lint rule is off (`preset: none` in `biome.json`). A warning
fails the check in both tools.

Why two tools. ESLint 9 has reached its end of life. The rule set that
Next.js ships, `eslint-config-next`, brings in three plugins whose published
versions do not accept ESLint 10: `eslint-plugin-jsx-a11y` 6.10.2,
`eslint-plugin-react` 7.37.5 and `eslint-plugin-import` 2.32.0. With ESLint
10 that rule set still installs and works, but `npm install` prints three
peer warnings and `npm ls` ends with an error. So ESLint 10 runs with the
plugins that support it, and Biome does the accessibility rules, the JSX
rules and the formatting.

Checked on 2026-12-10 with 29 planted problems: the two tools found all 29,
and no problem was reported by both.

### Known limits

- Rules of `eslint-plugin-react` that nothing replaces: a missing display
  name, and quotes that are not escaped in text. The other rules of that
  plugin are covered by the five JSX rules of Biome or by TypeScript, or
  are about class components, which this project does not have.
- `import/no-anonymous-default-export` is gone and nothing replaces it.
- The rules that use type information read the route types that Next.js
  generates. `npm run lint:eslint` generates them first; without them a
  page with typed route props gets false errors.
- Biome does not touch Markdown: the documents are written by hand.
- Generated files are kept out of both tools but stay in the type check.
  Generated API types get their exclusion when they appear.

### When to look again

- A Biome update: the configuration format changes between minor versions,
  and so can the formatting.
- A new major of ESLint: every plugin above must accept it first.
- A change of this split is made for a concrete gain, not because a plugin
  has caught up.
