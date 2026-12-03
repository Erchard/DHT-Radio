import type { ProductPolicy } from '@axycode/policy-ports';
import type { MeshConfig } from './meshConfig';

export type ProductId = 'free' | 'commercial';

export interface ProductNavTab {
  id: ProductId;
  label: string;
  href: string;
}

/** App shell injects this into RadioApp — core stays policy-agnostic. */
export interface ProductRuntime {
  productId: ProductId;
  displayName: string;
  /** Silkscreen model title on the faceplate chassis. */
  faceplateTitle: string;
  /** Prefix for localStorage / sessionStorage keys (memories, etc.). */
  storagePrefix: string;
  mesh: MeshConfig;
  policy: ProductPolicy;
  /** Top-bar product switcher (Pro at `/`, Free at `/free/`). */
  productTabs?: ProductNavTab[];
}
