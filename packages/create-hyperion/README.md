# create-hyperion

Scaffold a new [Hyperion](https://hyperion.favteo.com/) Discord bot project with
matching `@hyperion-js/*` versions and the pinned `discord.js` v15 prerelease.

```sh
npm create hyperion@beta my-bot
```

Or pass flags to skip prompts:

```sh
pnpm create hyperion@beta my-bot --js --jsx --sqlite --yes
```

## Options

| Flag                          | Effect                                                         |
| ----------------------------- | -------------------------------------------------------------- |
| `--ts`, `--js`                | Choose TypeScript (default) or JavaScript.                     |
| `--jsx`, `--no-jsx`           | Include `@hyperion-js/jsx` and JSX configuration.              |
| `--sqlite`, `--no-sqlite`     | Include `@hyperion-js/sqlite` and `better-sqlite3`.            |
| `--pm <npm\|pnpm\|yarn\|bun>` | Select the package manager (defaults to the invoking manager). |
| `--install`, `--no-install`   | Install dependencies after writing starter files.              |
| `--git`, `--no-git`           | Run `git init` after writing starter files.                    |
| `-y`, `--yes`                 | Accept defaults for all unflagged options without prompting.   |
| `-h`, `--help`                | Show usage help.                                               |
| `-v`, `--version`             | Show the package version.                                      |

You'll need Node.js 24.17 or newer. See the
[Getting started guide](https://hyperion.favteo.com/getting-started/) for next
steps.
