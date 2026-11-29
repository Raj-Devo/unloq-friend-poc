import { DEMO_WALLETS, type UserKey } from "./data/demo-data.ts";

// Where a person's collected vouchers come from. The POC ships with demo data only.
// To use real data, implement fetchIssued() against your own wallet service, returning the
// same shape as the demo wallet, and return it from sourceFor().
export interface WalletSource {
  fetchIssued(): Promise<any>;
}

export class DemoWalletSource implements WalletSource {
  userKey: UserKey;
  constructor(userKey: UserKey = "A") { this.userKey = userKey; }
  async fetchIssued() {
    return structuredClone(DEMO_WALLETS[this.userKey]);
  }
}

export function sourceFor(userKey: UserKey): WalletSource {
  return new DemoWalletSource(userKey);
}
