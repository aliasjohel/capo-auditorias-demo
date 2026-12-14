import { canWrite } from './model.js';

const kinds = {audit:'auditoría',branch:'sucursal',sector:'sector',control:'punto de control',config:'configuración'};
const state = record => record?.deleted ? 'Archivada' :
  record?.payload?.status === 'completed' ? 'Finalizada' :
  record?.payload?.status === 'draft' ? 'En curso' : 'Guardada';

export function conflictPresentation(conflict, profile, user) {
  const {operation, remote} = conflict;
  const noun = kinds[operation.kind] || 'registro';
  const deletion = !!operation.deleted;
  const payload = operation.payload;
  const title = payload.branch?.name || (typeof payload.branch === 'string' && payload.branch) || payload.name || noun;
  const allowLocal = canWrite(profile, operation) && !(profile.role === 'auditor' && remote?.created_by && remote.created_by !== user);
  const local = deletion
    ? `Solicitud pendiente: eliminar ${noun}. Basada en revisión ${operation.expected_revision}.`
    : `Solicitud pendiente: guardar cambios. Basada en revisión ${operation.expected_revision}.`;
  let shared = remote ? `Versión compartida: ${state(remote)} · revisión ${remote.revision}.` : 'No hay una versión compartida disponible.';
  if (remote?.kind === 'audit' && !remote.deleted) {
    const items = remote.payload.items || [];
    shared += ` Fotografías: ${items.reduce((n,i)=>n+(i.photos?.length||0),0)} · videos: ${items.reduce((n,i)=>n+(i.videos?.length||0),0)} · firmas de sectores: ${remote.payload.sectorSignatures?.length||0} · firma del encargado: ${remote.payload.managerSignature?'sí':'no'}.`;
  }
  return {
    title, local, shared, allowLocal,
    explanation: deletion ? 'Conservar versión compartida cancela la solicitud local de eliminación. Mantener la solicitud vuelve a intentar eliminar el registro. Ambas copias se conservan en recuperación.' : '',
    localLabel: deletion ? 'Mantener solicitud de eliminación' : 'Conservar mi versión',
    confirmation(choice) {
      if (deletion) return choice === 'local'
        ? `Vas a volver a solicitar la eliminación del registro (${noun}) sobre la revisión compartida. ¿Confirmás? Conservá antes el respaldo de ambas versiones.`
        : '¿Confirmás cancelar la solicitud local de eliminación y conservar la versión compartida? Ambas copias quedan en recuperación.';
      return '¿Confirmás la versión que querés conservar? Conservá antes el respaldo de ambas.';
    },
  };
}
