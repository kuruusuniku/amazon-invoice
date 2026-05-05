/**
 * 適格証明書PDFダウンローダー
 *
 * Playwrightの request.get はAmazonのリダイレクトで内部URLパースエラーを起こすため、
 * download イベント方式でPDFを取得する。
 */

import type { BrowserContext } from "playwright";
import type { FilteredOrder } from "./types.js";
import { wait } from "./browser.js";
import path from "path";
import { mkdirSync, existsSync } from "fs";

/**
 * フィルタ済み注文の適格証明書PDFを一括ダウンロード
 */
export async function downloadInvoices(
  context: BrowserContext,
  orders: FilteredOrder[],
  outputDir: string
): Promise<void> {
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }

  const page = await context.newPage();
  let successCount = 0;
  let failCount = 0;

  try {
    for (let i = 0; i < orders.length; i++) {
      const order = orders[i];
      const fileName = buildFileName(order);
      const filePath = path.join(outputDir, fileName);

      console.log(
        `  [${i + 1}/${orders.length}] ${order.orderId} -> ${fileName}`
      );

      try {
        const downloaded = await downloadFromDetailPage(page, order.orderId, filePath);
        if (downloaded) {
          successCount++;
        } else {
          console.log(`    -> PDFリンクが見つかりません (スキップ)`);
          failCount++;
        }
      } catch (err) {
        console.error(`    -> ダウンロードエラー: ${err}`);
        failCount++;
      }

      await wait(2000 + Math.random() * 1500);
    }
  } finally {
    await page.close();
  }

  console.log(`\n  成功: ${successCount}件, 失敗: ${failCount}件`);
}

/**
 * PDFファイル名を生成
 * フォーマット: {注文日}_{注文ID}_{金額}.pdf
 */
function buildFileName(order: FilteredOrder): string {
  const date = order.orderDate.replace(/-/g, "");
  const amount = order.totalAmount.toString();
  const safeOrderId = order.orderId.replace(/[/\\:*?"<>|]/g, "_");
  return `${date}_${safeOrderId}_${amount}.pdf`;
}

/**
 * 注文詳細ページから「領収書等」ポップオーバーを開き、
 * 「明細書／適格請求書」リンクをクリックしてダウンロードイベントで取得
 */
async function downloadFromDetailPage(
  page: import("playwright").Page,
  orderId: string,
  outputPath: string
): Promise<boolean> {
  const detailUrl = `https://www.amazon.co.jp/gp/your-account/order-details?orderID=${orderId}`;
  await page.goto(detailUrl, { waitUntil: "domcontentloaded" });
  await wait(2000);

  // 「領収書等」ポップオーバートリガーをクリック
  const trigger =
    (await page.$('span[data-action="a-popover"]:has-text("領収書")')) ||
    (await page.$('a.a-popover-trigger:has-text("領収書")'));

  if (!trigger) {
    console.log(`    -> 「領収書等」ボタンが見つかりません`);
    return false;
  }

  await trigger.click();
  await wait(1500);

  // ポップオーバー内から適格請求書のPDFリンクを探す
  const invoiceLink = await page.$(
    'a[href*="/documents/download"][href*="invoice"]'
  );

  if (!invoiceLink) {
    // テキストベースのフォールバック
    const altLink = await page.$(
      [
        '.a-popover a:has-text("適格請求書")',
        '.a-popover a:has-text("明細書")',
        '.a-popover a:has-text("適格証明書")',
      ].join(", ")
    );

    if (!altLink) {
      // 最終フォールバック: 印刷可能な注文概要をPDF変換
      const printLink = await page.$('a[href*="summary/print"]');
      if (printLink) {
        const href = await printLink.getAttribute("href");
        if (href) {
          const printUrl = href.startsWith("http")
            ? href
            : `https://www.amazon.co.jp${href}`;
          await page.goto(printUrl, { waitUntil: "domcontentloaded" });
          await wait(2000);
          const pdfBuffer = await page.pdf({ format: "A4" });
          await Bun.write(outputPath, pdfBuffer);
          console.log(`    -> 保存完了 (注文概要PDF変換)`);
          return true;
        }
      }
      return false;
    }

    // altLink をダウンロードイベント方式で取得
    try {
      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 10000 }),
        altLink.click(),
      ]);
      await download.saveAs(outputPath);
      console.log(`    -> 保存完了`);
      return true;
    } catch {
      console.log(`    -> ダウンロードイベント取得失敗`);
      return false;
    }
  }

  // ダウンロードイベントを待ちながらクリック
  try {
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 10000 }),
      invoiceLink.click(),
    ]);
    await download.saveAs(outputPath);
    console.log(`    -> 保存完了`);
    return true;
  } catch {
    console.log(`    -> ダウンロードイベント取得失敗`);
    return false;
  }
}
