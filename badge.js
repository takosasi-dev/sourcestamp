// 結果をアイコンのバッジと tooltip に出す(仕様書 §9.6)。どれも tabId を付けてそのタブだけに出す。
// バッジは 2 秒後に消す。タブが閉じられていて出せないときは何もしない。
const COLORS = { ok: "#2e7d32", partial: "#ef6c00", error: "#c62828" };
const CLEAR_MS = 2000;
// tabId → バッジを消すタイマー。続けて出すとき前のタイマーを取り消す(前の分で新しいバッジが早く消えないように)。
// service worker が止まると Map ごと消えるが、そのときはタイマーも一緒に消えているので害は無い
const clearTimers = new Map();

// kind: "ok" | "partial" | "error"。title は tooltip の文
export async function showResult(tabId, kind, title) {
	if (typeof tabId !== "number" || tabId < 0) return; // tabId なしで出すと全部のタブに効いてしまう
	try {
		await chrome.action.setBadgeBackgroundColor({ tabId, color: COLORS[kind] });
		await chrome.action.setBadgeText({ tabId, text: kind === "error" ? "ERR" : "OK" });
		await chrome.action.setTitle({ tabId, title });
		clearTimeout(clearTimers.get(tabId));
		clearTimers.set(
			tabId,
			setTimeout(() => {
				clearTimers.delete(tabId);
				chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {});
			}, CLEAR_MS),
		);
	} catch {
		// タブが閉じられた
	}
}
