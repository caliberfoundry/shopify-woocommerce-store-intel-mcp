import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { inspectEcommerceStore } from './analyzer.js';

export interface McpServerOptions {
  allowPrivateHosts?: boolean;
  onCharge?: (eventName: 'store-profiled' | 'product-extracted', count: number) => Promise<{ chargedCount: number; reason?: string }>;
}

/**
 * Builds an MCP server exposing read-only Shopify & WooCommerce store intelligence and catalog tools.
 */
export function createStoreIntelMcpServer(options?: McpServerOptions): McpServer {
  const server = new McpServer({
    name: 'caliberfoundry-shopify-woo-store-intel',
    version: '1.0.0',
  });

  server.registerTool(
    'inspect_ecommerce_store',
    {
      title: 'Profile Shopify / WooCommerce Store & App Stack',
      description: 'Use when identifying whether an online store runs Shopify or WooCommerce and checking its currency, public contact emails, and 13 installed marketing/checkout apps (Klaviyo, Recharge, Yotpo, Gorgias, Stripe, Shop Pay) without fetching full product SKUs.',
      inputSchema: {
        storeUrl: z.string().url().describe('Public Shopify or WooCommerce storefront URL (e.g. https://www.allbirds.com).'),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ storeUrl }) => {
      if (options?.onCharge) {
        const res = await options.onCharge('store-profiled', 1);
        if (res.chargedCount < 1) {
          return {
            isError: true,
            content: [{ type: 'text', text: JSON.stringify({ error: 'charge_limit_reached', reason: res.reason }) }],
          };
        }
      }
      const inspection = await inspectEcommerceStore({
        storeUrl,
        maxProducts: 0,
        detectApps: true,
        allowPrivateHosts: options?.allowPrivateHosts ?? false,
      });
      return { content: [{ type: 'text', text: JSON.stringify(inspection.profile, null, 2) }] };
    }
  );

  server.registerTool(
    'extract_store_catalog',
    {
      title: 'Extract Shopify / WooCommerce Product Catalog',
      description: 'Use when scraping product catalogs, variant min/max pricing, discount percentages, and in-stock status from any Shopify (/products.json) or WooCommerce (/wp-json/wc/store/v1/products) storefront.',
      inputSchema: {
        storeUrl: z.string().url().describe('Public Shopify or WooCommerce storefront URL.'),
        maxProducts: z.number().int().min(1).max(100).optional().default(15).describe('Max products to extract.'),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ storeUrl, maxProducts }) => {
      const inspection = await inspectEcommerceStore({
        storeUrl,
        maxProducts,
        detectApps: true,
        allowPrivateHosts: options?.allowPrivateHosts ?? false,
      });

      if (options?.onCharge && inspection.products.length > 0) {
        const res = await options.onCharge('product-extracted', inspection.products.length);
        if (res.chargedCount < 1) {
          return {
            isError: true,
            content: [{ type: 'text', text: JSON.stringify({ error: 'charge_limit_reached', reason: res.reason }) }],
          };
        }
        inspection.products = inspection.products.slice(0, res.chargedCount);
      }

      return { content: [{ type: 'text', text: JSON.stringify(inspection, null, 2) }] };
    }
  );

  return server;
}
