import test from 'node:test';import assert from 'node:assert/strict';import {historyView,historyOptions,assertReportVisible} from '../src/archive-visibility.js';import {initialData,createAudit,metrics,filtered} from '../src/domain.js';import {selectReport,reportHTML} from '../src/reports.js';import {workbook} from '../src/export.js';import {recordsOf,dataOf} from '../src/multiuser/model.js';
import {archiveData} from './fixtures/archive-data.js';

test('archivos: ficticios nunca vuelven, historial real requiere alcance explícito y originales permanecen intactos',async()=>{
 const d=archiveData(),original=JSON.stringify(d);assert.equal(metrics(historyView(d)).completed,1);assert.equal(metrics(historyView(d)).observed,1);assert.equal(filtered(d).length,1);assert.equal(filtered(d,{includeArchived:true}).length,2);
 for(const collection of ['branches','sectors','controls']){assert.equal(historyOptions(d,collection).length,1);assert.equal(historyOptions(d,collection,{includeArchived:true}).length,2);assert.ok(!historyOptions(d,collection,{includeArchived:true}).some(x=>/fictici/i.test(x.name)));}
 for(const includeArchived of [false,true]){const reports=selectReport(d,{includeArchived});assert.equal(reports.length,includeArchived?2:1);assert.ok(!/fictici|Prueba que/.test(reportHTML(reports)));const wb=await workbook(reports,{data:d});assert.ok(!/fictici|Prueba que/.test(JSON.stringify(wb.worksheets.map(s=>s.getSheetValues()))));}
 const hidden=recordsOf(d).filter(r=>r.test_data);assert.throws(()=>assertReportVisible(d.audits,hidden),/volvé a generar/);assert.doesNotThrow(()=>assertReportVisible(selectReport(d),hidden));
 assert.equal(JSON.stringify(d),original);
});
test('procedencia de prueba viaja como metadato separado del payload y persiste en la copia local',()=>{
 const d=archiveData(),rows=recordsOf(d);assert.ok(rows.some(r=>r.test_data));assert.ok(rows.every(r=>!Object.hasOwn(r.payload,'testData')));const restored=dataOf(rows);assert.ok(restored.branches.find(b=>b.testData));assert.equal(filtered(restored).length,1);
 const untrusted=dataOf([{kind:'branch',id:d.branches[0].id,payload:{...d.branches[0],testData:true}}]);assert.equal(untrusted.branches[0].testData,undefined);
});
