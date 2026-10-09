// 設定ページの処理。保存済みの設定を欄に入れ、壊れた値・無効な項目を出し、見本 3 件の出力を欄の値でその場で作る。
// 保存は欄の値が検査を通ったときだけ(壊れた保存値を勝手に上書きしない)。DOM には textContent と value だけで入れる(INV-7)。
import { formatSourceLine } from "./format.js";
import { loadSettings, saveSettings, validateSettings, localDate } from "./settings.js";

// 仕様書 §9.1 (h) の V-1・V-2・V-8
const SAMPLES = [
	["V-1", { title: "Example Domain", url: "https://example.com/" }],
	["V-2", { title: "Array[0] と [[x]]", url: "https://example.com/a" }],
	["V-8", { title: "T", url: "https://example.com/a?utm_source=x&id=3&utm_medium=y#top" }],
];

const $ = (id) => document.getElementById(id);

function readForm() {
	return {
		schemaVersion: 1,
		bullet: $("bullet").checked,
		includeDate: $("includeDate").checked,
		stripParams: $("stripParams")
			.value.split("\n")
			.map((s) => s.trim())
			.filter((s) => s !== ""),
		quoteMaxChars: $("quoteMaxChars").valueAsNumber,
	};
}

function renderSamples(settings) {
	const list = $("samples");
	list.replaceChildren();
	for (const [id, input] of SAMPLES) {
		const r = formatSourceLine({ ...input, date: localDate() }, settings);
		const li = document.createElement("li");
		const label = document.createElement("span");
		label.className = "label";
		label.textContent = `${id}: ${input.title} / ${input.url}`;
		const code = document.createElement("code");
		code.textContent = r.ok ? r.line : `(エラー ${r.error})`;
		li.append(label, code);
		list.append(li);
	}
}

// 欄の値を確かめて見本を作り直す。→ 保存してよい設定 | null
function check() {
	const form = readForm();
	const { settings, invalidParams } = validateSettings(form);
	const quoteOk = Number.isInteger(form.quoteMaxChars) && form.quoteMaxChars >= 0;
	$("invalid").hidden = invalidParams.length === 0;
	$("invalid").textContent = `無効(保存できない): ${invalidParams.join("  ")}`;
	$("quoteError").hidden = quoteOk;
	renderSamples(settings);
	return invalidParams.length === 0 && quoteOk ? settings : null;
}

function showWarnings(lines) {
	const list = $("warnings");
	list.replaceChildren(
		...lines.map((text) => {
			const li = document.createElement("li");
			li.textContent = text;
			return li;
		}),
	);
	list.hidden = lines.length === 0;
}

async function init() {
	const { settings, warnings, invalidParams } = await loadSettings();
	$("bullet").checked = settings.bullet;
	$("includeDate").checked = settings.includeDate;
	// 無効な項目も欄に残し、直せるようにする(保存値は保存を押すまで変えない)
	$("stripParams").value = [...settings.stripParams, ...invalidParams].join("\n");
	$("quoteMaxChars").value = String(settings.quoteMaxChars);
	const notes = [...warnings];
	if (invalidParams.length > 0) notes.push(`保存されている stripParams に無効な項目があり、無視しています: ${invalidParams.join("  ")}`);
	showWarnings(notes);
	check();
}

$("form").addEventListener("input", () => {
	$("status").textContent = "";
	check();
});

$("form").addEventListener("submit", async (e) => {
	e.preventDefault();
	const status = $("status");
	const settings = check();
	status.className = "";
	if (!settings) {
		status.textContent = "保存していない。赤い所を直してください";
		return;
	}
	try {
		await saveSettings(settings);
		showWarnings([]);
		status.className = "ok";
		status.textContent = "保存した";
	} catch {
		status.textContent = "保存できなかった";
	}
});

init();
