/**
 * 注文フィルタ
 *
 * 注文詳細ページを開き、支払いカードの下4桁を確認してフィルタする。
 */

import type { BrowserContext } from "playwright";
import type { Order, FilteredOrder, FilterOptions } from "./types.js";
import { wait } from "./browser.js";

/**
 * 全注文のカード情報を取得（フィルタなし）
 * 各注文の詳細ページを開いて支払い方法を確認し、全てを返す
 */
export async function collectAllCards(
  context: BrowserContext,
  orders: Order[],
  options: FilterOptions = {}
): Promise<FilteredOrder[]> {
  const results: FilteredOrder[] = [];
  const page = await context.newPage();

  let targetOrders = orders;
  if (options.startMonth || options.endMonth) {
    targetOrders = orders.filter((order) => {
      const month = parseInt(order.orderDate.split("-")[1], 10);
      if (options.startMonth && month < options.startMonth) return false;
      if (options.endMonth && month > options.endMonth) return false;
      return true;
    });
    console.log(`  月フィルタ後: ${targetOrders.length}件`);
  }

  try {
    for (let i = 0; i < targetOrders.length; i++) {
      const order = targetOrders[i];
      console.log(
        `  [${i + 1}/${targetOrders.length}] ${order.orderId} を確認中...`
      );

      try {
        const cardLast4 = await detectCardLast4(page, order);
        results.push({ ...order, cardLast4: cardLast4 || "不明" });
        console.log(`    -> カード: ${cardLast4 || "不明"}`);
      } catch (err) {
        console.error(`    -> エラー (スキップ): ${err}`);
      }

      await wait(1500 + Math.random() * 1000);
    }
  } finally {
    await page.close();
  }

  return results;
}

/**
 * カード下4桁でフィルタリング
 * 各注文の詳細ページを開いて支払い方法を確認する
 */
export async function filterByCard(
  context: BrowserContext,
  orders: Order[],
  cardLast4: string,
  options: FilterOptions = {}
): Promise<FilteredOrder[]> {
  const filtered: FilteredOrder[] = [];
  const page = await context.newPage();

  // 月でフィルタ（先に絞り込む）
  let targetOrders = orders;
  if (options.startMonth || options.endMonth) {
    targetOrders = orders.filter((order) => {
      const month = parseInt(order.orderDate.split("-")[1], 10);
      if (options.startMonth && month < options.startMonth) return false;
      if (options.endMonth && month > options.endMonth) return false;
      return true;
    });
    console.log(`  月フィルタ後: ${targetOrders.length}件`);
  }

  try {
    for (let i = 0; i < targetOrders.length; i++) {
      const order = targetOrders[i];
      console.log(
        `  [${i + 1}/${targetOrders.length}] ${order.orderId} を確認中...`
      );

      try {
        const result = await checkOrderPayment(page, order, cardLast4);
        if (result) {
          filtered.push(result);
          console.log(`    -> カード一致: ${result.cardLast4}`);
        } else {
          console.log(`    -> カード不一致`);
        }
      } catch (err) {
        console.error(`    -> エラー (スキップ): ${err}`);
      }

      await wait(1500 + Math.random() * 1000); // ランダム遅延
    }
  } finally {
    await page.close();
  }

  return filtered;
}

/**
 * 注文詳細ページからカード下4桁を検出する
 */
async function detectCardLast4(
  page: import("playwright").Page,
  order: Order
): Promise<string | undefined> {
  const detailUrl =
    order.detailUrl ||
    `https://www.amazon.co.jp/gp/your-account/order-details?orderID=${order.orderId}`;

  await page.goto(detailUrl, { waitUntil: "domcontentloaded" });

  try {
    await page.waitForSelector('text=/支払い方法/', { timeout: 8000 });
    await wait(2000);
  } catch {
    await wait(2000);
  }

  const paymentInfo = await page.evaluate(() => {
    const text = document.body.innerText;
    const patterns = [
      /末尾が(\d{4})/g,
      /\*{3,}\s*(\d{4})/g,
      /\u2022{2,}\s*(\d{4})/g,
      /·{2,}\s*(\d{4})/g,
      /●{2,}\s*(\d{4})/g,
      /下4桁[:\s]*(\d{4})/g,
      /ending in (\d{4})/gi,
      /(\d{4})で終わる/g,
    ];

    const found: string[] = [];
    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        found.push(match[1]);
      }
    }

    return { cardDigits: [...new Set(found)] };
  });

  return paymentInfo.cardDigits[0];
}

/**
 * 注文詳細ページで支払いカード情報を確認
 */
async function checkOrderPayment(
  page: import("playwright").Page,
  order: Order,
  cardLast4: string
): Promise<FilteredOrder | null> {
  const detected = await detectCardLast4(page, order);
  if (!detected || detected !== cardLast4) return null;

  return { ...order, cardLast4 };
}

/**
 * 適格証明書(インボイス)のダウンロードURLを探す
 */
async function findInvoiceUrl(
  page: import("playwright").Page,
  orderId: string
): Promise<string | undefined> {
  // 「領収書/購入明細書」リンクや「適格請求書」リンクを探す
  const invoiceUrl = await page.evaluate(() => {
    // パターン1: popoverから取得
    const links = document.querySelectorAll("a[href*='invoice'], a[href*='documents']");
    for (const link of links) {
      const href = (link as HTMLAnchorElement).href;
      if (href.includes("invoice") || href.includes("documents/download")) {
        return href;
      }
    }

    // パターン2: 「領収書/購入明細書」等のテキストリンクを探す
    const allLinks = document.querySelectorAll("a");
    for (const link of allLinks) {
      const text = link.textContent?.trim() || "";
      if (
        text.includes("領収書") ||
        text.includes("購入明細書") ||
        text.includes("適格請求書") ||
        text.includes("適格証明書") ||
        text.includes("インボイス")
      ) {
        return (link as HTMLAnchorElement).href;
      }
    }

    return undefined;
  });

  // invoiceUrlが見つからない場合、popoverを開いてみる
  if (!invoiceUrl) {
    try {
      // 「領収書等」のドロップダウン/ポップオーバーボタンを探してクリック
      const popoverTrigger = await page.$(
        "a[id*='pp-'], span.a-declarative[data-action='a-popover']"
      );
      if (popoverTrigger) {
        await popoverTrigger.click();
        await wait(1000);

        const popoverUrl = await page.evaluate(() => {
          const popoverLinks = document.querySelectorAll(
            ".a-popover-content a, [data-a-popover] a"
          );
          for (const link of popoverLinks) {
            const text = link.textContent?.trim() || "";
            const href = (link as HTMLAnchorElement).href;
            if (
              text.includes("適格請求書") ||
              text.includes("適格証明書") ||
              text.includes("領収書") ||
              href.includes("invoice") ||
              href.includes("documents")
            ) {
              return href;
            }
          }
          return undefined;
        });

        return popoverUrl;
      }
    } catch {
      // popover操作に失敗しても続行
    }
  }

  return invoiceUrl;
}
