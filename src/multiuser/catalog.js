export async function catalogRetirement({client,store,engine,flush,online},request){
 if(!online)throw Error('Conectate para verificar las auditorías en curso antes de eliminar.');
 await flush?.();await engine.run();
 if(store.profile.role!=='admin'||!store.profile.active)throw Error('Esta operación requiere administración vigente.');
 const state=await store.transitionStatus();
 if(state.pending||state.conflicts)throw Error('Sincronizá o resolvé los cambios pendientes antes de eliminar. Se conservan en este dispositivo.');
 const result=await client.rpc('capo_retire_catalog',request);
 if(result.error)throw Error(result.error.message||'No se pudo confirmar la eliminación. Actualizá la lista.');
 if(result.data.record)await engine.run();
 return result.data;
}
