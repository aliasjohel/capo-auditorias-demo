import {recordsOf,dataOf,keyOf} from './model.js';
export function repairDeniedChanges(data,rejected){
 const rows=new Map(recordsOf(data).map(r=>[keyOf(r),r]));
 for(const {operation,record} of rejected){const key=keyOf(operation);if(record)rows.set(key,record);else rows.delete(key);}
 return {...dataOf([...rows.values()]),token:data.token,savedAt:data.savedAt};
}
export function recoverableAudits(workspace) {
 const latest=new Map();
 for(const r of workspace.resolutions||[])if(r.operation?.kind==='audit')latest.set(keyOf(r.operation),r);
 return [...latest.values()].filter(r=>r.choice==='rejected' && !r.retriedAt && !r.operation.deleted && !(r.related||[]).some(p=>p.deleted));
}
