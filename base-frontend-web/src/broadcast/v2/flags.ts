export function isBroadcastV2Enabled(value: unknown = import.meta.env.VITE_BROADCAST_V2): boolean {
  return value === '1'
}

export const BROADCAST_V2_ENABLED = isBroadcastV2Enabled()
