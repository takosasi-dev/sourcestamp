// manifest とソースの静的な検査(仕様書 AC-2・AC-3・AC-4・AC-5・AC-19)。仕様書の grep を Node で同じ範囲に当てる。
// このファイル自身が grep に当たらないよう、探す語はつないで作る。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir, skipTestsAndTools) {
	const out = [];
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, e.name);
		const rel = path.relative(ROOT, p).replaceAll("\\", "/");
		if (e.isDirectory()) {
			if (skipTestsAndTools && (rel === "tests" || rel === "tools")) continue;
			out.push(...walk(p, skipTestsAndTools));
		} else out.push(rel);
	}
	return out;
}

// → [ "rel:行番号", ... ]
function grep(re, { exts, skipTestsAndTools }) {
	const hits = [];
	for (const rel of walk(ROOT, skipTestsAndTools).filter((f) => exts.includes(path.extname(f)))) {
		readFileSync(path.join(ROOT, rel), "utf8")
			.split("\n")
			.forEach((line, i) => {
				if (re.test(line)) hits.push(`${rel}:${i + 1}`);
			});
	}
	return hits;
}

test("AC-2: 権限は §9.2 の 5 つ(clipboardWrite は §8.3 で要ると分かったときだけ)。host 権限・content_scripts・popup が無い", () => {
	const m = JSON.parse(readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
	const base = ["activeTab", "scripting", "contextMenus", "offscreen", "storage"];
	const perms = [...m.permissions].sort();
	const ok = [base, [...base, "clipboardWrite"]].some((want) => JSON.stringify([...want].sort()) === JSON.stringify(perms));
	assert.ok(ok, `permissions: ${perms}`);
	for (const key of ["host_permissions", "optional_host_permissions", "content_scripts", "optional_permissions"]) assert.equal(m[key], undefined, key);
	assert.equal(m.action.default_popup, undefined);
	assert.equal(m.background.type, "module");
	assert.equal(m.commands["copy-source"].suggested_key.default, "Alt+Shift+C");
	assert.equal(m.commands["copy-source-quote"].suggested_key.default, "Alt+Shift+Q");
});

test("AC-3: innerHTML・outerHTML・insertAdjacentHTML・document.write が 0 件(tests/ と tools/ を除く)", () => {
	assert.deepEqual(grep(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/, { exts: [".js", ".html"], skipTestsAndTools: true }), []);
});

test("AC-4: 通信と動的 import が 0 件(tests/ と tools/ を除く)", () => {
	assert.deepEqual(grep(/fetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|import\(/, { exts: [".js"], skipTestsAndTools: true }), []);
});

test("AC-5: storage への書き込みは settings.js の 1 か所だけ。sw.js・clipboard.js・offscreen.js・format.js に console の呼び出しが無い", () => {
	const setWord = ["storage", "local", "set"].join(".");
	const hits = grep(new RegExp(setWord.replaceAll(".", "\\.")), { exts: [".js"], skipTestsAndTools: false });
	assert.equal(hits.length, 1, hits.join(" "));
	assert.match(hits[0], /^settings\.js:/);
	const consoleWord = "console" + ".";
	for (const f of ["sw.js", "clipboard.js", "offscreen.js", "format.js"]) {
		assert.ok(!readFileSync(path.join(ROOT, f), "utf8").includes(consoleWord), f);
	}
});

test("AC-19: ページへの注入は sw.js の 1 か所だけ。CSS の注入は 0 件", () => {
	const hits = grep(new RegExp("execute" + "Script"), { exts: [".js"], skipTestsAndTools: false });
	assert.equal(hits.length, 1, hits.join(" "));
	assert.match(hits[0], /^sw\.js:/);
	assert.deepEqual(grep(new RegExp("insert" + "CSS"), { exts: [".js"], skipTestsAndTools: false }), []);
});

test("format.js は import を持たない(兄弟が 1 ファイルだけ写せる)", () => {
	const src = readFileSync(path.join(ROOT, "format.js"), "utf8");
	assert.ok(!/^\s*import\b/m.test(src));
	assert.ok(!/chrome\.[A-Za-z]/.test(src));
	assert.ok(!src.includes("Date("));
});
