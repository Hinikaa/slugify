# slugify

Slugify/transliterate text for filenames and URLs.

## Overview

Unicode diacritic stripping via NFKD normalization -- built into every JS
string (`String.prototype.normalize`), no transliteration library needed
for the common Latin-script case: "café" becomes "cafe", not "caf" or a
mangled byte sequence.

## Usage

```
node slugify.js "Some Title Here"
node slugify.js --separator _ "under score version"
echo "First Post" | node slugify.js --stdin      # one line in, one slug out
```

`--stdin` processes multiple lines at once, one slug per line -- useful
for batch-renaming a list of titles.

## Example

```
$ node slugify.js "Héllo, Wörld! Ünïcödé tëst"
hello-world-unicode-test
```

## Notes

- Only handles scripts that decompose under NFKD into a base Latin
  character plus combining marks (accented Latin, mostly). CJK and other
  scripts without a Latin decomposition pass through as-is rather than
  being transliterated -- that's a much bigger problem than this tool
  takes on.

## License

MIT, see `LICENSE`.
