// Stands in for the Unloq backend: accepts only a token signed by the connector and finds the
// wallet from the actor id inside it, so the backend knows who is asking.
import { DEMO_USERS, DEMO_WALLETS, type UserKey } from "../data/demo-data.ts";
import { verifyBackendToken } from "../../identity/backend-token.ts";
import { actorIdFor } from "../../identity/identity.ts";

export async function mockFetchWallet(backendToken: string) {
  const { actorId } = verifyBackendToken(backendToken);
  const entry = Object.entries(DEMO_USERS).find(([phone]) => actorIdFor(phone) === actorId);
  return structuredClone(DEMO_WALLETS[(entry?.[1].userKey ?? "N") as UserKey]);
}
