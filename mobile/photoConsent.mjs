// Versioned, explicitly granted AI sharing permission, stored per account/device.
// Bump this version when our disclosure, provider or purposes materially change.
export const AI_SHARING_POLICY = '2026-12-21-v1';
export function consentKey(accountId) {
 if (typeof accountId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(accountId)) throw Error('Sign in to manage AI sharing.');
 return 'mia.photo-consent.' + accountId.toLowerCase();
}
export function consentGranted(value, accountId) {
 try {
  const record = JSON.parse(value);
  return record?.accountId === accountId && record.policy === AI_SHARING_POLICY &&
   record.allowed === true && typeof record.updatedAt === 'string' && Number.isFinite(Date.parse(record.updatedAt));
 } catch { return false; }
}
export async function readPhotoConsent(storage, accountId) {
 return consentGranted(await storage.getItem(consentKey(accountId)), accountId);
}
export async function writePhotoConsent(storage, accountId, allowed) {
 if (typeof allowed !== 'boolean') throw Error('An explicit permission choice is required.');
 const key = consentKey(accountId);
 await storage.setItem(key, JSON.stringify({accountId,policy:AI_SHARING_POLICY,allowed,updatedAt:new Date().toISOString()}));
 return allowed;
}
