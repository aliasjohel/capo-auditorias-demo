const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().trim();
export function filterUsers(users,query='',state='active'){
  const terms=normalize(query).split(/\s+/).filter(Boolean);
  return users.filter(user=>{
    if(state==='active' && (!user.active || user.deleted_at))return false;
    if(state==='inactive' && (user.active || user.deleted_at))return false;
    if(state==='deleted' && !user.deleted_at)return false;
    const text=normalize([user.first_name,user.last_name,user.display_name,user.email].join(' '));
    return terms.every(term=>text.includes(term));
  });
}
