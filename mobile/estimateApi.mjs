export function validEstimateZip(value) {
 return value === '' || /^[0-9]{5}$/.test(value);
}
export function estimatePath(id) {
 if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error('Invalid saved makeover.');
 return '/api/makeovers/' + encodeURIComponent(id) + '/estimate';
}
export async function fetchEstimate(base,id,token,zip,send=fetch) {
 if (!token) throw new Error('Sign in again.');
 const create=zip!==undefined;
 if (create && !validEstimateZip(zip)) throw new Error('Enter a five-digit US ZIP or leave it blank.');
 const resp=await send(base+estimatePath(id),{method:create?'POST':'GET',headers:{Authorization:'Bearer '+token,...(create?{'Content-Type':'application/json'}:{})},...(create?{body:JSON.stringify({zip_code:zip})}:{}),redirect:'error'});
 if(!resp.ok){
  const data=await resp.json().catch(()=>({}));
  throw new Error(typeof data.detail==='string'?data.detail:resp.status===401?'Sign in again.':'Project budget is temporarily unavailable.');
 }
 const data=await resp.json();
 if(typeof data.available!=='boolean'||!Object.hasOwn(data,'estimate'))throw new Error('Unexpected project budget.');
 return data;
}
