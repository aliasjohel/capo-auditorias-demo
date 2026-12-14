const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().trim();
export const catalogAvailable=item=>!!item?.active&&!item.deletedAt&&!item.testData;
export function filterCatalog(items,query='',state='active',describe=()=> ''){
 const terms=normalize(query).split(/\s+/).filter(Boolean);
 return items.filter(item=>{
  if(state==='active'&&!catalogAvailable(item))return false;
  if(state==='inactive'&&(item.active||item.deletedAt))return false;
  if(state==='deleted'&&!item.deletedAt)return false;
  const text=normalize([item.name,item.code,item.address,item.description,describe(item)].join(' '));
  return terms.every(term=>text.includes(term));
 });
}
export function catalogDrafts(data,collection,id){
 return data.audits.filter(a=>a.status==='draft'&&(collection==='branches'?a.branchId===id:collection==='sectors'?a.items.some(i=>i.sectorId===id):a.items.some(i=>i.id===id)));
}
export function retireCatalog(data,collection,id){
 const item=data[collection].find(x=>x.id===id);
 if(!item)throw Error('El elemento ya no está disponible. Actualizá la lista.');
 if(!item.deletedAt){item.active=false;item.deletedAt=new Date().toISOString();}
 return item;
}
