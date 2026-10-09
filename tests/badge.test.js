// badge.js のテスト(全体レビュー 1-2)。偽の chrome.action と node:test の偽の時計で、バッジを消すタイマーをタブごとに取り消すことを確かめる。
// 実行: sourcestamp フォルダで `node --test tests/`
import test, { mock } from "node:test";
import assert from "node:assert/strict";

const shown = new Map(); // tabId → バッジの文字
globalThis.chrome = {
	action: {
		setBadgeBackgroundColor: async () => {},
		setBadgeText: async ({ tabId, text }) => void shown.set(tabId, text),
		setTitle: async () => {},
	},
};
const { showResult } = await import("../badge.js");

test("1-2: 1.5 秒あけて 2 回出すと、2 回目のバッジは 2 回目から 2 秒残る。ほかのタブのタイマーは取り消さない", async () => {
	mock.timers.enable({ apis: ["setTimeout"] });
	try {
		await showResult(1, "ok", "a");
		await showResult(2, "ok", "b");
		mock.timers.tick(1500);
		await showResult(1, "error", "c");
		mock.timers.tick(600); // 1 回目から 2.1 秒
		assert.equal(shown.get(1), "ERR", "1 回目のタイマーで 2 回目のバッジが消えた");
		assert.equal(shown.get(2), "", "タブ 2 は自分のタイマーで消える");
		mock.timers.tick(1400); // 2 回目から 2 秒
		assert.equal(shown.get(1), "");
	} finally {
		mock.timers.reset();
	}
});
