// Scope catalog shared by the app and offline tests. No network calls.
export const creativePhotoEnabled = process.env.EXPO_PUBLIC_PUBLIC_ACCOUNTS_ENABLED === 'true' &&
 process.env.EXPO_PUBLIC_CREATIVE_PHOTOS_ENABLED === 'true';
export const scopes = {
 home:{label:'Home & spaces',categoryLabel:'Your space',categories:['Kitchen','Living room','Bedroom','Bathroom','Exterior','Landscaping'],styles:['Warm modern','Coastal','Traditional','Scandinavian','Farmhouse'],guided:'Redesign this space in the selected style. Update appropriate finishes, furnishings and decor while preserving the architecture and camera viewpoint.',example:'e.g. Add an attached garage on the left, keeping the existing siding.'},
 personal:{label:'Personal style',categoryLabel:'What to style',categories:['Full-body outfit','Portrait & makeup','Hair','Accessories'],styles:['Everyday','Classic','Modern','Formal','Creative'],guided:'Create a tasteful styling preview focusing on the selected category and style. Preserve the person’s identity, natural features, body proportions and all unrequested details.',example:'e.g. Show me with shoulder-length hair and a navy jacket. Keep my face recognizable.'},
 creative:{label:'Creative photos',categoryLabel:'Your idea',categories:['Background','Fantasy scene','Pet portraits','Photo restoration','Artistic portraits'],styles:['Photorealistic','Cinematic','Illustrated','Vintage','Whimsical'],guided:'Create the selected photographic or artistic transformation in the selected style. Keep unrequested subjects and details recognizable, with appropriate clothing and age-appropriate content.',example:'e.g. Turn my photo into a whimsical woodland portrait with my dog.'}
};
export function normalizeScope(value){return Object.hasOwn(scopes,value)?value:'home';}
export function requestScope(value,enabled=creativePhotoEnabled){
 if(!Object.hasOwn(scopes,value))throw new Error('Choose a valid editing mode.');
 if(value!=='home'&&!enabled)throw new Error('Creative photo editing is not available yet.');
 return value;
}
export function consentVersion(scope){return scope==='home'?'v1':'v2';}
