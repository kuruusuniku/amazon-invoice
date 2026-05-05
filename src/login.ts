/**
 * Amazon ログイン用スクリプト
 *
 * ブラウザを起動してAmazonに手動ログインし、
 * Cookieをstorage-state.jsonに保存する。
 *
 * 使い方: bun run login
 */

import { chromium } from "playwright";
import path from "path";

const STORAGE_STATE_PATH = path.join(import.meta.dir, "..", "storage-state.json");

async function main() {
  console.log("ブラウザを起動します。Amazonにログインしてください。");
  console.log("ログイン完了後、ターミナルで Enter を押してください。\n");

  const browser = await chromium.launch({
    headless: false, // 手動ログインのためヘッドフルで起動
  });

  const context = await browser.newContext({
    locale: "ja-JP",
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  });

  const page = await context.newPage();
  await page.goto("https://www.amazon.co.jp/gp/css/order-history");

  // ユーザーがログインするのを待つ
  console.log("ログインページが開きました。");
  console.log("ログインが完了したら、このターミナルで Enter を押してください。");

  // stdinからEnterを待つ
  await new Promise<void>((resolve) => {
    process.stdin.setRawMode?.(false);
    process.stdin.resume();
    process.stdin.once("data", () => {
      resolve();
    });
  });

  // Cookie (storage state) を保存
  await context.storageState({ path: STORAGE_STATE_PATH });
  console.log(`\nCookieを保存しました: ${STORAGE_STATE_PATH}`);

  await browser.close();
  process.exit(0);
}

main().catch((err) => {
  console.error("エラー:", err);
  process.exit(1);
});
