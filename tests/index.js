// `node --test tests/` の入口。Node 24 はフォルダの引数をテストのファイルに広げず、フォルダを 1 つのモジュール(tests/index.js)として動かすため、ここで全部を読み込む。
// `node --test`(引数なし)や `node --test tests/*.test.js` のときは、このファイルは使われない。
import "./format.test.js";
import "./settings.test.js";
import "./static.test.js";
import "./badge.test.js";
