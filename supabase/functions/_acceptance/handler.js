// Deployment-scoped acceptance provisioning. No real business records or secrets
// are returned. A fresh Ed25519 key, fixed run and expiry bind every invocation.
export function acceptanceHandler({ config, env, createClient, fetcher = fetch }) {
  const json = (status, body) => new Response(JSON.stringify(body), {status, headers: {'Content-Type':'application/json'}});
  return async req => {
    if (req.method !== 'POST') return json(405,{error:'method'});
    if (env('SUPABASE_URL') !== config.url || Date.now() > config.expires) return json(403,{error:'expired_or_project'});
    try {
      const text = await req.text();
      if (text.length > 20000) return json(400,{error:'size'});
      const signature = Uint8Array.from(atob(req.headers.get('X-Capo-Signature') || ''),c=>c.charCodeAt(0));
      const key = await crypto.subtle.importKey('raw',Uint8Array.from(atob(config.publicKey),c=>c.charCodeAt(0)),{name:'Ed25519'},false,['verify']);
      if (!await crypto.subtle.verify('Ed25519',key,signature,new TextEncoder().encode(text))) return json(403,{error:'signature'});
      const body=JSON.parse(text);
      if (body.run !== config.run || body.action !== 'provision' || !Array.isArray(body.users) || body.users.length !== 5) return json(400,{error:'scope'});
      const labels=['admin','auditor_a','auditor_b','direction','outsider'];
      for (let i=0;i<labels.length;i++) {
        const user=body.users[i];
        if (user.label!==labels[i] || user.email!==`capo.acceptance.${config.run}.${labels[i]}@example.test` || typeof user.password!=='string' || user.password.length<24) return json(400,{error:'synthetic_users_only'});
      }
      // This project is now used by Alejandro. Historical helpers must never
      // recreate acceptance identities in that shared environment.
      if(config.ref==='pvbrrjaceohzievqhqjp' || env('SUPABASE_URL')==='https://pvbrrjaceohzievqhqjp.supabase.co')return json(410,{error:'production_test_provisioning_retired'});
      const operator=req.headers.get('X-Capo-Operator') || '';
      const guard=async()=>{
        const response=await fetcher(`https://api.supabase.com/v1/projects/${config.ref}`,{headers:{Authorization:`Bearer ${operator}`}});
        if (!response.ok) throw Error('guard');
        const project=await response.json();
        if ((project.ref||project.id)!==config.ref || (project.organization_slug||project.organization_id)!==config.org) throw Error('guard');
      };
      await guard();
      const server=createClient(config.url,env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
      const types=['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime','video/3gpp','video/ogg'];
      const {data:existing}=await server.storage.getBucket('capo-evidence');
      if (existing) {
        if (existing.public || Number(existing.file_size_limit)!==20971520 || JSON.stringify([...existing.allowed_mime_types].sort())!==JSON.stringify([...types].sort())) return json(409,{error:'existing_bucket_differs'});
      } else {
        await guard();
        const {error}=await server.storage.createBucket('capo-evidence',{public:false,fileSizeLimit:20971520,allowedMimeTypes:types});
        if (error) return json(502,{error:'bucket_creation'});
      }
      const users=[];
      for (const user of body.users) {
        await guard();
        const {data,error}=await server.auth.admin.createUser({email:user.email,password:user.password,email_confirm:true,user_metadata:{capo_acceptance_run:config.run}});
        if (error) {
          // Reconcile only the exact synthetic email for this deployment/run.
          const listed=await server.auth.admin.listUsers({page:1,perPage:1000});
          const found=listed.data?.users?.find(u=>u.email===user.email && u.user_metadata?.capo_acceptance_run===config.run);
          if (!found) return json(502,{error:'test_user_creation'});
          const login=createClient(config.url,env('SUPABASE_ANON_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
          const identity=await login.auth.signInWithPassword({email:user.email,password:user.password});
          if (identity.error || identity.data?.user?.id!==found.id) return json(409,{error:'existing_test_identity_not_owned'});
          users.push({label:user.label,id:found.id});
        } else users.push({label:user.label,id:data.user.id});
      }
      return json(200,{ok:true,project_ref:config.ref,bucket:'capo-evidence',users});
    } catch { return json(403,{error:'acceptance_provisioning_denied'}); }
  };
}
