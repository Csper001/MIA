export const PRODUCT = 'com.miahomeai.mobile.credits3';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function sandboxReady(status, appTransaction) {
  return status?.sandbox_enabled === true && appTransaction?.environment?.toLowerCase() === 'sandbox'
    && appTransaction.bundleId === 'com.miahomeai.mobile';
}
// A private TestFlight build may lack AppTransaction before its first purchase.
// Never authorize known wrong installations, production builds, or an unconfirmed fallback.
export function sandboxPurchaseAllowed({status,installation,privateBuild,confirmedTestFlight=false}) {
  if(privateBuild!==true || status?.sandbox_enabled!==true)return false;
  if(installation!=null)return sandboxReady(status,installation);
  return confirmedTestFlight===true;
}
export function requestOptions(accountId) {
  if (!UUID.test(accountId)) throw Error('Valid Mia account required.');
  return {type:'in-app',request:{apple:{sku:PRODUCT,quantity:1,appAccountToken:accountId,andDangerouslyFinishTransactionAutomatically:false}}};
}
export async function redeemSandboxPurchase({purchase,accountId,getSession,redeem,finish}) {
  const token = purchase?.purchaseToken;
  if (!UUID.test(accountId) || purchase?.store !== 'apple' || purchase?.productId !== PRODUCT
      || purchase?.purchaseState !== 'purchased' || purchase?.quantity !== 1
      || purchase?.environmentIOS?.toLowerCase() !== 'sandbox'
      || purchase?.appAccountToken?.toLowerCase() !== accountId.toLowerCase()
      || typeof token !== 'string' || token.length > 32768 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token))
    throw Error('Purchase cannot be verified for this sandbox account.');
  const session = await getSession();
  if (session?.user?.id?.toLowerCase() !== accountId.toLowerCase() || !session.access_token)
    throw Error('Sign in to the original Mia account to retry.');
  const result = await redeem(token,session.access_token);
  if (result?.environment !== 'Sandbox' || !['sandbox_granted','already_recorded'].includes(result.status)
      || result.credits_granted !== (result.status === 'sandbox_granted' ? 3 : 0) || result.finish_transaction !== true)
    throw Error('Transaction was not confirmed. Retry pending purchase.');
  await finish({purchase,isConsumable:true});
  return result;
}
