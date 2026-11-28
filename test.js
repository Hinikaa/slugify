"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const {
	slugify,
	transliterate,
	createUniqueSlugger,
} = require("./slugify.js");
const pkg = require("./package.json");

const CLI = path.join(__dirname, "slugify.js");

function runCli(args, options = {}) {
	return spawnSync(process.execPath, [CLI, ...args], {
		encoding: "utf8",
		...options,
	});
}

const tests = [];
function test(name, fn) {
	tests.push({ name, fn });
}

test("backward compatibility with original slugify(text, separator)", () => {
	assert.strictEqual(slugify("Hello, World!", "-"), "hello-world");
	assert.strictEqual(slugify("Hello, World!"), "hello-world");
	assert.strictEqual(slugify("  extra   spaces  ", "-"), "extra-spaces");
	assert.strictEqual(slugify("Héllo, Wörld! Ünïcödé tëst", "-"), "hello-world-unicode-test");
	assert.strictEqual(slugify("Café", "-"), "cafe");
	assert.strictEqual(slugify("naïve résumé", "_"), "naive_resume");
	assert.strictEqual(slugify("already-a-slug", "-"), "already-a-slug");
	assert.strictEqual(slugify("multiple---dashes", "-"), "multiple-dashes");
	assert.strictEqual(slugify("123 Numbers 456", "-"), "123-numbers-456");
	assert.strictEqual(slugify("", "-"), "");
});

test("expanded Latin transliteration map", () => {
	assert.strictEqual(slugify("Straße"), "strasse");
	assert.strictEqual(slugify("Große Füße"), "grosse-fusse");
	assert.strictEqual(slugify("ẞ"), "ss");
	assert.strictEqual(slugify("Søren Kierkegaard"), "soren-kierkegaard");
	assert.strictEqual(slugify("Łódź"), "lodz");
	assert.strictEqual(slugify("Æther & Cœur"), "aether-coeur");
	assert.strictEqual(slugify("Đakovo"), "dakovo");
	assert.strictEqual(slugify("Þór & Ðor"), "thor-dor");
	assert.strictEqual(slugify("Über Café — Ångström & Łódź"), "uber-cafe-angstrom-lodz");
});

test("Cyrillic and Greek transliteration + NFD diacritic stripping", () => {
	assert.strictEqual(slugify("Москва"), "moskva");
	assert.strictEqual(slugify("Санкт-Петербург"), "sankt-peterburg");
	assert.strictEqual(slugify("Ёжик и Щука"), "yozhik-i-shchuka");
	assert.strictEqual(slugify("Йошкар-Ола"), "yoshkar-ola");
	assert.strictEqual(slugify("Київ"), "kiyiv");
	assert.strictEqual(slugify("Αθήνα"), "athina");
	assert.strictEqual(slugify("Θεσσαλονίκη"), "thessaloniki");
	assert.strictEqual(slugify("Φιλοσοφία Ψυχή Ωμέγα"), "filosofia-psychi-omega");
	assert.strictEqual(slugify("Cafe\u0301 re\u0301sume\u0301"), "cafe-resume");
	assert.strictEqual(transliterate("Æther"), "Aether");
});

test("preserve-case and custom separators", () => {
	assert.strictEqual(
		slugify("Über Café — Ångström & Łódź", { preserveCase: true }),
		"Uber-Cafe-Angstrom-Lodz"
	);
	assert.strictEqual(slugify("Θεσσαλονίκη", { preserveCase: true }), "Thessaloniki");
	assert.strictEqual(slugify("A + B + C", { separator: "." }), "a.b.c");
	assert.strictEqual(slugify("A + B", { separator: "+" }), "a+b");
	assert.strictEqual(slugify("one two three", { separator: "" }), "onetwothree");
});

test("max-length word-boundary truncation without trailing separator", () => {
	assert.strictEqual(slugify("one two three four", { maxLength: 10 }), "one-two");
	assert.strictEqual(slugify("one two three four", { maxLength: 7 }), "one-two");
	assert.strictEqual(slugify("one two three four", { maxLength: 8 }), "one-two");
	assert.strictEqual(slugify("one two", { separator: "__", maxLength: 5 }), "one");
	assert.strictEqual(slugify("supercalifragilistic two", { maxLength: 5 }), "super");
	assert.strictEqual(slugify("short", { maxLength: 20 }), "short");
});

test("unique slugger deduplicates collisions and respects maxLength", () => {
	const next = createUniqueSlugger({ separator: "-" });
	assert.strictEqual(next("post"), "post");
	assert.strictEqual(next("post-2"), "post-2");
	assert.strictEqual(next("post"), "post-3");
	assert.strictEqual(next("post"), "post-4");

	const bounded = createUniqueSlugger({ separator: "-", maxLength: 11 });
	assert.strictEqual(bounded("hello-world"), "hello-world");
	assert.strictEqual(bounded("hello-world"), "hello-2");
});

