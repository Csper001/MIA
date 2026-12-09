// Keep stale asynchronous account checks from restoring a signed-out user.
export function accountGate(publish,verify){
 let revision=0,active=true,current=null;
 return {
  async apply(session){
   const version=++revision;
   const id=session?.user?.id||null;
   if(current!==id||!id){current=null;publish(null);}
   if(!id)return;
   try{await verify(session);if(active&&version===revision){current=id;publish(id);}}
   catch{if(active&&version===revision){current=null;publish(null);}}
  },
  close(){active=false;revision++;}
 };
}
