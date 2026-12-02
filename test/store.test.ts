import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Actor, Dataset } from 'apify';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { inspectEcommerceStore } from '../src/analyzer.js';
import { detectStoreApps, normalizeShopifyProduct, normalizeWooProduct } from '../src/detectors.js';
import { runBatchStoreIntel, startStandbyStoreIntelMcpServer } from '../src/main.js';

function textOf(res: { content?: unknown; toolResult?: unknown }): string {
  const items = (res.content ?? []) as Array<{ type: string; text?: string }>;
  return items[0]?.text ?? '';
}

test('detectStoreApps and product normalizers handle Shopify & WooCommerce formats accurately', () => {
  const apps = detectStoreApps('<script src="https://static.klaviyo.com/onsite/js/klaviyo.js"></script><script src="https://judge.me/x.js"></script>');
  assert.deepEqual(apps, ['Klaviyo', 'Judge.me']);

  const sp = normalizeShopifyProduct(
    {
      id: 101,
      title: 'Merino Runner',
      handle: 'merino-runner',
      vendor: 'Allbirds',
      product_type: 'Shoes',
      variants: [{ price: '98.00', compare_at_price: '120.00', available: true }],
      images: [{ src: 'https://cdn.shopify.com/runner.jpg' }],
    },
    { origin: 'https://www.allbirds.com', storeName: 'Allbirds', currency: 'USD', country: 'US', installedApps: apps },
    '2026-12-02T00:00:00Z'
  );
  assert.equal(sp.priceMin, 98);
  assert.equal(sp.compareAtPrice, 120);
  assert.equal(sp.discountPercent, 18);
  assert.equal(sp.inStock, true);

  const wp = normalizeWooProduct(
    {
      id: 202,
      name: 'Starter Theme',
      slug: 'starter-theme',
      permalink: 'https://woo.example/product/starter-theme/',
      is_in_stock: true,
      prices: { price: '4900', regular_price: '5900', currency_code: 'USD', currency_minor_unit: 2 },
      images: [{ src: 'https://woo.example/theme.png' }],
      categories: [{ name: 'Themes' }],
      variations: [],
    },
    { origin: 'https://woo.example', storeName: 'Woo Example', installedApps: [] },
    '2026-12-02T00:00:00Z'
  );
  assert.equal(wp.priceMin, 49);
  assert.equal(wp.compareAtPrice, 59);
  assert.equal(wp.discountPercent, 17);
  assert.equal(wp.productType, 'Themes');
});

test('inspectEcommerceStore blocks private/SSRF targets when allowPrivateHosts is false', async () => {
  const res = await inspectEcommerceStore({
    storeUrl: 'http://169.254.169.254/latest/meta-data/',
    allowPrivateHosts: false,
  });
  assert.match(res.profile.error ?? '', /Blocked private IP/);
  assert.equal(res.products.length, 0);
});

test('Standby Server Actor (/mcp) handles readiness probe, billing, and budget cutoff', async () => {
  let allow = true;
  const standby = await startStandbyStoreIntelMcpServer({
    port: 0,
    allowPrivateHosts: false,
    chargeFn: async (_event, count) => (!allow ? { chargedCount: 0, reason: 'Budget exhausted' } : { chargedCount: count }),
  });

  try {
    const probe = await fetch(`http://127.0.0.1:${standby.port}/`, {
      headers: { 'x-apify-container-server-readiness-probe': '1' },
    });
    assert.equal(probe.status, 200);

    const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${standby.port}/mcp`));
    const client = new Client({ name: 'store-standby-test', version: '1.0.0' });
    await client.connect(transport);

    const tools = await client.listTools();
    assert.deepEqual(tools.tools.map((t) => t.name).sort(), ['extract_store_catalog', 'inspect_ecommerce_store']);

    allow = false;
    const blocked = await client.callTool({
      name: 'inspect_ecommerce_store',
      arguments: { storeUrl: 'https://www.allbirds.com' },
    });
    assert.equal(blocked.isError, true);
    assert.match(textOf(blocked), /charge_limit_reached/);
    await transport.close();
  } finally {
    await standby.close();
  }
});

test('Live integration + Batch Dataset & SUMMARY KVS test on Shopify (allbirds.com) and WooCommerce (woocommerce.com)', async () => {
  const tmpStorage = await fs.mkdtemp(path.join(os.tmpdir(), 'apify-store-intel-test-'));
  process.env.CRAWLEE_STORAGE_DIR = tmpStorage;
  process.env.APIFY_LOCAL_STORAGE_DIR = tmpStorage;

  try {
    await Actor.init({ gracefulShutdown: false });
    const summary = await runBatchStoreIntel({
      storeUrls: ['https://www.allbirds.com', 'https://woocommerce.com'],
      maxProductsPerStore: 2,
      detectApps: true,
      timeoutMs: 10000,
    });
    assert.equal(summary.storesProfiled, 2);
    assert.ok(summary.productsExtracted >= 2, `Expected >=2 extracted products, got ${summary.productsExtracted}`);

    const dataset = await Dataset.open();
    const { items } = await dataset.getData();
    assert.equal(items.length, summary.storesProfiled + summary.productsExtracted);
    assert.ok(items.some((i) => i.platform === 'shopify'));
    assert.ok(items.some((i) => i.platform === 'woocommerce'));

    const kvsSummary = await Actor.getValue<Record<string, unknown>>('SUMMARY');
    assert.deepEqual(kvsSummary, summary);
  } finally {
    await Actor.exit({ exit: false });
    delete process.env.CRAWLEE_STORAGE_DIR;
    delete process.env.APIFY_LOCAL_STORAGE_DIR;
    await fs.rm(tmpStorage, { recursive: true, force: true });
  }
});
