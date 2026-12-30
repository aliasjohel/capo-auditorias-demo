import {catalogAvailable} from '../catalog.js';

// The server remains authoritative. These effective rows only drive the local
// editor and its previously authorized offline snapshot.
export function effectiveBranches(profile, assigned, branches) {
  if (!profile.all_branches) return assigned;
  return branches.filter(b=>!b.deleted && catalogAvailable({...b.payload,testData:b.test_data})).map(b=>({
    branch_id:b.id,
    can_audit:profile.role==='auditor' && !!profile.all_can_audit,
    can_report:!!profile.all_can_report,
  }));
}
export function canEditOwnedAudit(profile,user,record,owner) {
  return !!profile?.active && (profile.role==='admin' || (
    profile.role==='auditor' && owner===user && !!record &&
    profile.branches?.some(b=>b.branch_id===record.branch_id && b.can_audit)
  ));
}
