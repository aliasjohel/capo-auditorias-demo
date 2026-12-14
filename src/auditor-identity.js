// Capture the authorized session's name once. Reports always use the audit's
// snapshot, never a live profile lookup. Server created_by remains authoritative.
export function authenticatedAuditFields(fields, profile) {
  if(!profile?.active || !profile.user_id || !profile.display_name?.trim())
    throw Error('No se pudo verificar la identidad del auditor. Volvé a verificar la cuenta.');
  return {...fields,auditor:profile.display_name.trim(),auditorUserId:profile.user_id};
}
