"use strict";

const assert = require("assert");
const { slugify } = require("./slugify.js");

function main() {
	assert.strictEqual(slugify("Hello, World!", "-"), "hello-world");
	assert.strictEqual(slugify("  extra   spaces  ", "-"), "extra-spaces");
	assert.strictEqual(slugify("Héllo, Wörld! Ünïcödé tëst", "-"), "hello-world-unicode-test");
	assert.strictEqual(slugify("Café", "-"), "cafe");
	assert.strictEqual(slugify("naïve résumé", "_"), "naive_resume");
	assert.strictEqual(slugify("already-a-slug", "-"), "already-a-slug");
	assert.strictEqual(slugify("multiple---dashes", "-"), "multiple-dashes");
	assert.strictEqual(slugify("123 Numbers 456", "-"), "123-numbers-456");
	assert.strictEqual(slugify("", "-"), "");

	console.log("ok");
}

main();
