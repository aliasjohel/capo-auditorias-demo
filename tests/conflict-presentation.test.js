import test from 'node:test';
import assert from 'node:assert/strict';
import {conflictPresentation} from '../src/multiuser/conflicts.js';
const operation={kind:'audit',id:'audit',branch_id:'branch',deleted:true,expected_revision:1,payload:{branch:{name:'Sucursal sintética'},status:'draft'}};
const remote={...operation,deleted:false,revision:52,created_by:'auditor',payload:{status:'completed',items:[{photos:[{},{}],videos:[]}],managerSignature:{name:'Encargado'}}};
test('el conflicto distingue eliminar un borrador de guardar una auditoría finalizada',()=>{
 const p=conflictPresentation({operation,remote},{active:true,role:'admin'},'admin');
 assert.match(p.local,/eliminar auditoría.*revisión 1/);assert.match(p.shared,/Finalizada.*revisión 52.*Fotografías: 2.*encargado: sí/);
 assert.equal(p.localLabel,'Mantener solicitud de eliminación');assert.equal(p.allowLocal,true);
 assert.match(p.confirmation('remote'),/cancelar la solicitud local de eliminación/);assert.match(p.confirmation('local'),/volver a solicitar la eliminación/);
});
for(const role of ['auditor','direction'])test(role+' no recibe la acción de reintentar una eliminación',()=>{
 const p=conflictPresentation({operation,remote},{active:true,role,branches:[{branch_id:'branch',can_audit:true}]},'auditor');assert.equal(p.allowLocal,false);
});
test('la edición conserva su etiqueta y respeta al dueño del registro y los permisos actuales',()=>{
 const c={operation:{...operation,deleted:false},remote};
 const p=conflictPresentation(c,{active:true,role:'auditor',branches:[{branch_id:'branch',can_audit:true}]},'auditor');assert.equal(p.allowLocal,true);assert.equal(p.localLabel,'Conservar mi versión');assert.match(p.local,/guardar cambios/);
 assert.equal(conflictPresentation(c,{active:true,role:'auditor',branches:[{branch_id:'branch',can_audit:true}]},'otra-cuenta').allowLocal,false);
 assert.equal(conflictPresentation(c,{active:false,role:'admin'},'admin').allowLocal,false);
});
