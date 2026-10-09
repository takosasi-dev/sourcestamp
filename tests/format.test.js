// format.js のテスト。仕様書 §9.1 (h) の見本 V-1〜V-19、Phase 1 で足した見本(V-20〜)、AC-6・AC-7・AC-8。
// 実行: sourcestamp フォルダで `node --test tests/`
import test from "node:test";
import assert from "node:assert/strict";
import {
	FORMAT_VERSION,
	DEFAULT_STRIP_PARAMS,
	normalizeUrl,
	buildTitle,
	formatSourceLine,
	formatQuote,
	parseSourceLine,
} from "../format.js";

// 見本表の既定の設定
const OPT = { bullet: true, includeDate: false, stripParams: ["utm_*"] };
const line = (title, url, opt = OPT) => formatSourceLine({ title, url }, opt);
const withQuote = (title, url, sel, quoteMaxChars = 0) => {
	const r = line(title, url);
	const q = formatQuote(sel, { quoteMaxChars });
	return [r.line, ...q.lines].join("\n");
};

const V = [
	["V-1", "Example Domain", "https://example.com/", "- [Example Domain](https://example.com/)"],
	["V-2", "Array[0] と [[x]]", "https://example.com/a", "- [Array\\[0\\] と \\[\\[x\\]\\]](https://example.com/a)"],
	["V-3", "C:\\temp の話", "https://example.com/a", "- [C:\\\\temp の話](https://example.com/a)"],
	["V-4", "  一行目\n二行目\tです  ", "https://example.com/a", "- [一行目 二行目 です](https://example.com/a)"],
	["V-5", "", "https://example.com/docs/intro/", "- [example.com/docs/intro](https://example.com/docs/intro/)"],
	["V-6", "https://example.com/", "https://example.com/", "- [example.com](https://example.com/)"],
	[
		"V-7",
		"",
		"https://ja.wikipedia.org/wiki/%E6%97%A5%E6%9C%AC",
		"- [ja.wikipedia.org/wiki/日本](https://ja.wikipedia.org/wiki/%E6%97%A5%E6%9C%AC)",
	],
	["V-8", "T", "https://example.com/a?utm_source=x&id=3&utm_medium=y#top", "- [T](https://example.com/a?id=3#top)"],
	["V-9", "T", "https://example.com/a?utm_source=x", "- [T](https://example.com/a)"],
	["V-10", "T", "https://example.com/a?q=a+b&UTM_Campaign=z", "- [T](https://example.com/a?q=a+b)"],
	["V-11", "T", "https://example.com/a?x=1&&utm_term=t", "- [T](https://example.com/a?x=1)"],
	["V-12", "T", "https://example.com/a?q=%20&&x=utm_source", "- [T](https://example.com/a?q=%20&&x=utm_source)"],
	[
		"V-13",
		"Rust",
		"https://en.wikipedia.org/wiki/Rust_(programming_language)",
		"- [Rust](https://en.wikipedia.org/wiki/Rust_(programming_language))",
	],
	["V-14", "T", "https://example.com/a)b", "- [T](https://example.com/a%29b)"],
];

for (const [id, title, url, expected] of V) {
	test(`${id}: ${JSON.stringify(title)} / ${url}`, () => {
		const r = line(title, url);
		assert.equal(r.ok, true);
		assert.equal(r.line, expected);
	});
}

test("V-5・V-6・V-7 は代わりの題を使ったと返す。V-1 は返さない", () => {
	assert.equal(line("", "https://example.com/docs/intro/").usedFallbackTitle, true);
	assert.equal(line("https://example.com/", "https://example.com/").usedFallbackTitle, true);
	assert.equal(line("", "https://ja.wikipedia.org/wiki/%E6%97%A5%E6%9C%AC").usedFallbackTitle, true);
	assert.equal(line("Example Domain", "https://example.com/").usedFallbackTitle, false);
});

test("V-15: file:// はエラー unsupported-scheme", () => {
	assert.deepEqual(line("T", "file:///E:/a.pdf"), { ok: false, error: "unsupported-scheme" });
});

test("V-16: bullet が false なら記号なし", () => {
	assert.equal(line("Example Domain", "https://example.com/", { ...OPT, bullet: false }).line, "[Example Domain](https://example.com/)");
});

test("V-17: 引用の改行・空行・行末の空白", () => {
	assert.equal(
		withQuote("Example Domain", "https://example.com/", "一行目\r\n\r\n\r\n三行目  \n"),
		"- [Example Domain](https://example.com/)\n  > 一行目\n  >\n  > 三行目",
	);
});

