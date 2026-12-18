import { AjioAdapter, AmazonAdapter, FlipkartAdapter, MyntraAdapter } from "./adapters";
import { demoProvider } from "./demo";
import type { ProviderStatus, ShoppingProvider } from "./types";

export const liveAdapters: Record<string, ShoppingProvider> = {
  amazon_in: new AmazonAdapter(),
  flipkart: new FlipkartAdapter(),
  myntra: new MyntraAdapter(),
  ajio: new AjioAdapter(),
};

export function getProvider(providerId: string): ShoppingProvider {
  if (providerId === "demo") return demoProvider;
  const adapter = liveAdapters[providerId];
  if (!adapter) {
    throw new Error(`Unknown shopping provider: ${providerId}`);
  }
  return adapter;
}

/**
 * Provider statuses shown in Settings → Data sources. Live adapters are only
 * reported active when a real implementation is both credentialed and enabled
 * in code. In this MVP that is never the case.
 */
export function getProviderStatuses(): ProviderStatus[] {
  return [
    {
      id: demoProvider.id,
      displayName: demoProvider.displayName,
      mode: "demo",
      isDemo: true,
      label: "Active · simulated data",
      detail:
        "Fictional products, fictional retailers and deterministic simulated price histories. Nothing on this feed is a live retailer offer.",
      capabilities: demoProvider.capabilities,
    },
    {
      id: "amazon_in",
      displayName: "Amazon India",
      mode: "not_configured",
      isDemo: false,
      label: "Not connected",
      detail:
        "Requires approved Product Advertising API or affiliate feed access. No live data is requested or shown.",
      capabilities: liveAdapters.amazon_in.capabilities,
    },
    {
      id: "flipkart",
      displayName: "Flipkart",
      mode: "not_configured",
      isDemo: false,
      label: "Not connected",
      detail: "Requires an approved Flipkart affiliate API agreement. No live data is requested or shown.",
      capabilities: liveAdapters.flipkart.capabilities,
    },
    {
      id: "myntra",
      displayName: "Myntra",
      mode: "not_configured",
      isDemo: false,
      label: "Not connected",
      detail: "Requires approved Myntra partner or affiliate feed access. No live data is requested or shown.",
      capabilities: liveAdapters.myntra.capabilities,
    },
    {
      id: "ajio",
      displayName: "AJIO",
      mode: "not_configured",
      isDemo: false,
      label: "Not connected",
      detail: "Requires approved AJIO affiliate feed access. No live data is requested or shown.",
      capabilities: liveAdapters.ajio.capabilities,
    },
  ];
}
