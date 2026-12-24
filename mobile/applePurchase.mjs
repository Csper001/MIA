export const PRODUCT = 'com.miahomeai.mobile.credits3';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The local receipt path is only a pre-purchase safety hint, not transaction proof.
// Never call Apple's app-installation authentication on the purchase path.
export function sandboxPurchaseAllowed({status,installation,privateBuild,confirmedTestFlight=false}) {
  if(privateBuild!==true || status?.sandbox_enabled!==true || installation?.bundleId!=='com.miahomeai.mobile')return false;
  if(installation.marker==='SandboxReceipt')return true;
  return installation.marker==='MissingReceipt' && confirmedTestFlight===true;
}
export async function authorizeTestPurchase({status,installation,privateBuild,confirmTestFlight}) {
  if(sandboxPurchaseAllowed({status,installation,privateBuild}))return true;
  if(!sandboxPurchaseAllowed({status,installation,privateBuild,confirmedTestFlight:true}))
    throw Error('This installation is not eligible for a TestFlight purchase.');
  return (await confirmTestFlight())===true;
}
export function requestOptions(accountId) {
  if (!UUID.test(accountId)) throw Error('Valid Mia account required.');
  return {type:'in-app',request:{apple:{sku:PRODUCT,quantity:1,appAccountToken:accountId,andDangerouslyFinishTransactionAutomatically:false}}};
}
export function releasePurchaseMode(status) {
  // The authenticated backend alone chooses the expected environment.
  if(status?.production_enabled===true && status?.review_enabled!==true && status?.purchase_environment==='Production')return 'production';
  if(status?.review_enabled===true && status?.production_enabled!==true && status?.purchase_environment==='Sandbox')return 'review';
  return null;
}
const MODES={
  sandbox:{environment:'Sandbox',granted:'sandbox_granted'},
  review:{environment:'Sandbox',granted:'review_granted'},
  production:{environment:'Production',granted:'production_granted'}
};
export function belongsToPurchaseMode(purchase,accountId,mode){
  return Object.hasOwn(MODES,mode) && UUID.test(accountId) && purchase?.store==='apple' && purchase?.productId===PRODUCT &&
    purchase?.appAccountToken?.toLowerCase()===accountId.toLowerCase() &&
    purchase?.environmentIOS?.toLowerCase()===MODES[mode].environment.toLowerCase();
}
export async function redeemSandboxPurchase(input) {
  return redeemApplePurchase({...input,mode:'sandbox'});
}
export async function redeemApplePurchase({purchase,accountId,getSession,redeem,finish,mode}) {
  const expected=Object.hasOwn(MODES,mode)?MODES[mode]:null;
  const token = purchase?.purchaseToken;
  if (!expected || !belongsToPurchaseMode(purchase,accountId,mode)
      || purchase?.purchaseState !== 'purchased' || purchase?.quantity !== 1
      || typeof token !== 'string' || token.length > 32768 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token))
    throw Error('Purchase cannot be verified for this Mia account.');
  const session = await getSession();
  if (session?.user?.id?.toLowerCase() !== accountId.toLowerCase() || !session.access_token)
    throw Error('Sign in to the original Mia account to retry.');
  const result = await redeem(token,session.access_token);
  if (result?.environment !== expected.environment || ![expected.granted,'already_recorded'].includes(result.status)
      || result.credits_granted !== (result.status === expected.granted ? 3 : 0) || result.finish_transaction !== true)
    throw Error('Transaction was not confirmed. Retry pending purchase.');
  await finish({purchase,isConsumable:true});
  return result;
}

const STORE_ERRORS = {
  'user-cancelled':'Apple ended the purchase before completion.',
  'user-error':'Apple could not authenticate the purchase. Check Media & Purchases.',
  'iap-not-available':'Apple in-app purchases are unavailable on this device.',
  'item-unavailable':'Apple reports this credit pack is unavailable.',
  'sku-not-found':'Apple could not find this credit pack.',
  'network-error':'Apple could not connect. Check your internet connection.',
  'pending':'Apple is still processing the purchase.',
  'deferred-payment':'Apple is waiting for purchase approval.',
  'purchase-in-progress':'Apple already has a purchase in progress.',
  'purchase-verification-failed':'Apple could not verify the transaction.',
  'transaction-validation-failed':'Apple could not validate the transaction.',
  'billing-unavailable':'Apple billing is unavailable.',
  'developer-error':'Apple rejected the purchase configuration.',
  'service-error':'Apple returned a StoreKit service error.',
  'service-timeout':'Apple did not respond in time.',
  'interrupted':'Apple interrupted the purchase.',
  'already-owned':'Apple reports an unfinished purchase.',
  'purchase-error':'Apple did not complete the purchase.',
  'unknown':'Apple did not return a specific purchase error.'
};
export function purchaseFailureMessage(error){
  const code=error?.code;
  return typeof code==='string' && Object.hasOwn(STORE_ERRORS,code)
    ? STORE_ERRORS[code]+' ('+code+')'
    : 'Apple did not complete the purchase (unclassified).';
}
export function purchaseResults(value){
  return (Array.isArray(value)?value:value?[value]:[]).filter(p=>p && typeof p.id==='string' && p.id.length>0);
}

