// Stands in for the SMS gateway: the message is printed in the server terminal.
export function sendSms(phone: string, message: string) {
  console.log(`\n┌─ MOCK SMS ─────────────────────────\n│ To ${phone}: ${message}\n└────────────────────────────────────\n`);
}