test("V-18: quoteMaxChars で切って印を付ける", () => {
	assert.equal(
		withQuote("Example Domain", "https://example.com/", "あいうえおかき", 5),
		"- [Example Domain](https://example.com/)\n  > あいうえお\n  > …(以下略)",
	);
	assert.equal(formatQuote("あいうえおかき", { quoteMaxChars: 5 }).truncated, true);
});

test("V-19: 空白と改行だけの選択は引用なし", () => {
	assert.equal(withQuote("Example Domain", "https://example.com/", " \n \n"), "- [Example Domain](https://example.com/)");
	assert.deepEqual(formatQuote(" \n \n", { quoteMaxChars: 0 }), { lines: [], truncated: false });
});

// ---- Phase 1 で足した見本(§8.6 の仮決め。NOTES.md の仮決め一覧) ----

test("V-20 (ESCAPE_EXTRA = 無し): バッククォート・<・$・%%・#・__ は逃がさない", () => {
	assert.equal(line("a `x` <int> $5 %% #rust __init__", "https://example.com/a").line, "- [a `x` <int> $5 %% #rust __init__](https://example.com/a)");
});

test("V-21 (SUFFIX_STYLE): includeDate が true なら `)` の直後に（YYYY-MM-DD 確認）", () => {
	const r = formatSourceLine({ title: "Example Domain", url: "https://example.com/", date: "2026-10-06" }, { ...OPT, includeDate: true });
	assert.equal(r.line, "- [Example Domain](https://example.com/)（2026-10-06 確認）");
});

test("V-22 (SUFFIX_STYLE + bullet false + 引用)", () => {
	const r = formatSourceLine({ title: "T", url: "https://example.com/a", date: "2026-01-02" }, { bullet: false, includeDate: true, stripParams: ["utm_*"] });
	assert.equal(r.line, "[T](https://example.com/a)（2026-01-02 確認）");
});

test("V-23 (STRIP_PARAMS_EXTRA = 無し): 既定の一覧は utm_* だけで、実例に多い view・lang は残す", () => {
	assert.deepEqual(DEFAULT_STRIP_PARAMS, ["utm_*"]);
	const url = "https://learn.microsoft.com/en-us/a?view=minecraft-bedrock-stable&lang=en-US&utm_source=x";
	assert.equal(formatSourceLine({ title: "T", url }).line, "- [T](https://learn.microsoft.com/en-us/a?view=minecraft-bedrock-stable&lang=en-US)");
});

test("includeDate が true なのに date が無い・形が違うのは呼び出し側の誤りとして例外", () => {
	assert.throws(() => formatSourceLine({ title: "T", url: "https://example.com/" }, { includeDate: true }), TypeError);
	assert.throws(() => formatSourceLine({ title: "T", url: "https://example.com/", date: "2026/10/06" }, { includeDate: true }), TypeError);
});

test("設定を省くと §9.4 の既定(bullet true・includeDate false・stripParams utm_*)", () => {
	assert.equal(formatSourceLine({ title: "T", url: "https://example.com/a?utm_x=1" }).line, "- [T](https://example.com/a)");
});

test("FORMAT_VERSION は 2(2026-10-06 に (b) 4 の代わりの題の決め方を広げた)", () => assert.equal(FORMAT_VERSION, 2));

// ---- (b)(c)(d) の細かい規則 ----

test("(b) 制御文字は消し、U+00A0 は空白、全角空白は残す", () => {
	assert.equal(buildTitle("a\u0001b\u007fc", "https://example.com/"), "abc");
	assert.equal(buildTitle("a\u00a0\u00a0b", "https://example.com/"), "a b");
	assert.equal(buildTitle("\u3000全角\u3000", "https://example.com/"), "\u3000全角\u3000");
	assert.equal(buildTitle("a\r\nb", "https://example.com/"), "a b");
});

test("(b) 4: http:// を除いた URL と同じ題も代わりの題にする", () => {
	assert.equal(buildTitle("localhost:8765/tests/pages/notitle.html", "http://localhost:8765/tests/pages/notitle.html"), "localhost/tests/pages/notitle.html");
});

