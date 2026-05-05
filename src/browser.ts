/**
 * ブラウザコンテキスト管理
 */

import { chromium, type Browser, type BrowserContext } from "playwright";
import path from "path";
import { existsSync } from "fs";

const STORAGE_STATE_PATH = path.join(import.meta.dir, "..", "storage-state.json");

export async function createContext(): Promise<{
  browser: Browser;
  context: BrowserContext;
}> {
  if (!existsSync(STORAGE_STATE_PATH)) {
    console.error(
      "storage-state.json が見つかりません。先に `bun run login` でログインしてください。"
    );
    process.exit(1);
  }

  const browser = await chromium.launch({
    headless: true,
  });

  const context = await browser.newContext({
    storageState: STORAGE_STATE_PATH,
    locale: "ja-JP",
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    acceptDownloads: true,
  });

  return { browser, context };
}

/**
 * リクエスト間のウェイト（レートリミット対策）
 */
export function wait(ms: number = 1500): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
