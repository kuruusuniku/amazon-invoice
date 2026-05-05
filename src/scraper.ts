/**
 * Amazon注文一覧スクレイパー
 *
 * 購入履歴ページからページネーションしつつ全注文を取得する。
 *
 * 注文カード構造（2025年時点）:
 *   .order-card
 *     span.a-color-secondary.a-text-caps  "注文日"
 *     span.a-size-base.a-color-secondary  "2025年12月26日"
 *     span.a-color-secondary.a-text-caps  "合計"
 *     span.a-size-base.a-color-secondary  "￥3,300"
 *     span.a-color-secondary              "249-8845997-1211019"  (注文番号)
 *     .yohtmlc-product-title              商品名
 *     a[href*="order-details"]            注文詳細リンク
 */

import type { BrowserContext } from "playwright";
import type { Order } from "./types.js";
import { wait } from "./browser.js";

const BASE_URL = "https://www.amazon.co.jp/your-orders/orders";
const PAGE_SIZE = 10;

/**
 * 指定年の全注文を取得
 */
export async function fetchOrders(
  context: BrowserContext,
  year: number
): Promise<Order[]> {
  const allOrders: Order[] = [];
  let startIndex = 0;
  let hasMore = true;

  const page = await context.newPage();

  try {
    while (hasMore) {
      const url = `${BASE_URL}?timeFilter=year-${year}&startIndex=${startIndex}`;
      console.log(`  ページ取得中: startIndex=${startIndex}`);

      await page.goto(url, { waitUntil: "domcontentloaded" });
      await wait(2000);

      // ログインが必要な場合の検出
      const currentUrl = page.url();
      if (currentUrl.includes("/ap/signin") || currentUrl.includes("/ap/mfa")) {
        console.error(
          "\nログインセッションが切れています。`bun run login` で再ログインしてください。"
        );
        process.exit(1);
      }

      // 注文カードを取得
      const orders = await extractOrdersFromPage(page);

      if (orders.length === 0) {
        hasMore = false;
      } else {
        allOrders.push(...orders);
        startIndex += PAGE_SIZE;

        // 次のページがあるか確認
        const nextButton = await page.$(".a-pagination .a-last:not(.a-disabled) a");
        if (!nextButton) {
          hasMore = false;
        }
      }

      await wait();
    }
  } finally {
    await page.close();
  }

  return allOrders;
}

/**
 * ページ内の注文情報を抽出
 */
async function extractOrdersFromPage(page: import("playwright").Page): Promise<Order[]> {
  const orders = await page.evaluate(() => {
    const results: Array<{
      orderId: string;
      orderDate: string;
      totalAmount: number;
      totalAmountStr: string;
      items: string[];
      detailUrl: string;
    }> = [];

    const orderCards = document.querySelectorAll(".order-card");

    for (const card of orderCards) {
      try {
        // ラベルと値のペアを構造的に取得
        // 「注文日」ラベルの次の兄弟要素に日付、「合計」の次に金額
        const labels = card.querySelectorAll("span.a-color-secondary.a-text-caps");
        let dateText = "";
        let amountText = "";

        for (const label of labels) {
          const labelText = label.textContent?.trim() || "";
          // ラベルの親divの次の兄弟divに値がある
          const parentRow = label.closest(".a-row");
          const valueRow = parentRow?.nextElementSibling;
          const value = valueRow?.querySelector("span")?.textContent?.trim() || "";

          if (labelText === "注文日") {
            dateText = value;
          } else if (labelText === "合計") {
            amountText = value;
          }
        }

        // 日付パース: "2025年12月26日" -> "2025-12-26"
        const dateMatch = dateText.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
        const orderDate = dateMatch
          ? `${dateMatch[1]}-${dateMatch[2].padStart(2, "0")}-${dateMatch[3].padStart(2, "0")}`
          : dateText;

        // 金額パース: "￥3,300" -> 3300
        const amountMatch = amountText.match(/[￥¥]([0-9,]+)/);
        const totalAmount = amountMatch
          ? parseInt(amountMatch[1].replace(/,/g, ""), 10)
          : 0;
        const totalAmountStr = amountText || `¥${totalAmount.toLocaleString()}`;

        // 注文番号: "注文番号"ラベルの後のspan
        const orderNumberLabel = Array.from(labels).find(
          (l) => l.textContent?.trim() === "注文番号"
        );
        let orderId = "";
        if (orderNumberLabel) {
          const parentRow = orderNumberLabel.closest(".a-row");
          // 同じ行内の別のspan
          const spans = parentRow?.querySelectorAll("span.a-color-secondary");
          for (const s of spans || []) {
            const t = s.textContent?.trim() || "";
            if (t.match(/^\d{3}-\d{7}-\d{7}$/)) {
              orderId = t;
              break;
            }
          }
        }
        // フォールバック: テキスト全体から注文番号を探す
        if (!orderId) {
          const textContent = card.textContent || "";
          const idMatch = textContent.match(/(\d{3}-\d{7}-\d{7})/);
          orderId = idMatch?.[1] || "";
        }

        if (!orderId) continue;

        // 商品名
        const itemElements = card.querySelectorAll(".yohtmlc-product-title");
        const items: string[] = [];
        for (const el of itemElements) {
          const text = el.textContent?.trim();
          if (text) items.push(text);
        }

        // 注文詳細URL
        const detailLink = card.querySelector(
          'a[href*="order-details"]'
        ) as HTMLAnchorElement | null;
        const detailUrl = detailLink?.href || "";

        results.push({
          orderId,
          orderDate,
          totalAmount,
          totalAmountStr,
          items: items.length > 0 ? items : ["(商品名取得不可)"],
          detailUrl,
        });
      } catch {
        // 個別の注文で失敗しても続行
      }
    }

    return results;
  });

  return orders;
}
