import {
  detectStoreApps,
  extractStoreContactEmails,
  normalizeShopifyProduct,
  normalizeWooProduct,
  type NormalizedProductRecord,
  type StorePlatform,
  type StoreProfileRecord,
} from './detectors.js';
import { assertSafePublicStoreUrl } from './ssrf.js';

export interface StoreInspectionResult {
  profile: StoreProfileRecord;
  products: NormalizedProductRecord[];
}

export interface InspectStoreOptions {
  storeUrl: string;
  maxProducts?: number;
  detectApps?: boolean;
  timeoutMs?: number;
  allowPrivateHosts?: boolean;
  fetchImpl?: typeof fetch;
}

const USER_AGENT = 'CaliberFoundryStoreIntelBot/1.0 (+https://caliberfoundry.com)';

async function tryFetchJson(
  url: string,
  timeoutMs: number,
  fetchImpl: typeof fetch
): Promise<unknown | null> {
  try {
    const res = await fetchImpl(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('json')) {
      const txt = await res.text();
      return txt.trim().startsWith('{') || txt.trim().startsWith('[') ? JSON.parse(txt) : null;
    }
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Inspects a Shopify or WooCommerce storefront using official public JSON endpoints and HTML app-stack fingerprints.
 */
export async function inspectEcommerceStore(options: InspectStoreOptions): Promise<StoreInspectionResult> {
  const extractedAt = new Date().toISOString();
  const maxProducts = options.maxProducts ?? 10;
  const timeoutMs = options.timeoutMs ?? 10000;
  const fetchImpl = options.fetchImpl ?? fetch;

  let parsedUrl: URL;
  try {
    parsedUrl = await assertSafePublicStoreUrl(options.storeUrl, options.allowPrivateHosts ?? false);
  } catch (err) {
    return {
      profile: {
        recordType: 'store_profile',
        storeUrl: options.storeUrl,
        platform: 'unknown',
        storeName: null,
        currency: null,
        country: null,
        installedApps: [],
        publishedProductsCount: null,
        publishedCollectionsCount: null,
        contactEmails: [],
        error: err instanceof Error ? err.message : String(err),
        extractedAt,
      },
      products: [],
    };
  }

  const origin = parsedUrl.origin;
  let installedApps: string[] = [];
  let contactEmails: string[] = [];
  let htmlTitle: string | null = null;
  let rootError: string | null = null;

  if (options.detectApps ?? true) {
    try {
      const htmlRes = await fetchImpl(origin, {
        headers: { 'user-agent': USER_AGENT, accept: 'text/html' },
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (htmlRes.ok) {
        const html = (await htmlRes.text()).slice(0, 450000);
        installedApps = detectStoreApps(html);
        contactEmails = extractStoreContactEmails(html);
        const titleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        htmlTitle = titleM?.[1]?.replace(/\s+/g, ' ').trim() || null;
      }
    } catch (err) {
      rootError = err instanceof Error ? err.message : String(err);
    }
  }

  let platform: StorePlatform = 'unknown';
  let storeName: string | null = htmlTitle;
  let currency: string | null = null;
  let country: string | null = null;
  let publishedProductsCount: number | null = null;
  let publishedCollectionsCount: number | null = null;
  let products: NormalizedProductRecord[] = [];

  const shopifyMeta = (await tryFetchJson(`${origin}/meta.json`, Math.min(timeoutMs, 6000), fetchImpl)) as Record<
    string,
    unknown
  > | null;
  const productLimit = Math.max(1, Math.min(maxProducts || 1, 250));
  const shopifyCatalog = (await tryFetchJson(
    `${origin}/products.json?limit=${productLimit}`,
    timeoutMs,
    fetchImpl
  )) as { products?: Array<Record<string, unknown>> } | null;

  if ((shopifyMeta && typeof shopifyMeta.domain === 'string') || Array.isArray(shopifyCatalog?.products)) {
    platform = 'shopify';
    storeName = typeof shopifyMeta?.name === 'string' ? shopifyMeta.name : storeName;
    currency = typeof shopifyMeta?.currency === 'string' ? shopifyMeta.currency : null;
    country = typeof shopifyMeta?.country === 'string' ? shopifyMeta.country : null;
    publishedProductsCount =
      typeof shopifyMeta?.published_products_count === 'number' ? shopifyMeta.published_products_count : null;
    publishedCollectionsCount =
      typeof shopifyMeta?.published_collections_count === 'number' ? shopifyMeta.published_collections_count : null;

    if (maxProducts > 0 && Array.isArray(shopifyCatalog?.products)) {
      products = shopifyCatalog.products
        .slice(0, maxProducts)
        .map((p) => normalizeShopifyProduct(p, { origin, storeName, currency, country, installedApps }, extractedAt));
    }
  } else {
    const wooCatalog = await tryFetchJson(
      `${origin}/wp-json/wc/store/v1/products?per_page=${productLimit}`,
      timeoutMs,
      fetchImpl
    );
    if (Array.isArray(wooCatalog)) {
      platform = 'woocommerce';
      products =
        maxProducts > 0
          ? (wooCatalog as Array<Record<string, unknown>>)
              .slice(0, maxProducts)
              .map((p) => normalizeWooProduct(p, { origin, storeName, installedApps }, extractedAt))
          : [];
      currency = products[0]?.currency ?? null;
    }
  }

  return {
    profile: {
      recordType: 'store_profile',
      storeUrl: origin,
      platform,
      storeName,
      currency,
      country,
      installedApps,
      publishedProductsCount,
      publishedCollectionsCount,
      contactEmails,
      error: rootError,
      extractedAt,
    },
    products,
  };
}
