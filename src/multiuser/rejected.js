import {recordsOf,dataOf,keyOf} from './model.js';
export function repairDeniedChanges(data,rejected){
 const rows=new Map(recordsOf(data).map(r=>[keyOf(r),r]));
 for(const {operation,record} of rejected){const key=keyOf(operation);if(record)rows.set(key,record);else rows.delete(key);}
 return {...dataOf([...rows.values()]),token:data.token,savedAt:data.savedAt};
}
