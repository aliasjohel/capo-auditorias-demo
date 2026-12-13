import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
const require=createRequire(import.meta.url);

test('glob corregido: exclusiones absolutas con llaves y consumidores archiver/ExcelJS compatibles',async()=>{
  const base=path.resolve('_work');await mkdir(base,{recursive:true});
  const dir=await mkdtemp(path.join(base,'dependency-{capo}-'));
  try {
    await writeFile(path.join(dir,'publico.txt'),'ACEPTACIÓN sintética');
    await writeFile(path.join(dir,'excluir.txt'),'No incluir');
    const ignore=[path.join(dir,'excluir.txt').replaceAll('\\','/')];
    const zipRequire=createRequire(require.resolve('zip-stream/package.json'));
    for(const utils of [require('archiver-utils'),zipRequire('archiver-utils')]) {
      assert.deepEqual(utils.file.expand({cwd:dir,ignore},'*.txt').sort(),['publico.txt']);
      assert.deepEqual(utils.file.expand({cwd:dir},['*.txt','!excluir.txt']).sort(),['publico.txt']);
    }
    const archive=require('archiver')('zip');const chunks=[];
    const complete=new Promise((resolve,reject)=>{archive.on('data',chunk=>chunks.push(chunk));archive.on('end',resolve);archive.on('error',reject)});
    archive.glob('*.txt',{cwd:dir,ignore:['excluir.txt']});await archive.finalize();await complete;
    const zip=await JSZip.loadAsync(Buffer.concat(chunks));
    assert.deepEqual(Object.keys(zip.files),['publico.txt']);
    assert.equal(await zip.file('publico.txt').async('string'),'ACEPTACIÓN sintética');
    const writer=new ExcelJS.stream.xlsx.WorkbookWriter({useSharedStrings:true});
    writer.addWorksheet('Aceptación').addRow(['CAPO · áéíóú',51]).commit();await writer.commit();
    const loaded=new ExcelJS.Workbook();await loaded.xlsx.load(writer.stream.toBuffer());
    assert.equal(loaded.worksheets[0].getCell('A1').value,'CAPO · áéíóú');
    assert.equal(loaded.worksheets[0].getCell('B1').value,51);
  }finally {
    // Only the fresh fixture underneath this repository's ignored work folder.
    assert.equal(path.dirname(dir),base);
    assert.ok(path.basename(dir).startsWith('dependency-{capo}-'));
    await rm(dir,{recursive:true,force:true});
  }
});
