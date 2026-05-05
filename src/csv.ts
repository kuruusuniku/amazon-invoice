/**
 * CSV出力
 */

import type { FilteredOrder } from "./types.js";

/**
 * フィルタ済み注文をCSVファイルに出力
 */
export async function exportCsv(
  orders: FilteredOrder[],
  outputPath: string
): Promise<void> {
  const header = "注文日,注文ID,金額,カード下4桁,商品名";

  const rows = orders.map((order) => {
    const items = order.items.join(" / ").replace(/"/g, '""');
    return [
      order.orderDate,
      order.orderId,
      order.totalAmount,
      order.cardLast4,
      `"${items}"`,
    ].join(",");
  });

  // BOMを付与してExcelで文字化けしないようにする
  const bom = "\uFEFF";
  const content = bom + [header, ...rows].join("\n") + "\n";

  await Bun.write(outputPath, content);
}
