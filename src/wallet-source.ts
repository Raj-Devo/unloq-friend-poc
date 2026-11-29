import { DEMO_WALLETS, DEMO_USERS, type UserKey } from "./data/demo-data.ts";
import { actorIdFor, signBackendToken, verifyBackendToken, type Identity } from "./identity.ts";

// Where a person's collected vouchers come from. The POC ships with demo data only.
// To use real data, implement fetchIssued() against your own wallet service, returning the
// same shape as the demo wallet, and return it from sourceFor().
export interface WalletSource {
  fetchIssued(): Promise<any>;
}

// Stands in for the Unloq backend: it accepts only a token signed by the connector and finds
// the wallet from the actor id inside it, so the backend knows who is asking.
export class DemoWalletSource implements WalletSource {
  identity: Identity;
  constructor(identity: Identity) { this.identity = identity; }
  async fetchIssued() {
    const { actorId } = verifyBackendToken(signBackendToken(this.identity));
    const entry = Object.entries(DEMO_USERS).find(([phone]) => actorIdFor(phone) === actorId);
    if (!entry) throw new Error("no wallet for this actor");
    return structuredClone(DEMO_WALLETS[entry[1].userKey as UserKey]);
  }
}

export function sourceFor(identity: Identity): WalletSource {
  return new DemoWalletSource(identity);
}
