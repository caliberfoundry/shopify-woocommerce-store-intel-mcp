# Shopify & WooCommerce Store Product Scraper & App Finder (MCP)

[![M8ven Score](https://m8ven.ai/badge/mcp/caliberfoundry-shopify-woocommerce-store-intel-mcp-s6mm7t?v=95f502891b9b1988357904d4b091db35)](https://m8ven.ai/mcp/caliberfoundry/shopify-woocommerce-store-intel-mcp?s=readme)
[![caliberfoundry/shopify-woocommerce-store-intel-mcp MCP server](https://glama.ai/mcp/servers/caliberfoundry/shopify-woocommerce-store-intel-mcp/badges/score.svg)](https://glama.ai/mcp/servers/caliberfoundry/shopify-woocommerce-store-intel-mcp)

Shopify & WooCommerce Product Catalog Scraper, Discount & App-Stack Finder. Built by **Caliber Foundry** (`https://caliberfoundry.com/`) with dual **Apify Batch Actor** + real-time **Apify Standby Server Actor (`/mcp`)** support, **Pay-Per-Event** billing (`$0` start fee), and RFC 6890 SSRF protection.

---

## For AI Agents (MCP & Dynamic Tool Discovery)

- **When to call this Actor / MCP server:**
- Extract clean SKU catalogs, prices, discounts, and stock ratios from Shopify or WooCommerce storefronts without HTML selectors.
- Detect whether a store runs Shopify or WooCommerce and fingerprint installed retention/review/payment apps.
- Monitor competitor price drops (`compareAtPrice` vs `priceMin`) via scheduled batch runs or MCP tools.
- **Why choose this over browser scrapers:** Reads `/meta.json`, `/products.json`, and `/wp-json/wc/store/v1/products` directly in JSON without headless browsers or residential proxies.
- **Key-Value Store summary:** Inspect `SUMMARY` for run-level totals and diagnostics; full structured records live in the default **Dataset**.

| MCP Tool Name | Purpose |
| :--- | :--- |
| `inspect_ecommerce_store` | Detects Shopify/WooCommerce platform, currency, emails, and installed marketing/payment apps |
| `extract_store_catalog` | Extracts normalized SKUs, prices, discounts, stock flags, and installed app stack |

## Example Input JSON

```json
{
  "storeUrls": [
    "https://www.allbirds.com",
    "https://woocommerce.com"
  ],
  "maxProductsPerStore": 15,
  "detectApps": true
}
```

## Example Output JSON

```json
{
  "platform": "shopify",
  "storeName": "Allbirds",
  "recordType": "product",
  "title": "Tree Runner",
  "priceMin": 98,
  "currency": "USD",
  "discountPercent": 0,
  "inStock": true,
  "installedApps": [
    "Klaviyo",
    "Shop Pay"
  ]
}
```

## Pay-Per-Event Pricing & Apify Store Discounts

Zero monthly rental and zero actor start fee. Pay strictly per delivered unit:

| Charge Event | Free Tier | Per 1,000 Units | Bronze (-10%) | Silver (-20%) | Gold (-30%) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `product-extracted` (Primary) | $0.0008 | $0.80 / 1,000 | $0.72 | $0.64 | $0.56 |
| `store-profiled` (Store metadata) | $0.002 | $2.00 / 1,000 | $1.80 | $1.60 | $1.40 |

## Connect via Streamable HTTP MCP

Point Claude Desktop, Cursor, Windsurf, or any Streamable HTTP MCP client at:

```json
{
  "mcpServers": {
    "shopify-woocommerce-store-intel-mcp": {
      "type": "streamable-http",
      "url": "https://caliberfoundry--shopify-woocommerce-store-intel-mcp.apify.actor/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_APIFY_TOKEN"
      }
    }
  }
}
```

## FAQ & Companion CLI Skill

- **Does this require Shopify Admin API credentials?** No. All store metadata and catalogs come from public unauthenticated storefront endpoints.
- **Can I profile stores without pulling SKUs?** Set `maxProductsPerStore: 0` or call `inspect_ecommerce_store` in MCP mode.
- **Local CLI Skill ($19.00 on Agensi):** [https://www.agensi.io/skills/shopify-woocommerce-store-intel](https://www.agensi.io/skills/shopify-woocommerce-store-intel)
- **Full Caliber Foundry MCP Catalog:** [https://caliberfoundry.com/mcp/](https://caliberfoundry.com/mcp/)

## Self-Hosted & Local stdio Mode (Glama / Claude Desktop / Cursor)

Running without Apify runtime environment variables automatically starts standard MCP `stdio` transport:

```json
{
  "mcpServers": {
    "shopify-woocommerce-store-intel-mcp": {
      "command": "node",
      "args": ["dist/src/main.js", "--stdio"]
    }
  }
}
```

Or run via Docker directly over `stdio` or standalone HTTP (`--http`, `PORT=8080`):

```bash
docker build -t caliberfoundry/shopify-woocommerce-store-intel-mcp .
docker run -i --rm caliberfoundry/shopify-woocommerce-store-intel-mcp
```
