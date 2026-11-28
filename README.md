<div align="center">

<img src="logo.png" alt="slugify logo" width="110" />

<h1>slugify</h1>

<p>Zero-dependency Node.js CLI and library to transliterate Unicode text into clean URL and filename slugs.</p>

<p>
  <a href="https://github.com/Hinikaa/slugify/actions/workflows/ci.yml"><img src="https://github.com/Hinikaa/slugify/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-e0af68.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D18-9ece6a.svg" alt="Node.js 18+" />
  <img src="https://img.shields.io/badge/dependencies-0-7aa2f7.svg" alt="Zero Dependencies" />
</p>

<br />

![slugify demo](demo.gif)

</div>

## What is slugify?

`slugify` turns arbitrary Unicode titles, headings, and messy filenames into predictable ASCII slugs. It combines built-in Unicode NFD diacritic stripping with an explicit transliteration table for non-decomposing Latin characters (`ß`, `ø`, `ł`, `æ`, `œ`, `đ`, `þ`), Cyrillic, and Greek—plus batch deduplication (`--unique`), word-boundary truncation (`-m`), JSON output (`--json`), and safe file renaming (`--rename --dry-run`) in a single zero-dependency Node.js file.

## Install

Requires **Node.js 18+**.

```bash
git clone https://github.com/Hinikaa/slugify.git
cd slugify
npm link        # installs `slugify` globally on your PATH
```

Or run directly without linking:

```bash
node slugify.js "Über Café — Ångström & Łódź"
```

## Quick tour

Transliterate accented Latin, ligatures, and non-decomposing characters:

```console
$ node slugify.js "Über Café — Ångström & Łódź"
uber-cafe-angstrom-lodz
```

Custom separator and word-boundary truncation without trailing separators:

```console
$ node slugify.js -s _ -m 18 "Straße in Αθήνα & Москва"
strasse_in_athina
```

Preserve original ASCII casing:

```console
$ node slugify.js --preserve-case "Æther & Cœur (v2)"
Aether-Coeur-v2
```

Deduplicate a streamed batch from stdin (`-2`, `-3`, ...):

```console
$ printf "First Post\nFirst Post\nŁódź Guide\n" | node slugify.js --unique
first-post
first-post-2
lodz-guide
```

Emit structured JSON:

```console
$ node slugify.js --json "Θεσσαλονίκη 2026"
{"input":"Θεσσαλονίκη 2026","slug":"thessaloniki-2026"}
```

Preview file renames while preserving extensions:

```console
$ node slugify.js --rename --dry-run "My Draft Report (2026).pdf" "Über Café.md"
[dry-run] My Draft Report (2026).pdf -> my-draft-report-2026.pdf
[dry-run] Über Café.md -> uber-cafe.md
```

## Options & reference

### CLI flags

| Flag | Description | Default |
| --- | --- | --- |
| `-s`, `--separator <CHAR>` | Word separator character or string | `"-"` |
| `-m`, `--max-length <N>` | Truncate at word boundaries to at most `N` characters | unlimited |
| `--preserve-case` | Keep ASCII uppercase/lowercase letters | `false` |
| `--unique` | Deduplicate stdin or multi-arg batches (`-2`, `-3`, ...) | `false` |
| `--rename` | Rename file arguments on disk, preserving extensions | `false` |
| `--dry-run` | Preview `--rename` operations without modifying files | `false` |
| `--stdin` | Read input lines from stdin explicitly | auto on pipe |
| `--json` | Output structured JSON (`{input, slug}` or array) | `false` |
| `--no-color` | Disable ANSI colors (also respects `NO_COLOR`) | auto (TTY) |
| `-h`, `--help` | Show usage and option reference | — |
| `-v`, `--version` | Print package version | — |

### Programmatic API

```js
const { slugify, transliterate, createUniqueSlugger, renameFiles } = require("./slugify.js");

slugify("Café & Łódź");                                      // "cafe-lodz"
slugify("naïve résumé", "_");                                // "naive_resume"
slugify("one two three", { maxLength: 10, separator: "-" }); // "one-two"
slugify("Æther", { preserveCase: true });                    // "Aether"
```

## What slugify doesn't do

- **CJK, Arabic, or Hangul romanization** — characters outside Latin, Cyrillic, and Greek are stripped rather than shipping a multi-megabyte dictionary.
- **Stop-word removal or language-specific grammar** — `"the"`, `"and"`, or `"&"` are not rewritten into words (`"A & B"` becomes `"a-b"`).
- **Recursive directory traversal** — `--rename` operates strictly on the file paths you pass to it.

## How it compares

| Tool | Runtime deps | CLI + `--rename` | `--unique` batch | Word-boundary `-m` | Cyrillic & Greek |
| --- | --- | --- | --- | --- | --- |
| **slugify** (this repo) | **0** | Yes (`--dry-run`) | Yes | Yes | Built-in |
| npm `slugify` | 0 | Library only | No | No | Partial |
| `limax` | Multiple | Library only | No | No | Via deps |
| `tr` / `sed` one-liners | Coreutils | Manual scripting | Manual | No | No |

## Under the hood

1. **Pre-decomposition mapping** translates characters whose diacritics alter romanization (`Ё/ё → yo`, `Й/й → y`, `Ї/ї → yi`, `Ў/ў → u`).
2. **NFD normalization** (`String.prototype.normalize("NFD")`) splits accented Latin and Greek characters into base code points plus combining marks, then strips all `\p{Mn}` marks in one pass.
3. **Post-decomposition lookup** maps non-decomposing Latin characters (`ß → ss`, `ø → o`, `ł → l`, `æ → ae`, `œ → oe`, `đ → d`, `þ → th`) plus Cyrillic and Greek alphabets into ASCII, preserving smart title-casing when `--preserve-case` is enabled.
4. **Tokenization & boundary truncation** collapses non-alphanumeric runs into the chosen separator, trims leading/trailing separators, and splits on the separator to enforce `--max-length` at whole-word boundaries (falling back to slicing only when the first word itself exceeds the limit).
5. **Atomic rename planning** validates target paths and collisions across the whole `--rename` batch before calling `fs.renameSync`, so a conflicting filename never leaves a directory half-renamed.

## License

MIT — see [LICENSE](LICENSE).