// v2: Chrome は題の無いページの tab.title に、URL を表示用に整えた物(http:// を省く・ホストだけなら末尾の / を省く・%20 や
// UTF-8 の % を戻す)を入れる(窓なし Chrome 154 で http://localhost:8799/ → "localhost:8799"、/a%20b.html → "…/a b.html")
const V2 = [
	["V2-1 ホストだけ・末尾の / を省いた題", "localhost:8799", "http://localhost:8799/", "- [localhost](http://localhost:8799/)"],
	["V2-2 %20 を空白に戻した題", "localhost:8799/a b.html", "http://localhost:8799/a%20b.html", "- [localhost/a b.html](http://localhost:8799/a%20b.html)"],
	["V2-3 https は残り、末尾の / を省いた題", "https://example.com", "https://example.com/", "- [example.com](https://example.com/)"],
	["V2-4 UTF-8 の % を戻した題", "ja.wikipedia.org/wiki/日本", "https://ja.wikipedia.org/wiki/%E6%97%A5%E6%9C%AC", "- [ja.wikipedia.org/wiki/日本](https://ja.wikipedia.org/wiki/%E6%97%A5%E6%9C%AC)"],
	["V2-5 パスの末尾の / を省いた題", "example.com/docs/", "https://example.com/docs/", "- [example.com/docs](https://example.com/docs/)"],
	["V2-6 全角空白だけの題", "　　", "https://example.com/a", "- [example.com/a](https://example.com/a)"],
];

for (const [id, title, url, expected] of V2) {
	test(`${id}: 代わりの題にする`, () => {
		const r = line(title, url);
		assert.equal(r.line, expected);
		assert.equal(r.usedFallbackTitle, true);
	});
}

test("v2: URL に似ているだけの題・全角空白を含む題はそのまま", () => {
	assert.equal(line("example.com のトップ", "https://example.com/").line, "- [example.com のトップ](https://example.com/)");
	assert.equal(line("localhost:8799/other", "http://localhost:8799/").usedFallbackTitle, false);
	assert.equal(line("　全角　", "https://example.com/").line, "- [　全角　](https://example.com/)");
});

test("(c) 代わりの題もパスの [ ] \\ を逃がし、戻すと制御文字になるパスは元のまま", () => {
	assert.equal(buildTitle("", "https://example.com/a%5Bb%5D%5C"), "example.com/a\\[b\\]\\\\");
	assert.equal(buildTitle("", "https://example.com/a%0Ab"), "example.com/a%0Ab");
	assert.equal(buildTitle("", "https://example.com/%E0%A4%A"), "example.com/%E0%A4%A");
});

test("(d) スキームと壊れた URL", () => {
	for (const u of ["chrome://extensions/", "about:blank", "data:text/plain,a", "blob:https://example.com/x", "javascript:alert(1)"]) {
		assert.deepEqual(normalizeUrl(u, ["utm_*"]), { ok: false, error: "unsupported-scheme" }, u);
	}
	for (const u of ["", "example.com", undefined, null, 123]) {
		assert.deepEqual(normalizeUrl(u, ["utm_*"]), { ok: false, error: "invalid-url" }, String(u));
	}
});

test("(d) 3: 空白・< > の符号化。フラグメントはそのまま付ける", () => {
	assert.equal(normalizeUrl("https://example.com/a b<c>#x y", []).url, "https://example.com/a%20b%3Cc%3E#x%20y");
	assert.equal(normalizeUrl("https://example.com/a?utm_a=1#:~:text=foo", ["utm_*"]).url, "https://example.com/a#:~:text=foo");
});

test("(d) 4: 対応の取れない括弧は全部符号化、取れていればそのまま", () => {
	assert.equal(normalizeUrl("https://example.com/(a", []).url, "https://example.com/%28a");
	assert.equal(normalizeUrl("https://example.com/)(", []).url, "https://example.com/%29%28");
	assert.equal(normalizeUrl("https://example.com/(a)(b)", []).url, "https://example.com/(a)(b)");
});

test("(d) 2: 完全一致の名前・大文字小文字・無効な項目(* だけ等)は無視", () => {
	assert.equal(normalizeUrl("https://example.com/?ref=1&reference=2", ["ref"]).url, "https://example.com/?reference=2");
	assert.equal(normalizeUrl("https://example.com/?REF=1&a=2", ["ref"]).url, "https://example.com/?a=2");
	const u = "https://example.com/?a=1&b=2";
	assert.equal(normalizeUrl(u, ["*", "", "a b", "a**", 5]).url, u);
	assert.equal(normalizeUrl(u, undefined).url, u);
});

// ---- AC-6: 空のタイトルを出さない(3 通り × 10 個の URL) ----