test("CLI flags: --help, --version, --separator, --max-length, --preserve-case, --json", () => {
	const help = runCli(["--help", "--no-color"]);
	assert.strictEqual(help.status, 0);
	assert.ok(help.stdout.includes("USAGE"));
	assert.ok(!help.stdout.includes("\x1b["));

	const helpNoColorEnv = runCli(["--help"], {
		env: { ...process.env, NO_COLOR: "1" },
	});
	assert.strictEqual(helpNoColorEnv.status, 0);
	assert.ok(!helpNoColorEnv.stdout.includes("\x1b["));

	const ver = runCli(["--version"]);
	assert.strictEqual(ver.status, 0);
	assert.strictEqual(ver.stdout.trim(), pkg.version);

	const multi = runCli(["-s", "_", "-m", "15", "--preserve-case", "Hello World Extra"]);
	assert.strictEqual(multi.status, 0);
	assert.strictEqual(multi.stdout.trim(), "Hello_World");

	const jsonOut = runCli(["--json", "Über Café"]);
	assert.strictEqual(jsonOut.status, 0);
	assert.deepStrictEqual(JSON.parse(jsonOut.stdout), {
		input: "Über Café",
		slug: "uber-cafe",
	});
});

test("CLI --unique multi-arg batch and stdin streaming", () => {
	const batch = runCli(["--unique", "First Post", "First Post", "Second Post", "First Post"]);
	assert.strictEqual(batch.status, 0);
	assert.deepStrictEqual(batch.stdout.trim().split("\n"), [
		"first-post",
		"first-post-2",
		"second-post",
		"first-post-3",
	]);

	const stdinExplicit = runCli(["--stdin", "--unique", "-s", "_"], {
		input: "Draft Title\nDraft Title\nŁódź\n",
	});
	assert.strictEqual(stdinExplicit.status, 0);
	assert.deepStrictEqual(stdinExplicit.stdout.trim().split("\n"), [
		"draft_title",
		"draft_title_2",
		"lodz",
	]);

	const stdinImplicit = runCli(["--json"], {
		input: "One\r\nTwo Café\r\n",
	});
	assert.strictEqual(stdinImplicit.status, 0);
	assert.deepStrictEqual(JSON.parse(stdinImplicit.stdout), [
		{ input: "One", slug: "one" },
		{ input: "Two Café", slug: "two-cafe" },
	]);
});

test("CLI --rename with --dry-run, extension preservation, --unique, and conflict safety", () => {
	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "slugify-test-"));
	try {
		const f1 = path.join(tmpDir, "My Draft Report (2026).PDF");
		const f2 = path.join(tmpDir, "Duplicate File.txt");
		const f3 = path.join(tmpDir, "Duplicate File!.txt");
		const f4 = path.join(tmpDir, "already-slug.md");

		fs.writeFileSync(f1, "pdf");
		fs.writeFileSync(f2, "a");
		fs.writeFileSync(f3, "b");
		fs.writeFileSync(f4, "md");

		const dry = runCli(["--rename", "--dry-run", "--json", f1, f4]);
		assert.strictEqual(dry.status, 0);
		const dryParsed = JSON.parse(dry.stdout);
		assert.strictEqual(dryParsed[0].to, path.join(tmpDir, "my-draft-report-2026.PDF"));
		assert.strictEqual(dryParsed[0].dryRun, true);
		assert.strictEqual(dryParsed[0].renamed, false);
		assert.strictEqual(dryParsed[1].unchanged, true);
		assert.ok(fs.existsSync(f1), "dry-run must not remove original file");
		assert.ok(!fs.existsSync(dryParsed[0].to), "dry-run must not create target file");

		// Conflict without --unique should fail cleanly
		const conflict = runCli(["--rename", f2, f3]);
		assert.notStrictEqual(conflict.status, 0);
		assert.ok(fs.existsSync(f3), "conflict must not clobber colliding source");

		// Rename with --unique succeeds and preserves extensions
		const renamed = runCli(["--rename", "--unique", f1, f2, f3, f4]);
		assert.strictEqual(renamed.status, 0);
		assert.ok(fs.existsSync(path.join(tmpDir, "my-draft-report-2026.PDF")));
		assert.ok(fs.existsSync(path.join(tmpDir, "duplicate-file.txt")));
		assert.ok(fs.existsSync(path.join(tmpDir, "duplicate-file-2.txt")));
		assert.ok(fs.existsSync(f4));
		assert.ok(!fs.existsSync(f1));
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});

test("CLI error handling on invalid flags or missing files", () => {
	assert.notStrictEqual(runCli(["--unknown-flag"]).status, 0);
	assert.notStrictEqual(runCli(["-m", "0", "abc"]).status, 0);
	assert.notStrictEqual(runCli(["--dry-run", "abc"]).status, 0);
	assert.notStrictEqual(runCli(["--rename", "/nonexistent/file.txt"]).status, 0);
	assert.notStrictEqual(runCli([], { input: "" }).status, 0);
});

function main() {
	let failed = 0;
	for (const { name, fn } of tests) {
		try {
			fn();
			console.log(`PASS ${name}`);
		} catch (err) {
			failed++;
			console.error(`FAIL ${name}`);
			console.error(err);
		}
	}
	console.log(`\n${tests.length - failed}/${tests.length} tests passed`);
	if (failed > 0) process.exit(1);
}

main();
