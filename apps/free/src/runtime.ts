import { createNullPolicy } from '@axycode/policy-ports';
import { FREE_MESH_CONFIG, type ProductRuntime } from '@axycode/radio-core';

/** Free anonymous mesh at /free/ — NullPolicy, legacy storage keys. */
export const freeRuntime: ProductRuntime = {
  productId: 'free',
  displayName: 'AXYGATE PTG',
  faceplateTitle: 'AXYGATE Virtual Transceiver',
  storagePrefix: 'axycode',
  mesh: FREE_MESH_CONFIG,
  policy: createNullPolicy({
    operatorIdStorageKey: 'axycode_operator_id_session',
    callsignStorageKey: 'axycode_callsign_v1',
  }),
  productTabs: [
    { id: 'commercial', label: 'Pro', href: '/' },
    { id: 'free', label: 'Free', href: '/free/' },
  ],
};
