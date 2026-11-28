#!/usr/bin/env node
// Slugify and transliterate text for filenames and URLs — zero dependencies.
"use strict";

const fs = require("fs");
const path = require("path");
const { version: PKG_VERSION } = require("./package.json");

// Pre-decomposition mappings for characters whose diacritics carry distinct transliteration.
const PRE_DECOMPOSE_MAP = {
	Ё: "YO",
	ё: "yo",
	Й: "Y",
	й: "y",
	Ї: "YI",
	ї: "yi",
	Ў: "U",
	ў: "u",
};

// Post-decomposition mappings for non-decomposing Latin ligatures/letters, Cyrillic, and Greek.
const TRANSLITERATION_MAP = {
	// Latin extensions & ligatures
	ß: "ss",
	ẞ: "SS",
	ø: "o",
	Ø: "O",
	ł: "l",
	Ł: "L",
	æ: "ae",
	Æ: "AE",
	œ: "oe",
	Œ: "OE",
	đ: "d",
	Đ: "D",
	ð: "d",
	Ð: "D",
	þ: "th",
	Þ: "TH",
	ı: "i",
	İ: "I",
	ĳ: "ij",
	Ĳ: "IJ",
	ħ: "h",
	Ħ: "H",
	ŧ: "t",
	Ŧ: "T",
	ŋ: "n",
	Ŋ: "N",
	ĸ: "k",
	ſ: "s",

	// Cyrillic
	А: "A",
	а: "a",
	Б: "B",
	б: "b",
	В: "V",
	в: "v",
	Г: "G",
	г: "g",
	Ґ: "G",
	ґ: "g",
	Д: "D",
	д: "d",
	Е: "E",
	е: "e",
	Є: "YE",
	є: "ye",
	Ж: "ZH",
	ж: "zh",
	З: "Z",
	з: "z",
	И: "I",
	и: "i",
	І: "I",
	і: "i",
	К: "K",
	к: "k",
	Л: "L",
	л: "l",
	М: "M",
	м: "m",
	Н: "N",
	н: "n",
	О: "O",
	о: "o",
	П: "P",
	п: "p",
	Р: "R",
	р: "r",
	С: "S",
	с: "s",
	Т: "T",
	т: "t",
	У: "U",
	у: "u",
	Ф: "F",
	ф: "f",
	Х: "KH",
	х: "kh",
	Ц: "TS",
	ц: "ts",
	Ч: "CH",
	ч: "ch",
	Ш: "SH",
	ш: "sh",
	Щ: "SHCH",
	щ: "shch",
	Ъ: "",
	ъ: "",
	Ы: "Y",
	ы: "y",
	Ь: "",
	ь: "",
	Э: "E",
	э: "e",
	Ю: "YU",
	ю: "yu",
	Я: "YA",
	я: "ya",
	Ђ: "DJ",
	ђ: "dj",
	Љ: "LJ",
	љ: "lj",
	Њ: "NJ",
	њ: "nj",
	Ћ: "C",
	ћ: "c",
	Џ: "DZ",
	џ: "dz",
	Ј: "J",
	ј: "j",

	// Greek (accents stripped via NFD prior to lookup)
	Α: "A",
	α: "a",
	Β: "B",
	β: "b",
	Γ: "G",
	γ: "g",
	Δ: "D",
	δ: "d",
	Ε: "E",
	ε: "e",
	Ζ: "Z",
	ζ: "z",
	Η: "I",
	η: "i",
	Θ: "TH",
	θ: "th",
	Ι: "I",
	ι: "i",
	Κ: "K",
	κ: "k",
	Λ: "L",
	λ: "l",
	Μ: "M",
	μ: "m",
	Ν: "N",
	ν: "n",
	Ξ: "X",
	ξ: "x",
	Ο: "O",
	ο: "o",
	Π: "P",
	π: "p",
	Ρ: "R",
	ρ: "r",
	Σ: "S",
	σ: "s",
	ς: "s",
	Τ: "T",
	τ: "t",
	Υ: "Y",
	υ: "y",
	Φ: "F",
	φ: "f",
	Χ: "CH",
	χ: "ch",
	Ψ: "PS",
	ψ: "ps",
	Ω: "O",
	ω: "o",
};

const PRE_DECOMPOSE_RE = new RegExp(`[${Object.keys(PRE_DECOMPOSE_MAP).join("")}]`, "g");
const TRANSLITERATION_RE = new RegExp(`[${Object.keys(TRANSLITERATION_MAP).join("")}]`, "g");

