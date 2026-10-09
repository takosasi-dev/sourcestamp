// 設定(chrome.storage.local のキー settings)の既定値・検査・読み込み・保存(仕様書 §9.4)。
// 読めない・形が違う値は上書きせず、その欄だけ既定値で動かして警告を返す。storage への書き込みはこのファイルの saveSettings だけ(AC-5)。
import { DEFAULT_STRIP_PARAMS, STRIP_PARAM_RE } from "./format.js";

// §8.6 の仮決め: {{BULLET_DEFAULT}} = true、{{QUOTE_MAX_CHARS}} = 0(上限なし)。根拠は NOTES.md
export const DEFAULTS = Object.freeze({
	schemaVersion: 1,
	bullet: true,
	includeDate: false,
	stripParams: DEFAULT_STRIP_PARAMS,
	quoteMaxChars: 0,
});

// → { settings, warnings: string[], invalidParams: string[] }。chrome.* を使わない(テストで呼ぶ)
export function validateSettings(raw) {
	const settings = { ...DEFAULTS, stripParams: [...DEFAULTS.stripParams] };
	const warnings = [];
	const invalidParams = [];
	if (raw === undefined) return { settings, warnings, invalidParams };
	if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
		warnings.push("保存されている設定の形が違うので、すべて既定値で動いています");
		return { settings, warnings, invalidParams };
	}
	if (raw.schemaVersion !== 1) {
		warnings.push(`schemaVersion が 1 でない(${JSON.stringify(raw.schemaVersion)})ので、すべて既定値で動いています`);
		return { settings, warnings, invalidParams };
	}
	for (const key of ["bullet", "includeDate"]) {
		if (typeof raw[key] === "boolean") settings[key] = raw[key];
		else warnings.push(`${key} が true / false でないので既定値で動いています`);
	}
	if (Number.isInteger(raw.quoteMaxChars) && raw.quoteMaxChars >= 0) settings.quoteMaxChars = raw.quoteMaxChars;
	else warnings.push("quoteMaxChars が 0 以上の整数でないので既定値で動いています");
	if (Array.isArray(raw.stripParams)) {
		settings.stripParams = [];
		for (const p of raw.stripParams) {
			if (typeof p === "string" && STRIP_PARAM_RE.test(p)) settings.stripParams.push(p);
			else invalidParams.push(String(p));
		}
	} else {
		warnings.push("stripParams が配列でないので既定値で動いています");
	}
	return { settings, warnings, invalidParams };
}

// includeDate で付ける今日の日付。PC のローカルの日付(INV-11。UTC にしない)
export function localDate(d = new Date()) {
	const pad = (n) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export async function loadSettings() {
	const { settings } = await chrome.storage.local.get("settings");
	return validateSettings(settings);
}

// 検査を通った物だけを渡すこと(設定ページが validateSettings で確かめてから呼ぶ)
export async function saveSettings(settings) {
	await chrome.storage.local.set({ settings });
}
