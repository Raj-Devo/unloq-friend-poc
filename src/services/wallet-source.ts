import { signBackendToken } from "../identity/backend-token.ts";
import type { Identity } from "../identity/identity.ts";
import { mockFetchWallet } from "../mocks/backend/wallet-backend.ts";

// Where a person's collected vouchers come from. The POC calls a mock backend with a
// connector-signed token. To use real data, implement fetchIssued() against Unloq's wallet
// service (sending the same token) and return the same shape from sourceFor().
export interface WalletSource {
  fetchIssued(): Promise<any>;
}

class BackendWalletSource implements WalletSource {
  identity: Identity;
  constructor(identity: Identity) { this.identity = identity; }
  fetchIssued() {
    return mockFetchWallet(signBackendToken(this.identity));
  }
}

export function sourceFor(identity: Identity): WalletSource {
  return new BackendWalletSource(identity);
}
