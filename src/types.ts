/**
 * 注文情報の型定義
 */
export interface Order {
  /** 注文ID (例: 250-1234567-1234567) */
  orderId: string;
  /** 注文日 (YYYY-MM-DD) */
  orderDate: string;
  /** 合計金額 (数値) */
  totalAmount: number;
  /** 合計金額 (表示用文字列) */
  totalAmountStr: string;
  /** 商品名リスト */
  items: string[];
  /** 注文詳細URL */
  detailUrl: string;
}

export interface FilteredOrder extends Order {
  /** 支払いカード下4桁 */
  cardLast4: string;
  /** 請求書ダウンロードURL (取得できた場合) */
  invoiceUrl?: string;
}

export interface FilterOptions {
  startMonth?: number;
  endMonth?: number;
}