test("AC-6: 空・空白だけ・URL と同じタイトル × 10 URL で `- [](` を出さない", () => {
	const urls = [
		"https://example.com/",
		"https://example.com",
		"http://localhost:8765/tests/pages/notitle.html",
		"https://ja.wikipedia.org/wiki/%E6%97%A5%E6%9C%AC",
		"https://example.com/a?utm_source=x",
		"https://example.com/#frag",
		"https://user:pw@example.com:8443/p/",
		"https://[::1]/x",
		"https://xn--wgv71a119e.jp/",
		"https://example.com/a)b(c",
	];
	let n = 0;
	for (const url of urls) {
		for (const title of ["", "   \t\n ", url]) {
			const r = formatSourceLine({ title, url }, OPT);
			assert.equal(r.ok, true, url);
			assert.ok(!r.line.startsWith("- [("), r.line);
			assert.ok(!r.line.startsWith("- [](") && !r.line.startsWith("[]("), r.line);
			assert.notEqual(r.line[r.line.indexOf("[") + 1], "]", r.line);
			n++;
		}
	}
	assert.equal(n, 30);
});

// ---- AC-7: 当たらない URL は 1 文字も変えない ----

test("AC-7: stripParams に当たらない 20 個の URL は normalizeUrl で変わらない", () => {
	const urls = [
		"https://example.com/",
		"https://example.com/a?q=a+b",
		"https://example.com/a?q=%20",
		"https://example.com/a?q=a=b=c",
		"https://example.com/a?x=1;y=2",
		"https://example.com/a?x=1&&y=2",
		"https://example.com/a?&",
		"https://example.com/a?",
		"https://example.com/a?x=utm_source",
		"https://example.com/a?xutm_source=1",
		"https://example.com/a?utm=1",
		"https://example.com/a?view=minecraft-bedrock-stable&lang=en-US",
		"https://example.com/a#utm_source=1",
		"https://example.com/a?b=2&a=1#x?utm_y=1",
		"https://example.com/a?q=%E6%97%A5+%26",
		"http://example.com:8080/a?p=1&p=2",
		"https://Example.COM/A/?Q=1",
		"https://example.com/a?q=(x)",
		"https://example.com/a?;=;&+=+",
		"https://example.com/%7Euser/?q=~",
	];
	assert.equal(urls.length, 20);
	for (const u of urls) assert.deepEqual(normalizeUrl(u, ["utm_*"]), { ok: true, url: u }, u);
});

// ---- AC-8: 作った行を parseSourceLine で読み戻す ----

const unescape = (s) => s.replace(/\\(.)/g, "$1");

test("AC-8: V-1〜V-14 の出力を parseSourceLine で読むと題と URL が戻る", () => {
	for (const [id, title, url, expected] of V) {
		const p = parseSourceLine(expected);
		assert.ok(p, id);
		const mid = expected.indexOf("](");
		assert.equal(p.title, unescape(expected.slice(3, mid)), id);
		assert.equal(p.url, expected.slice(mid + 2, -1), id);
		assert.equal(p.rest, "", id);
	}
	assert.equal(parseSourceLine("- [Rust](https://en.wikipedia.org/wiki/Rust_(programming_language))").url, "https://en.wikipedia.org/wiki/Rust_(programming_language)");
});

test("AC-8: 既存の形(空のタイトル・* の記号と後ろのメモ)も読む", () => {
	assert.deepEqual(parseSourceLine("- [](https://example.com/)"), { title: "", url: "https://example.com/", rest: "" });
	assert.deepEqual(parseSourceLine("* [a](https://example.com/b) (確認用のメモ)"), { title: "a", url: "https://example.com/b", rest: " (確認用のメモ)" });
});

test("(g) 行頭の空白・+ の記号・記号なし・CRLF・日付部・読めない行", () => {
	assert.deepEqual(parseSourceLine("  + [a\\]b](https://example.com/)\r\n"), { title: "a]b", url: "https://example.com/", rest: "" });
	assert.deepEqual(parseSourceLine("[T](https://example.com/a)（2026-10-06 確認）"), { title: "T", url: "https://example.com/a", rest: "（2026-10-06 確認）" });
	assert.match(parseSourceLine("- [T](https://example.com/a)（2026-10-06 確認）").rest, /\d{4}-\d{2}-\d{2} 確認/);
	assert.equal(parseSourceLine("- [a] (https://example.com/)"), null);
	assert.equal(parseSourceLine("- [a](https://example.com/"), null);
	assert.equal(parseSourceLine("-[a](https://example.com/)"), null);
	assert.equal(parseSourceLine("参考: [a](https://example.com/)"), null);
	assert.equal(parseSourceLine(null), null);
});

test("(g) URL の照合: normalizeUrl を両側に当てると utm_* の有無を同じと見なせる", () => {
	const a = parseSourceLine("- [T](https://example.com/a?utm_source=x&id=3)").url;
	assert.equal(normalizeUrl(a, ["utm_*"]).url, normalizeUrl("https://example.com/a?id=3", ["utm_*"]).url);
});
