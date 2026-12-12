// Public identity only. The project's owner/organization is not an application
// identifier. A transfer of this SAME project must not create a new local vault.
export const PROJECT_REF = "pvbrrjaceohzievqhqjp";
export const PROJECT_URL = `https://${PROJECT_REF}.supabase.co`;
export const authStorageKey = () => `capo-v2-auth-${PROJECT_REF}`;
export const accountDatabaseName = (projectRef, userId) =>
  `capo-v2-${projectRef}-${userId}`;
