// settings.js の validateSettings(§9.4 の検査)と localDate(INV-11)のテスト。chrome.* を使う関数は呼ばない。
import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULTS, validateSettings, localDate } from "../settings.js";

const plain = (s) => JSON.parse(JSON.stringify(s));

test("保存値が無ければ既定値で警告なし", () => {
	const r = validateSettings(undefined);
	assert.deepEqual(plain(r.settings), plain(DEFAULTS));
	assert.deepEqual(r.warnings, []);
	assert.deepEqual(plain(DEFAULTS), { schemaVersion: 1, bullet: true, includeDate: false, stripParams: ["utm_*"], quoteMaxChars: 0 });
});

test("形が違う・schemaVersion が違うなら全部既定値で警告", () => {
	for (const raw of [null, [], "x", 3, { schemaVersion: 2, bullet: false }]) {
		const r = validateSettings(raw);
		assert.deepEqual(plain(r.settings), plain(DEFAULTS), JSON.stringify(raw));
		assert.equal(r.warnings.length, 1, JSON.stringify(raw));
	}
});

test("正しい値はそのまま使う", () => {
	const raw = { schemaVersion: 1, bullet: false, includeDate: true, stripParams: ["utm_*", "ref", "fbclid"], quoteMaxChars: 500 };
	const r = validateSettings(raw);
	assert.deepEqual(r.settings, raw);
	assert.deepEqual(r.warnings, []);
	assert.deepEqual(r.invalidParams, []);
});

test("欄ごとの誤りはその欄だけ既定値。stripParams の無効な項目は無視して並べる", () => {
	const r = validateSettings({ schemaVersion: 1, bullet: "yes", includeDate: true, stripParams: ["ref", "*", "a b", "x**", 7, "gclid*"], quoteMaxChars: -1 });
	assert.equal(r.settings.bullet, true);
	assert.equal(r.settings.includeDate, true);
	assert.equal(r.settings.quoteMaxChars, 0);
	assert.deepEqual(r.settings.stripParams, ["ref", "gclid*"]);
	assert.deepEqual(r.invalidParams, ["*", "a b", "x**", "7"]);
	assert.equal(r.warnings.length, 2);
	assert.equal(validateSettings({ schemaVersion: 1, bullet: true, includeDate: false, stripParams: [], quoteMaxChars: 1.5 }).warnings.length, 1);
});

test("既定値の配列は書き換えられない(呼ぶたびに写しを返す)", () => {
	validateSettings(undefined).settings.stripParams.push("x");
	assert.deepEqual(validateSettings(undefined).settings.stripParams, ["utm_*"]);
});

test("localDate はローカルの YYYY-MM-DD", () => {
	assert.equal(localDate(new Date(2026, 0, 2, 23, 59)), "2026-01-02");
	assert.equal(localDate(new Date(2026, 9, 6, 0, 1)), "2026-10-06");
});
