import { COMMERCIAL_MESH_CONFIG, type ProductRuntime } from '@axycode/radio-core';
import { createModeratedPolicy } from './moderatedPolicy';

/** Commercial product at site root — shared mesh + moderated policy overlay. */
export const commercialRuntime: ProductRuntime = {
  productId: 'commercial',
  displayName: 'AXYGATE PTG',
  faceplateTitle: 'AXYGATE Virtual Transceiver',
  storagePrefix: 'axycode_pro',
  mesh: COMMERCIAL_MESH_CONFIG,
  policy: createModeratedPolicy({
    operatorIdStorageKey: 'axycode_pro_operator_id_session',
    callsignStorageKey: 'axycode_pro_callsign_v1',
  }),
  productTabs: [
    { id: 'commercial', label: 'Pro', href: '/' },
    { id: 'free', label: 'Free', href: '/free/' },
  ],
};