function escapeRegExp(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatMapped(mapped, nextChar) {
	if (mapped.length > 1 && mapped === mapped.toUpperCase() && nextChar && nextChar !== nextChar.toUpperCase()) {
		return mapped[0] + mapped.slice(1).toLowerCase();
	}
	return mapped;
}

/**
 * Transliterate Unicode text into plain ASCII letters/digits/punctuation.
 * @param {string} text
 * @returns {string}
 */
function transliterate(text) {
	const pre = String(text).replace(PRE_DECOMPOSE_RE, (ch, idx, src) =>
		formatMapped(PRE_DECOMPOSE_MAP[ch], src[idx + 1])
	);

	// NFD decomposes accented Latin and polytonic/monotonic Greek into base + combining marks.
	const stripped = pre.normalize("NFD").replace(/\p{Mn}/gu, "");

	return stripped.replace(TRANSLITERATION_RE, (ch, idx, src) =>
		formatMapped(TRANSLITERATION_MAP[ch], src[idx + 1])
	);
}

/**
 * Truncate a slug cleanly at a word boundary when possible without leaving trailing separators.
 * @param {string} slug
 * @param {string} separator
 * @param {number} maxLength
 * @returns {string}
 */
function truncateAtWordBoundary(slug, separator, maxLength) {
	if (!Number.isFinite(maxLength) || slug.length <= maxLength) {
		return slug;
	}
	if (maxLength <= 0) {
		return "";
	}
	if (!separator) {
		return slug.slice(0, maxLength);
	}

	const tokens = slug.split(separator);
	let out = "";
	for (const token of tokens) {
		const candidate = out.length === 0 ? token : `${out}${separator}${token}`;
		if (candidate.length <= maxLength) {
			out = candidate;
		} else {
			break;
		}
	}

	if (out.length === 0) {
		return tokens[0].slice(0, maxLength);
	}
	return out;
}

/**
 * Convert text into a clean URL/filename slug.
 * Preserves backward-compatible signature slugify(text, separator).
 * @param {string} text
 * @param {string | { separator?: string, maxLength?: number, preserveCase?: boolean }} [separatorOrOptions]
 * @returns {string}
 */
function slugify(text, separatorOrOptions = "-") {
	let separator = "-";
	let maxLength = Infinity;
	let preserveCase = false;

	if (typeof separatorOrOptions === "string") {
		separator = separatorOrOptions;
	} else if (separatorOrOptions && typeof separatorOrOptions === "object") {
		if (separatorOrOptions.separator !== undefined) separator = String(separatorOrOptions.separator);
		if (separatorOrOptions.maxLength !== undefined) maxLength = separatorOrOptions.maxLength;
		if (separatorOrOptions.preserveCase !== undefined) preserveCase = Boolean(separatorOrOptions.preserveCase);
	}

	let result = transliterate(text);
	if (!preserveCase) {
		result = result.toLowerCase();
	}

	const allowedRe = preserveCase ? /[^a-zA-Z0-9]+/g : /[^a-z0-9]+/g;
	result = result.replace(allowedRe, separator);

	if (separator.length > 0) {
		const escaped = escapeRegExp(separator);
		result = result.replace(new RegExp(`^(?:${escaped})+|(?:${escaped})+$`, "g"), "");
	}

	return truncateAtWordBoundary(result, separator, maxLength);
}

/**
 * Create a stateful deduplicator that appends -2, -3, ... on colliding slugs.
 * Respects maxLength when provided.
 * @param {{ separator?: string, maxLength?: number }} [options]
 * @param {Set<string>} [initialUsed]
 */
function createUniqueSlugger(options = {}, initialUsed = new Set()) {
	const separator = options.separator !== undefined ? String(options.separator) : "-";
	const maxLength = options.maxLength !== undefined ? options.maxLength : Infinity;
	const suffixSep = separator.length > 0 ? separator : "-";
	const used = new Set(initialUsed);
	const counts = new Map();

	return function nextUnique(baseSlug) {
		if (!used.has(baseSlug)) {
			used.add(baseSlug);
			counts.set(baseSlug, 1);
			return baseSlug;
		}

		let n = (counts.get(baseSlug) || 1) + 1;
		while (true) {
			const suffix = `${suffixSep}${n}`;
			let candidate;
			if (Number.isFinite(maxLength) && baseSlug.length + suffix.length > maxLength) {
				const budget = Math.max(0, maxLength - suffix.length);
				const trimmedBase = budget > 0 ? truncateAtWordBoundary(baseSlug, separator, budget) : "";
				candidate = trimmedBase ? `${trimmedBase}${suffix}` : suffix.slice(0, maxLength);
			} else {
				candidate = `${baseSlug}${suffix}`;
			}
			if (!used.has(candidate)) {
				used.add(candidate);
				counts.set(baseSlug, n);
				return candidate;
			}
			n++;
		}
	};
}

/**
 * Rename files on disk (or simulate with dryRun) by slugifying stems while preserving extensions.
 */
function renameFiles(filePaths, options = {}) {
	const {
		separator = "-",
		maxLength = Infinity,
		preserveCase = false,
		unique = false,
		dryRun = false,
	} = options;

	const results = [];
	const claimedTargets = new Set();

	for (const filePath of filePaths) {
		if (!fs.existsSync(filePath)) {
			results.push({
				from: filePath,
				to: null,
				renamed: false,
				unchanged: false,
				dryRun,
				error: `file not found: ${filePath}`,
			});
			continue;
		}

		const dir = path.dirname(filePath);
		const base = path.basename(filePath);
		const ext = path.extname(base);
		const stem = ext ? base.slice(0, -ext.length) : base;

		let slugStem = slugify(stem, { separator, maxLength, preserveCase });
		if (!slugStem) {
			results.push({
				from: filePath,
				to: null,
				renamed: false,
				unchanged: false,
				dryRun,
				error: `cannot slugify empty stem for: ${filePath}`,
			});
			continue;
		}

		const resolvedSrc = path.resolve(filePath);
		let targetName = `${slugStem}${ext}`;
		let targetPath = path.join(dir, targetName);
		let resolvedTarget = path.resolve(targetPath);

		if (resolvedTarget === resolvedSrc && !claimedTargets.has(resolvedTarget)) {
			claimedTargets.add(resolvedTarget);
			results.push({
				from: filePath,
				to: filePath,
				renamed: false,
				unchanged: true,
				dryRun,
			});
			continue;
		}

		if (unique) {
			const suffixSep = separator.length > 0 ? separator : "-";
			let n = 1;
			while (
				claimedTargets.has(resolvedTarget) ||
				(fs.existsSync(targetPath) && resolvedTarget !== resolvedSrc)
			) {
				n++;
				const suffix = `${suffixSep}${n}`;
				let candidateStem = `${slugStem}${suffix}`;
				if (Number.isFinite(maxLength) && candidateStem.length > maxLength) {
					const budget = Math.max(0, maxLength - suffix.length);
					const trimmed = budget > 0 ? truncateAtWordBoundary(slugStem, separator, budget) : "";
					candidateStem = trimmed ? `${trimmed}${suffix}` : suffix.slice(0, maxLength);
				}
				targetName = `${candidateStem}${ext}`;
				targetPath = path.join(dir, targetName);
				resolvedTarget = path.resolve(targetPath);
			}
		} else if (fs.existsSync(targetPath) && resolvedTarget !== resolvedSrc) {
			results.push({
				from: filePath,
				to: targetPath,
				renamed: false,
				unchanged: false,
				dryRun,
				error: `target already exists: ${targetPath}`,
			});
			continue;
		} else if (claimedTargets.has(resolvedTarget)) {
			results.push({
				from: filePath,
				to: targetPath,
				renamed: false,
				unchanged: false,
				dryRun,
				error: `target collision: ${targetPath} (use --unique to deduplicate)`,
			});
			continue;
		}

		claimedTargets.add(resolvedTarget);
		results.push({
			from: filePath,
			to: targetPath,
			renamed: !dryRun,
			unchanged: false,
			dryRun,
		});
	}

	const hasError = results.some((r) => Boolean(r.error));
	if (!dryRun) {
		if (hasError) {
			// Leave filesystem untouched when any item in the batch fails validation/collision checks.
			for (const r of results) {
				if (!r.error) r.renamed = false;
			}
		} else {
			for (const r of results) {
				if (r.renamed && r.to && r.from !== r.to) {
					fs.renameSync(r.from, r.to);
				}
			}
		}
	}

	return results;
}

function shouldUseColor(noColorFlag, stream = process.stdout) {
	if (noColorFlag) return false;
	if (process.env.NO_COLOR !== undefined && process.env.NO_COLOR !== "") return false;
	if (process.env.FORCE_COLOR === "0") return false;
	return Boolean(stream && stream.isTTY);
}

function makeStyler(enabled) {
	if (!enabled) {
		return {
			accent: (s) => s,
			bold: (s) => s,
			dim: (s) => s,
			green: (s) => s,
			red: (s) => s,
		};
	}
	return {
		accent: (s) => `\x1b[33m${s}\x1b[0m`,
		bold: (s) => `\x1b[1m${s}\x1b[0m`,
		dim: (s) => `\x1b[2m${s}\x1b[0m`,
		green: (s) => `\x1b[32m${s}\x1b[0m`,
		red: (s) => `\x1b[31m${s}\x1b[0m`,
	};
}

function printHelp(useColor) {
	const c = makeStyler(useColor);
	const lines = [
		`${c.bold("slugify")} ${c.dim(`v${PKG_VERSION}`)} — Slugify & transliterate text for filenames and URLs`,
		"",
		c.accent("USAGE"),
		"  slugify [options] <text...>",
		"  echo <text> | slugify [options] [--stdin]",
		"  slugify --rename [--dry-run] [options] <file...>",
		"",
		c.accent("OPTIONS"),
		"  -s, --separator <CHAR>   Word separator (default: \"-\")",
		"  -m, --max-length <N>     Truncate cleanly at word boundaries to at most N chars",
		"      --preserve-case      Keep original ASCII letter casing",
		"      --unique             Deduplicate batch output (-2, -3, ...)",
		"      --rename             Rename files on disk (preserves extension)",
		"      --dry-run            Preview --rename changes without modifying disk",
		"      --stdin              Read lines from stdin explicitly",
		"      --json               Emit structured JSON output",
		"      --no-color           Disable ANSI colors (also honors NO_COLOR)",
		"  -h, --help               Show this help message and exit",
		"  -v, --version            Print version and exit",
		"",
		c.accent("EXAMPLES"),
		'  slugify "Über Café — Ångström & Łódź"',
		'  slugify -s _ -m 16 "Hello, World! Unicode test"',
		'  printf "First Post\\nFirst Post\\n" | slugify --unique',
		'  slugify --rename --dry-run "My Draft Report.pdf"',
	];
	console.log(lines.join("\n"));
}

function readStdin() {
	return new Promise((resolve) => {
		let data = "";
		process.stdin.setEncoding("utf8");
		process.stdin.on("data", (chunk) => (data += chunk));
		process.stdin.on("end", () => resolve(data));
	});
}

function parseArgs(argv) {
	const opts = {
		separator: "-",
		maxLength: Infinity,
		preserveCase: false,
		unique: false,
		rename: false,
		dryRun: false,
		useStdin: false,
		json: false,
		noColor: false,
		help: false,
		version: false,
		positionals: [],
	};

	let stopFlags = false;

	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (stopFlags) {
			opts.positionals.push(arg);
			continue;
		}
		if (arg === "--") {
			stopFlags = true;
			continue;
		}

		if (arg === "-h" || arg === "--help") {
			opts.help = true;
		} else if (arg === "-v" || arg === "-V" || arg === "--version") {
			opts.version = true;
		} else if (arg === "-s" || arg === "--separator") {
			if (i + 1 >= argv.length) throw new Error(`missing value for ${arg}`);
			opts.separator = argv[++i];
		} else if (arg.startsWith("--separator=")) {
			opts.separator = arg.slice("--separator=".length);
		} else if (arg === "-m" || arg === "--max-length") {
			if (i + 1 >= argv.length) throw new Error(`missing value for ${arg}`);
			const parsed = Number(argv[++i]);
			if (!Number.isInteger(parsed) || parsed <= 0) {
				throw new Error(`invalid max-length: ${argv[i]} (expected positive integer)`);
			}
			opts.maxLength = parsed;
		} else if (arg.startsWith("--max-length=")) {
			const raw = arg.slice("--max-length=".length);
			const parsed = Number(raw);
			if (!Number.isInteger(parsed) || parsed <= 0) {
				throw new Error(`invalid max-length: ${raw} (expected positive integer)`);
			}
			opts.maxLength = parsed;
		} else if (arg === "--preserve-case") {
			opts.preserveCase = true;
		} else if (arg === "--unique") {
			opts.unique = true;
		} else if (arg === "--rename") {
			opts.rename = true;
		} else if (arg === "--dry-run") {
			opts.dryRun = true;
		} else if (arg === "--stdin") {
			opts.useStdin = true;
		} else if (arg === "--json") {
			opts.json = true;
		} else if (arg === "--no-color") {
			opts.noColor = true;
		} else if (arg.startsWith("-") && arg.length > 1) {
			throw new Error(`unknown option: ${arg}`);
		} else {
			opts.positionals.push(arg);
		}
	}

	return opts;
}

