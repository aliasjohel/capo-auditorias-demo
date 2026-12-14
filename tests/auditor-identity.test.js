import test from 'node:test';
import assert from 'node:assert/strict';
import {authenticatedAuditFields} from '../src/auditor-identity.js';
import {initialData,createAudit,validateBackup} from '../src/domain.js';
test('identidad autenticada prevalece sobre el formulario y conserva nombre e ID tras cambiar el perfil',()=>{
 const profile={active:true,user_id:crypto.randomUUID(),display_name:'Nombre Apellido'};
 const fields=authenticatedAuditFields({auditor:'Otra persona',auditorUserId:crypto.randomUUID(),date:'2026-12-13'},profile);
 assert.equal(fields.auditor,'Nombre Apellido');assert.equal(fields.auditorUserId,profile.user_id);
 profile.display_name='Nombre posterior';profile.active=false;assert.equal(fields.auditor,'Nombre Apellido');assert.throws(()=>authenticatedAuditFields({},profile),/identidad/);
});
test('respaldos antiguos siguen válidos y los nuevos conservan el ID del auditor sin aceptar identificadores inválidos',()=>{
 const d=initialData();d.branches=[{id:crypto.randomUUID(),name:'Sintética',active:true}];const a=createAudit(d,{branchId:d.branches[0].id,date:'2026-12-13',startTime:'10:00',auditor:'Auditor original',responsible:'',general:''});d.audits=[a];
 const check=()=>validateBackup({format:'capo-backup',version:1,data:d});assert.doesNotThrow(check);a.auditorUserId=crypto.randomUUID();assert.equal(check().audits[0].auditorUserId,a.auditorUserId);a.auditorUserId='otra cuenta';assert.throws(check,/Auditoría/);
});
test('historial e informes HTML Excel y PDF usan el nombre guardado aunque cambie o se desactive el perfil',async()=>{
 const {selectReport,reportHTML}=await import('../src/reports.js'),{workbook}=await import('../src/export.js'),{pdfDefinition}=await import('../src/pdf.js');
 const d=initialData(),profile={active:true,user_id:crypto.randomUUID(),display_name:'Auditor Original'};d.branches=[{id:crypto.randomUUID(),name:'Sintética',active:true}];d.controls=[{id:crypto.randomUUID(),sectorId:d.sectors[0].id,name:'Control',active:true,order:0,branchIds:[]}];
 const a=createAudit(d,authenticatedAuditFields({branchId:d.branches[0].id,date:'2026-12-13',startTime:'10:00',responsible:'',general:''},profile));a.status='completed';a.items[0].status='observed';a.items[0].observation='Prueba';d.audits=[a];profile.display_name='Nombre Nuevo';profile.active=false;
 const reports=selectReport(d);assert.ok(reportHTML(reports).includes('Auditor Original'));assert.ok(!reportHTML(reports).includes('Nombre Nuevo'));assert.equal((await workbook(reports)).worksheets[0].getRow(2).getCell(3).value,'Auditor Original');assert.ok(JSON.stringify(await pdfDefinition(reports)).includes('Auditor Original'));assert.equal(d.audits[0].auditorUserId,profile.user_id);
});
