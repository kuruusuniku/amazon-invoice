/**
 * Amazon適格証明書（インボイス）自動取得ツール
 *
 * 使い方:
 *   bun run fetch -- --year 2025 --card 1234
 *   bun run fetch -- --year 2025 --card 1234 --list-only
 *   bun run fetch -- --year 2025 --card 1234 --start-month 4 --end-month 6
 */

import { program } from "commander";
import { fetchOrders } from "./scraper.js";
import { filterByCard, collectAllCards } from "./filter.js";
import { downloadInvoices } from "./downloader.js";
import { exportCsv } from "./csv.js";
import { createContext } from "./browser.js";
import type { FilteredOrder } from "./types.js";
import path from "path";

program
  .requiredOption("--year <year>", "対象年 (例: 2025)", parseInt)
  .option("--card <last4>", "カード下4桁 (例: 1234)")
  .option("--all", "全カードの注文を取得（カードフィルタなし）", false)
  .option("--start-month <month>", "開始月 (1-12)", parseInt)
  .option("--end-month <month>", "終了月 (1-12)", parseInt)
  .option("--list-only", "CSV出力のみ（PDFダウンロードしない）", false)
  .option("--output <dir>", "出力ディレクトリ", "./output")
  .parse();

const opts = program.opts();

if (!opts.card && !opts.all) {
  console.error("エラー: --card <下4桁> または --all を指定してください。");
  process.exit(1);
}

async function main() {
  const isAllMode = opts.all;
  const label = isAllMode ? "all" : opts.card;
  const outputDir = path.resolve(opts.output);
  await Bun.write(path.join(outputDir, ".gitkeep"), ""); // ensure dir exists

  console.log(`=== Amazon適格証明書 自動取得ツール ===`);
  console.log(`対象年: ${opts.year}`);
  console.log(`モード: ${isAllMode ? "全カード" : `カード下4桁 ${opts.card}`}`);
  if (opts.startMonth) console.log(`開始月: ${opts.startMonth}月`);
  if (opts.endMonth) console.log(`終了月: ${opts.endMonth}月`);
  console.log(`出力先: ${outputDir}`);
  console.log("");

  // ブラウザコンテキスト作成
  const { context, browser } = await createContext();

  try {
    // 1. 注文一覧を取得
    console.log("注文一覧を取得中...");
    const allOrders = await fetchOrders(context, opts.year);
    console.log(`  全注文数: ${allOrders.length}件`);

    let filtered: FilteredOrder[];

    if (isAllMode) {
      // --all: カードフィルタなし、全注文を対象にする
      console.log("\n全注文のカード情報を取得中...");
      filtered = await collectAllCards(context, allOrders, {
        startMonth: opts.startMonth,
        endMonth: opts.endMonth,
      });
      console.log(`  対象注文: ${filtered.length}件`);
    } else {
      // カード下4桁でフィルタ
      console.log(`\nカード下4桁 "${opts.card}" でフィルタ中...`);
      filtered = await filterByCard(context, allOrders, opts.card, {
        startMonth: opts.startMonth,
        endMonth: opts.endMonth,
      });
      console.log(`  一致した注文: ${filtered.length}件`);
    }

    if (filtered.length === 0) {
      console.log("\n対象の注文が見つかりませんでした。");
      return;
    }

    // 3. CSV出力
    const csvPath = path.join(outputDir, `amazon_${opts.year}_${label}.csv`);
    await exportCsv(filtered, csvPath);
    console.log(`\nCSV出力完了: ${csvPath}`);

    // 4. PDFダウンロード
    if (!opts.listOnly) {
      console.log("\n明細書PDFをダウンロード中...");
      const pdfDir = path.join(outputDir, `pdfs_${opts.year}_${label}`);
      await downloadInvoices(context, filtered, pdfDir);
      console.log(`\nPDFダウンロード完了: ${pdfDir}`);
    }

    console.log("\n=== 完了 ===");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("エラー:", err);
  process.exit(1);
});