async function main(argv) {
	let opts;
	try {
		opts = parseArgs(argv);
	} catch (err) {
		const errColor = makeStyler(shouldUseColor(argv.includes("--no-color"), process.stderr));
		console.error(`${errColor.red("error:")} ${err.message}`);
		process.exit(1);
	}

	const outColor = shouldUseColor(opts.noColor || opts.json, process.stdout);
	const errStyler = makeStyler(shouldUseColor(opts.noColor || opts.json, process.stderr));

	if (opts.help) {
		printHelp(outColor);
		return;
	}

	if (opts.version) {
		console.log(PKG_VERSION);
		return;
	}

	if (opts.dryRun && !opts.rename) {
		console.error(`${errStyler.red("error:")} --dry-run requires --rename`);
		process.exit(1);
	}

	const slugOpts = {
		separator: opts.separator,
		maxLength: opts.maxLength,
		preserveCase: opts.preserveCase,
	};

	if (opts.rename) {
		let targets = opts.positionals.slice();
		if (opts.useStdin || (targets.length === 0 && !process.stdin.isTTY)) {
			const raw = await readStdin();
			const lines = raw.split(/\r?\n/).filter((l) => l.length > 0);
			targets = targets.concat(lines);
		}
		if (targets.length === 0) {
			console.error(`${errStyler.red("error:")} --rename requires at least one file path`);
			process.exit(1);
		}

		const results = renameFiles(targets, {
			...slugOpts,
			unique: opts.unique,
			dryRun: opts.dryRun,
		});

		const hasError = results.some((r) => Boolean(r.error));
		if (opts.json) {
			console.log(JSON.stringify(results));
		} else {
			const c = makeStyler(outColor);
			for (const r of results) {
				if (r.error) {
					console.error(`${errStyler.red("error:")} ${r.error}`);
				} else if (r.unchanged) {
					console.log(`${c.dim("unchanged:")} ${r.from}`);
				} else if (r.dryRun) {
					console.log(`${c.accent("[dry-run]")} ${r.from} ${c.dim("->")} ${c.green(r.to)}`);
				} else {
					console.log(`${r.from} ${c.dim("->")} ${c.green(r.to)}`);
				}
			}
		}

		if (hasError) process.exit(1);
		return;
	}

	const shouldReadStdin = opts.useStdin || (opts.positionals.length === 0 && !process.stdin.isTTY);
	if (shouldReadStdin) {
		const raw = await readStdin();
		const lines = raw.split(/\r?\n/).filter((l) => l.length > 0);
		if (!opts.useStdin && lines.length === 0) {
			console.error(
				"usage: slugify [options] <text...>  |  echo <text> | slugify [options] [--stdin]"
			);
			process.exit(1);
		}

		const nextUnique = opts.unique ? createUniqueSlugger(slugOpts) : null;
		const items = lines.map((line) => {
			const base = slugify(line, slugOpts);
			const slug = nextUnique ? nextUnique(base) : base;
			return { input: line, slug };
		});

		if (opts.json) {
			console.log(JSON.stringify(items));
		} else {
			for (const item of items) {
				console.log(item.slug);
			}
		}
		return;
	}

	if (opts.positionals.length === 0) {
		console.error(
			"usage: slugify [options] <text...>  |  echo <text> | slugify [options] [--stdin]"
		);
		process.exit(1);
	}

	// In --unique mode with multiple positional args, treat each arg as an item in a batch.
	if (opts.unique && opts.positionals.length > 1) {
		const nextUnique = createUniqueSlugger(slugOpts);
		const items = opts.positionals.map((input) => ({
			input,
			slug: nextUnique(slugify(input, slugOpts)),
		}));
		if (opts.json) {
			console.log(JSON.stringify(items));
		} else {
			for (const item of items) {
				console.log(item.slug);
			}
		}
		return;
	}

	const input = opts.positionals.join(" ");
	const slug = slugify(input, slugOpts);
	if (opts.json) {
		console.log(JSON.stringify({ input, slug }));
	} else {
		console.log(slug);
	}
}

if (require.main === module) {
	main(process.argv.slice(2));
}

module.exports = {
	slugify,
	transliterate,
	truncateAtWordBoundary,
	createUniqueSlugger,
	renameFiles,
};
