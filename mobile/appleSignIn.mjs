// Keep Apple credentials out of persistent client storage until the backend verifies
// the authorization code, records consent, and prepares account-deletion revocation.
export async function completeAppleSignIn({credential,nonce,state,transient,complete,publish,confirmTerms,termsVersion}){
 if(!credential?.identityToken||!credential?.authorizationCode||credential.state!==state)throw Error('Apple sign-in could not be verified.');
 const {data,error}=await transient.auth.signInWithIdToken({provider:'apple',token:credential.identityToken,nonce});
 if(error||!data?.session||!data?.user?.id)throw Error('Apple sign-in could not be verified.');
 const session=data.session;
 // Existing email users may already have accepted these terms. Backend must
 // independently verify this version and reject any account without consent.
 const accepted=data.user.user_metadata?.mia_terms_version===termsVersion || await confirmTerms();
 if(!accepted)return false;
 const result=await complete({session,authorizationCode:credential.authorizationCode,identityToken:credential.identityToken,termsVersion});
 if(result?.ready!==true)throw Error('Mia could not finish Apple sign-in.');
 await publish(session);
 return true;
}
