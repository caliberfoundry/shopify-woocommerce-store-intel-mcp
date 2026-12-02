export type StorePlatform = 'shopify' | 'woocommerce' | 'unknown';

export interface NormalizedProductRecord {
  recordType: 'product';
  storeUrl: string;
  platform: StorePlatform;
  storeName: string | null;
  currency: string | null;
  country: string | null;
  installedApps: string[];
  productId: string | number | null;
  title: string | null;
  handle: string | null;
  productUrl: string | null;
  vendor: string | null;
  productType: string | null;
  priceMin: number | null;
  priceMax: number | null;
  compareAtPrice: number | null;
  discountPercent: number | null;
  inStock: boolean | null;
  variantCount: number | null;
  imageUrl: string | null;
  extractedAt: string;
}

export interface StoreProfileRecord {
  recordType: 'store_profile';
  storeUrl: string;
  platform: StorePlatform;
  storeName: string | null;
  currency: string | null;
  country: string | null;
  installedApps: string[];
  publishedProductsCount: number | null;
  publishedCollectionsCount: number | null;
  contactEmails: string[];
  error: string | null;
  extractedAt: string;
}

const ECOM_APP_PATTERNS: ReadonlyArray<[string, RegExp]> = [
  ['Klaviyo', /static\.klaviyo\.com|klaviyo\.com/i],
  ['Recharge', /rechargepayments\.com|rechargeapps\.com/i],
  ['Judge.me', /judge\.me|jdgm/i],
  ['Yotpo', /staticw2\.yotpo\.com|yotpo\.com/i],
  ['Gorgias', /config\.gorgias\.chat|gorgias\.io/i],
  ['Loox', /loox\.io/i],
  ['Okendo', /okendo\.io|oke-widget/i],
  ['Attentive', /attn\.tv|attentivemobile\.com/i],
  ['Privy', /privy\.com|widget\.privy\.com/i],
  ['Postscript', /postscript\.io|sdk\.postscript\.io/i],
  ['Omnisend', /omnisnippet1\.com|omnisend\.com/i],
  ['Shop Pay', /shop\.app\/pay|shopify_pay|ShopPay/i],
  ['Stripe', /js\.stripe\.com|checkout\.stripe\.com/i],
];

/**
 * Detects installed Shopify / WooCommerce apps and checkout providers from storefront HTML.
 */
export function detectStoreApps(html: string): string[] {
  const apps: string[] = [];
  for (const [name, pattern] of ECOM_APP_PATTERNS) {
    if (pattern.test(html)) apps.push(name);
  }
  return apps;
}

/**
 * Extracts public contact emails from storefront HTML while ignoring static image asset names.
 */
export function extractStoreContactEmails(html: string): string[] {
  const re = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,14}/g;
  const out = new Set<string>();
  for (const m of html.replace(/mailto:/gi, ' ').matchAll(re)) {
    const email = m[0].toLowerCase();
    if (!/\.(png|jpe?g|gif|webp|svg|css|js)$/i.test(email) && !/sentry\.io|example\.com/i.test(email)) {
      out.add(email);
    }
  }
  return Array.from(out).slice(0, 6);
}

/**
 * Normalizes a raw Shopify /products.json product entry into a flat record.
 */
