# Shopify & WooCommerce Store Catalog & App-Stack Intel (Batch + Standby MCP)

[![M8ven Score](https://m8ven.ai/badge/mcp/caliberfoundry-shopify-woocommerce-store-intel-mcp-s6mm7t?v=95f502891b9b1988357904d4b091db35)](https://m8ven.ai/mcp/caliberfoundry/shopify-woocommerce-store-intel-mcp?s=readme)

Extract product catalogs, variant pricing, discount percentages, stock availability, and installed e-commerce marketing apps from **both Shopify and WooCommerce** storefronts using official JSON endpoints — zero browser overhead, zero proxies needed.

Built by **Caliber Foundry** (`https://caliberfoundry.com/`). Works both as a scheduled **Apify Batch Actor** and as a real-time **Apify Server Actor (`/mcp`)** via `https://caliberfoundry--shopify-woocommerce-store-intel-mcp.apify.actor/mcp`.

## What This Actor Extracts

1. **Unified Shopify + WooCommerce Detection:** Automatically probes Shopify (`/meta.json`, `/products.json`) and WooCommerce (`/wp-json/wc/store/v1/products`) APIs, normalizing currency minor units, variant price ranges (`priceMin`/`priceMax`), `compareAtPrice`, and `discountPercent`.
2. **E-Commerce App-Stack Fingerprints:** Scans storefront HTML for Klaviyo, Recharge, Judge.me, Yotpo, Gorgias, Loox, Okendo, Attentive, Privy, Postscript, Omnisend, Shop Pay, and Stripe.
3. **Standby MCP Server (`/mcp`):** Exposes `inspect_ecommerce_store` and `extract_store_catalog` for AI shopping assistants, competitive pricing monitors, and e-commerce agency workflows.

## Pricing (Pay-Per-Event)

| Event | Free | Bronze | Silver | Gold |
| :--- | :--- | :--- | :--- | :--- |
| **`store-profiled`** (per store) | `$0.002` | `$0.0018` | `$0.0016` | `$0.0014` |
| **`product-extracted`** (per SKU) | `$0.0008` | `$0.00072` | `$0.00064` | `$0.00056` |
