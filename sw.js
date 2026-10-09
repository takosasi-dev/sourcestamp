// SourceStamp の service worker。アイコン・右クリック 2 項目・ショートカット 2 つを受けて流れを組み立てる(仕様書 §2・§9.3)。
// タブの URL・題(引用つきなら選んだ文字)から出典行を作り、クリップボードに書いて結果をバッジに出す。
// URL・題・選んだ文字は保存しない。console にも出さない(INV-3)。
import { formatSourceLine, formatQuote } from "./format.js";
import { loadSettings, localDate } from "./settings.js";
import { writeClipboard } from "./clipboard.js";
import { showResult } from "./badge.js";

const MENU_LINE = "ss-line";
const MENU_QUOTE = "ss-quote";

chrome.runtime.onInstalled.addListener(async () => {
	await chrome.contextMenus.removeAll();
	chrome.contextMenus.create({ id: MENU_LINE, title: "出典をコピー", contexts: ["page", "selection"] });
	chrome.contextMenus.create({ id: MENU_QUOTE, title: "出典と選んだ文字をコピー", contexts: ["selection"] });
});

chrome.action.onClicked.addListener((tab) => run(tab, false, null));

chrome.contextMenus.onClicked.addListener((info, tab) => {
	if (info.menuItemId === MENU_LINE || info.menuItemId === MENU_QUOTE) run(tab, info.menuItemId === MENU_QUOTE, info);
});

chrome.commands.onCommand.addListener(async (command) => {
	if (command !== "copy-source" && command !== "copy-source-quote") return;
	const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
	run(tab, command === "copy-source-quote", null);
});

// ページへ注入する唯一の関数(§9.3)。DOM・選択・フォーカスを変えない(INV-9)。入力欄にフォーカスがあれば読まない(INV-6)
function readSelection(maxChars) {
	const ae = document.activeElement;
	if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.isContentEditable)) return { blocked: "editable" };
	const text = window.getSelection()?.toString() ?? "";
	return { text: maxChars > 0 ? text.slice(0, maxChars * 2 + 1) : text };
}

// → { text } | { reason }。reason は橙の OK の理由。メインフレームだけを読む(allFrames を使わない)
async function readQuoteText(tab, info, maxChars) {
	let result = null;
	try {
		const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readSelection, args: [maxChars] });
		result = res?.result ?? null;
	} catch {
		result = null; // PDF・制限されたページなど
	}
	if (result?.blocked) return { reason: "入力欄は読まない" };
	if (result?.text?.trim()) return { text: result.text };
	// 右クリックからで、入力欄の中でなければ selectionText を使う(iframe の中・PDF など。FR-13)
	if (info && !info.editable && info.selectionText) return { text: info.selectionText };
	return { reason: result ? "選択なし" : "読めないページ" };
}

async function copySource(tab, withQuote, info) {
	const tabId = tab?.id;
	if (!tab?.url) return showResult(tabId, "error", "コピーしていない。URL が取れない");
	const { settings } = await loadSettings();
	const made = formatSourceLine({ title: tab.title, url: tab.url, date: localDate() }, settings);
	if (!made.ok) {
		return showResult(tabId, "error", `コピーしていない。${made.error === "unsupported-scheme" ? "対象外の URL" : "URL が取れない"}`);
	}
	let text = made.line;
	let note = null;
	if (withQuote) {
		const q = await readQuoteText(tab, info, settings.quoteMaxChars);
		const quote = formatQuote(q.text ?? "", settings);
		if (quote.lines.length > 0) text += "\n" + quote.lines.join("\n");
		if (q.reason) note = `出典だけコピーした。${q.reason}`;
		else if (quote.lines.length === 0) note = "出典だけコピーした。選択なし";
		else if (quote.truncated) note = "出典と引用をコピーした。長いので切った";
	}
	const written = await writeClipboard(text).catch(() => ({ ok: false }));
	if (!written.ok) return showResult(tabId, "error", "コピーしていない。書き込み失敗");
	if (note) return showResult(tabId, "partial", note);
	return showResult(tabId, "ok", withQuote ? "出典と引用をコピーした" : "出典をコピーした");
}

async function run(tab, withQuote, info) {
	try {
		await copySource(tab, withQuote, info);
	} catch {
		await showResult(tab?.id, "error", "コピーしていない。予期しない失敗");
	}
}