export function normalizeShopifyProduct(
  raw: Record<string, unknown>,
  meta: { origin: string; storeName: string | null; currency: string | null; country: string | null; installedApps: string[] },
  extractedAt: string
): NormalizedProductRecord {
  const variants = Array.isArray(raw.variants) ? (raw.variants as Array<Record<string, unknown>>) : [];
  const prices = variants
    .map((v) => Number(v.price))
    .filter((n) => Number.isFinite(n) && n >= 0);
  const comparePrices = variants
    .map((v) => Number(v.compare_at_price))
    .filter((n) => Number.isFinite(n) && n > 0);
  const priceMin = prices.length ? Math.min(...prices) : null;
  const priceMax = prices.length ? Math.max(...prices) : null;
  const compareAtPrice = comparePrices.length ? Math.max(...comparePrices) : null;
  const discountPercent =
    priceMin !== null && compareAtPrice !== null && compareAtPrice > priceMin
      ? Math.round(((compareAtPrice - priceMin) / compareAtPrice) * 100)
      : null;

  const images = Array.isArray(raw.images) ? (raw.images as Array<Record<string, unknown>>) : [];
  const handle = typeof raw.handle === 'string' ? raw.handle : null;

  return {
    recordType: 'product',
    storeUrl: meta.origin,
    platform: 'shopify',
    storeName: meta.storeName,
    currency: meta.currency,
    country: meta.country,
    installedApps: meta.installedApps,
    productId: typeof raw.id === 'number' || typeof raw.id === 'string' ? raw.id : null,
    title: typeof raw.title === 'string' ? raw.title : null,
    handle,
    productUrl: handle ? `${meta.origin}/products/${handle}` : null,
    vendor: typeof raw.vendor === 'string' ? raw.vendor : null,
    productType: typeof raw.product_type === 'string' ? raw.product_type : null,
    priceMin,
    priceMax,
    compareAtPrice,
    discountPercent,
    inStock: variants.length > 0 ? variants.some((v) => v.available !== false) : null,
    variantCount: variants.length,
    imageUrl: typeof images[0]?.src === 'string' ? images[0].src : null,
    extractedAt,
  };
}

/**
 * Normalizes a WooCommerce Store API v1 product object into the unified product record shape.
 */
export function normalizeWooProduct(
  raw: Record<string, unknown>,
  meta: { origin: string; storeName: string | null; installedApps: string[] },
  extractedAt: string
): NormalizedProductRecord {
  const pricesObj = (raw.prices && typeof raw.prices === 'object' ? raw.prices : {}) as Record<string, unknown>;
  const minorUnit = typeof pricesObj.currency_minor_unit === 'number' ? pricesObj.currency_minor_unit : 2;
  const divisor = 10 ** minorUnit;
  const parseMinor = (v: unknown): number | null => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Number((n / divisor).toFixed(2)) : null;
  };

  const priceMin = parseMinor(pricesObj.price) ?? parseMinor(pricesObj.sale_price);
  const regularPrice = parseMinor(pricesObj.regular_price);
  const discountPercent =
    priceMin !== null && regularPrice !== null && regularPrice > priceMin
      ? Math.round(((regularPrice - priceMin) / regularPrice) * 100)
      : null;

  const images = Array.isArray(raw.images) ? (raw.images as Array<Record<string, unknown>>) : [];
  const categories = Array.isArray(raw.categories) ? (raw.categories as Array<Record<string, unknown>>) : [];
  const variations = Array.isArray(raw.variations) ? raw.variations : [];

  return {
    recordType: 'product',
    storeUrl: meta.origin,
    platform: 'woocommerce',
    storeName: meta.storeName,
    currency: typeof pricesObj.currency_code === 'string' ? pricesObj.currency_code : null,
    country: null,
    installedApps: meta.installedApps,
    productId: typeof raw.id === 'number' || typeof raw.id === 'string' ? raw.id : null,
    title: typeof raw.name === 'string' ? raw.name : null,
    handle: typeof raw.slug === 'string' ? raw.slug : null,
    productUrl: typeof raw.permalink === 'string' ? raw.permalink : null,
    vendor: null,
    productType: typeof categories[0]?.name === 'string' ? categories[0].name : null,
    priceMin,
    priceMax: priceMin,
    compareAtPrice: regularPrice && priceMin !== null && regularPrice > priceMin ? regularPrice : null,
    discountPercent,
    inStock: typeof raw.is_in_stock === 'boolean' ? raw.is_in_stock : null,
    variantCount: variations.length || 1,
    imageUrl: typeof images[0]?.src === 'string' ? images[0].src : null,
    extractedAt,
  };
}
