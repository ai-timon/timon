/**
 * Relationships of an OOXML package: how a target becomes a path inside the
 * archive, and which relationships name a part of it at all.
 */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { openXlsx } from './xlsx';
import { readRels, resolveTarget } from './xml';
import { Zip } from './zip';
import { makeZip } from './zip-fixture';

(globalThis as { DOMParser?: unknown }).DOMParser = new JSDOM('').window.DOMParser;

const RELS = 'xl/_rels/workbook.xml.rels';
const relsZip = (relationships: string) => new Zip(makeZip([{ name: RELS, data: `<Relationships>${relationships}</Relationships>` }]));

test('resolveTarget: relative, absolute and parent targets', () => {
  assert.equal(resolveTarget('xl', 'worksheets/sheet1.xml'), 'xl/worksheets/sheet1.xml');
  assert.equal(resolveTarget('xl', '/xl/worksheets/sheet1.xml'), 'xl/worksheets/sheet1.xml');
  assert.equal(resolveTarget('xl/worksheets', '../sharedStrings.xml'), 'xl/sharedStrings.xml');
});

test('resolveTarget: backslashes separate segments like slashes', () => {
  assert.equal(resolveTarget('xl', 'worksheets\\sheet1.xml'), 'xl/worksheets/sheet1.xml');
  assert.equal(resolveTarget('xl', '\\xl\\worksheets\\sheet1.xml'), 'xl/worksheets/sheet1.xml');
  assert.equal(resolveTarget('xl/worksheets', '..\\sharedStrings.xml'), 'xl/sharedStrings.xml');
  assert.equal(resolveTarget('xl\\worksheets', '../sharedStrings.xml'), 'xl/sharedStrings.xml');
});

test('readRels: external relationships are left out, internal ones kept', async () => {
  const rels = await readRels(relsZip(`
    <Relationship Id="rId1" Target="https://example.com" TargetMode="External"/>
    <Relationship Id="rId2" Target="https://example.com/value" TargetMode="external"/>
    <Relationship Id="rId3" Target="https://example.com/name" targetmode="external"/>
    <Relationship Id="rId4" Target="worksheets/sheet1.xml" TargetMode="Internal"/>
    <Relationship Id="rId5" Target="worksheets/sheet2.xml"/>`), RELS);
  assert.deepEqual([...rels], [['rId4', 'worksheets/sheet1.xml'], ['rId5', 'worksheets/sheet2.xml']]);
});

test('xlsx: a workbook whose sheet target uses backslashes opens', async () => {
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const book = await openXlsx(new Zip(makeZip([
    { name: 'xl/workbook.xml', data: `<workbook ${ns}><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: RELS, data: '<Relationships><Relationship Id="rId1" Target="worksheets\\sheet1.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', data: `<worksheet ${ns}><sheetData><row r="1"><c r="A1" t="str"><v>hello</v></c></row></sheetData></worksheet>` },
  ])));
  assert.match(JSON.stringify(await book.load(0)), /hello/);
});
