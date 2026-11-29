// Who the signed-in person is, as the connector knows them. The phone comes from the verified
// OTP login and is stored against the access token; the actor id is the stand-in for Unloq's
// serving_meta actor (keyed by hashed phone).
import { createHash } from "node:crypto";

export type Identity = { phone: string; actorId: string };

export const actorIdFor = (phone: string) => "sm_" + createHash("sha256").update(phone).digest("hex").slice(0, 16);
export const identityFor = (phone: string): Identity => ({ phone, actorId: actorIdFor(phone) });
export const maskPhone = (phone: string) => `${phone.slice(0, 2)}******${phone.slice(-2)}`;
