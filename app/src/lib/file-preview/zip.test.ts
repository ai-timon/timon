/**
 * How the zip reader finds the end-of-central-directory record: the archive's
 * trailing comment is free bytes, and may hold the record's own signature.
 */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { PreviewError, Zip } from './zip';
import { makeZip } from './zip-fixture';

const EOCD_SIZE = 22;
const SIGNATURE = [0x50, 0x4b, 0x05, 0x06];

/** Appends `comment` to an archive that has none, declaring `declared` bytes of it. */
function withComment(archive: ArrayBuffer, comment: Uint8Array, declared = comment.length): ArrayBuffer {
  const out = new Uint8Array(archive.byteLength + comment.length);
  out.set(new Uint8Array(archive));
  out.set(comment, archive.byteLength);
  new DataView(out.buffer).setUint16(archive.byteLength - EOCD_SIZE + 20, declared, true);
  return out.buffer;
}

/** The signature, then enough bytes for the backward search to land on it first. */
const signatureComment = new Uint8Array([...SIGNATURE, ...new Array<number>(40).fill(0x41)]);

const archive = () => makeZip([{ name: 'a.txt', data: 'content' }]);
const isCorrupt = (err: unknown) => err instanceof PreviewError && err.code === 'corrupt';

test('an archive with an ordinary comment opens', async () => {
  const zip = new Zip(withComment(archive(), new TextEncoder().encode('made by a test')));
  assert.equal(await zip.text('a.txt'), 'content');
});

test('an archive whose comment holds the end-of-directory signature opens', async () => {
  const zip = new Zip(withComment(archive(), signatureComment));
  assert.deepEqual(zip.names(), ['a.txt']);
  assert.equal(await zip.text('a.txt'), 'content');
});

test('an archive whose comment length does not match its tail is corrupt', () => {
  const comment = new TextEncoder().encode('made by a test');
  for (const declared of [0, comment.length - 1, comment.length + 1, 0xffff]) {
    assert.throws(() => new Zip(withComment(archive(), comment, declared)), isCorrupt, `declared ${declared}`);
  }
  assert.throws(() => new Zip(withComment(archive(), signatureComment, 1)), isCorrupt);
});
