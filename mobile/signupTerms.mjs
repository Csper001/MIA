// Version of the launch terms and privacy notice presented when creating an account.
// This metadata records the user's signup declaration; it is not a tamper-proof audit log.
export const SIGNUP_TERMS_VERSION = '2026-12-21-launch-v1';
export function signupTermsMetadata(accepted, now = new Date()) {
 if (accepted !== true) throw new Error('Agree to the Terms of Service and acknowledge the Privacy Policy to create an account.');
 return {mia_terms_version:SIGNUP_TERMS_VERSION,mia_terms_accepted_at:now.toISOString()};
}
