import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aksiTersedia, langkah, type Peran, type Status } from '../src/alur.ts';

const p = (peran: Peran, prodi: string | null = null) => ({ peran, prodi });

test('Surat Keterangan Aktif Kuliah: BAAK approves, then Wakil Ketua 1 signs', () => {
  const s = (status: Status) => ({ jenis: 'aktif_kuliah' as const, status, prodi: 'TI' });
  assert.deepEqual(langkah(s('menunggu_baak'), p('baak'), 'setujui'), { ke: 'menunggu_ttd', beriNomor: true });
  assert.deepEqual(langkah(s('menunggu_ttd'), p('wk1'), 'tanda_tangan'), { ke: 'diterbitkan', beriNomor: false });
  assert.equal(langkah(s('menunggu_ttd'), p('baak'), 'tanda_tangan'), null);
});

test('Surat Keterangan Lulus: Kaprodi, BAAK, then Wakil Ketua 1', () => {
  const path: [Status, Peran, 'setujui' | 'tanda_tangan', Status, boolean][] = [
    ['menunggu_kaprodi', 'kaprodi', 'setujui', 'menunggu_baak', false],
    ['menunggu_baak', 'baak', 'setujui', 'menunggu_ttd', true],
    ['menunggu_ttd', 'wk1', 'tanda_tangan', 'diterbitkan', false],
  ];
  for (const [status, peran, aksi, ke, beriNomor] of path) {
    assert.deepEqual(langkah({ jenis: 'lulus', status, prodi: 'TI' }, p(peran, 'TI'), aksi), { ke, beriNomor });
  }
});

test('a Kaprodi cannot act for another study program', () => {
  assert.deepEqual(aksiTersedia({ jenis: 'lulus', status: 'menunggu_kaprodi', prodi: 'SI' }, p('kaprodi', 'TI')), []);
});

test('finished letters cannot be rejected, and only BAAK cancels', () => {
  const s = { jenis: 'lulus' as const, status: 'diterbitkan' as const, prodi: 'TI' };
  assert.deepEqual(aksiTersedia(s, p('baak')), ['batalkan']);
  for (const r of ['wk1', 'admin', 'mahasiswa'] as const) assert.deepEqual(aksiTersedia(s, p(r)), []);
});
