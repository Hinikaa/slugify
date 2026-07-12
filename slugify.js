#!/usr/bin/env node
// Slugify/transliterate text for filenames and URLs. Unicode diacritic
// stripping via NFKD normalization -- built into every JS string, no
// transliteration library needed for the common Latin-script case.
"use strict";

function slugify(text, separator) {
	return text
		.normalize("NFKD")            // decompose "é" into "e" + combining acute accent
		.replace(/\p{Mn}/gu, "")      // strip the combining marks (Unicode category Mn), leaving plain "e"
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, separator)
		.replace(new RegExp(`^\\${separator}+|\\${separator}+$`, "g"), "");
}

function readStdin() {
	return new Promise((resolve) => {
		let data = "";
		process.stdin.setEncoding("utf8");
		process.stdin.on("data", (chunk) => (data += chunk));
		process.stdin.on("end", () => resolve(data));
	});
}

async function main(argv) {
	let separator = "-";
	let useStdin = false;
	const words = [];

	for (let i = 0; i < argv.length; i++) {
		if (argv[i] === "--separator" || argv[i] === "-s") separator = argv[++i];
		else if (argv[i] === "--stdin") useStdin = true;
		else words.push(argv[i]);
	}

	if (useStdin) {
		const lines = (await readStdin()).split("\n").filter((l) => l.length > 0);
		for (const line of lines) {
			console.log(slugify(line, separator));
		}
		return;
	}

	if (words.length === 0) {
		console.error("usage: slugify <text...> [--separator CHAR]  |  echo <text> | slugify --stdin");
		process.exit(1);
	}

	console.log(slugify(words.join(" "), separator));
}

if (require.main === module) {
	main(process.argv.slice(2));
}

module.exports = { slugify };
