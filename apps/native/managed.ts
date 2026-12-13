// This entry is linked only in isolated cross-client tests. It grants no
// general HTTP capability: the host owns the session, TLS policy and routes.
import { invoke } from '@tauri-apps/api/core'
import { connectAccount, readManagedSession, type NativeChannel, type SyncStatus, type Target } from '@bagyt/project-store/account'
import { nativeStore } from './store'

export function nativeManagedClient(call = invoke) {
  const channel: NativeChannel = {
    openGuest: slot => nativeStore(call, slot),
    exchange: request => call('managed_sync', { request }),
  }
  return {
    destination: (signal?: AbortSignal) => readManagedSession(signal, channel),
    connect: (target: Target, status?: (state: SyncStatus) => void) => connectAccount(target, status, channel),
  }
}
