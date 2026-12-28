CREATE TABLE IF NOT EXISTS pengguna (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE,
  nama text NOT NULL,
  peran text NOT NULL CHECK (peran IN ('mahasiswa','baak','kaprodi','wk1','admin')),
  prodi text CHECK (prodi IN ('TI','RPL','SI','MI','KA')),
  nip text,
  password_hash text NOT NULL,
  wajib_ganti_password boolean NOT NULL DEFAULT true,
  aktif boolean NOT NULL DEFAULT true,
  push_token text,
  CHECK (peran <> 'kaprodi' OR prodi IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS sesi (
  token_hash bytea PRIMARY KEY,
  pengguna_id uuid NOT NULL REFERENCES pengguna ON DELETE CASCADE,
  kedaluwarsa timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS mahasiswa (
  nim text PRIMARY KEY,
  pengguna_id uuid NOT NULL UNIQUE REFERENCES pengguna,
  nama text NOT NULL,
  prodi text NOT NULL CHECK (prodi IN ('TI','RPL','SI','MI','KA')),
  tempat_lahir text NOT NULL,
  tanggal_lahir date NOT NULL,
  semester int NOT NULL,
  tahun_akademik text NOT NULL,
  status text NOT NULL CHECK (status IN ('aktif','lulus','nonaktif')),
  ipk numeric(3,2),
  tanggal_lulus date,
  CHECK (status <> 'lulus' OR (ipk IS NOT NULL AND tanggal_lulus IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS ca (
  satu boolean PRIMARY KEY DEFAULT true CHECK (satu),
  cert_pem text NOT NULL,
  kunci bytea NOT NULL
);

CREATE TABLE IF NOT EXISTS sertifikat (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pengguna_id uuid NOT NULL REFERENCES pengguna,
  -- NULL until the signer activates it with a passphrase of their own.
  serial text UNIQUE,
  cert_pem text,
  kunci bytea,
  berlaku_dari timestamptz,
  berlaku_sampai timestamptz,
  dicabut_pada timestamptz,
  alasan_cabut text,
  passphrase_gagal int NOT NULL DEFAULT 0,
  terkunci_sampai timestamptz,
  dibuat timestamptz NOT NULL DEFAULT now()
);
-- Databases created before passphrases replaced PINs.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'sertifikat' AND column_name = 'pin_gagal') THEN
    ALTER TABLE sertifikat RENAME COLUMN pin_gagal TO passphrase_gagal;
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS satu_sertifikat_aktif ON sertifikat (pengguna_id) WHERE dicabut_pada IS NULL;

CREATE TABLE IF NOT EXISTS surat (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jenis text NOT NULL CHECK (jenis IN ('aktif_kuliah','lulus')),
  nim text NOT NULL REFERENCES mahasiswa,
  prodi text NOT NULL,
  status text NOT NULL,
  -- Student data as it was when requested, so later imports cannot change a letter in progress.
  data jsonb NOT NULL,
  whatsapp text,
  bukti bytea,
  bukti_mime text,
  nomor text UNIQUE,
  token text NOT NULL UNIQUE,
  pdf bytea,
  pdf_sha256 text,
  sertifikat_id uuid REFERENCES sertifikat,
  diterbitkan_pada timestamptz,
  dibuat timestamptz NOT NULL DEFAULT now(),
  CHECK (status NOT IN ('diterbitkan','dibatalkan') OR (pdf IS NOT NULL AND nomor IS NOT NULL AND sertifikat_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS surat_status ON surat (status, dibuat);
CREATE INDEX IF NOT EXISTS surat_nim ON surat (nim, dibuat DESC);

CREATE TABLE IF NOT EXISTS riwayat (
  id bigserial PRIMARY KEY,
  surat_id uuid NOT NULL REFERENCES surat,
  pengguna_id uuid NOT NULL REFERENCES pengguna,
  aksi text NOT NULL,
  dari text,
  ke text NOT NULL,
  alasan text,
  pada timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS nomor_surat (tahun int PRIMARY KEY, terakhir int NOT NULL);

CREATE TABLE IF NOT EXISTS log_verifikasi (
  id bigserial PRIMARY KEY,
  surat_id uuid REFERENCES surat,
  cara text NOT NULL CHECK (cara IN ('qr','unggah')),
  hasil text NOT NULL,
  pada timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gambar (
  nama text PRIMARY KEY CHECK (nama IN ('ttd','stempel')),
  png bytea NOT NULL
);

CREATE TABLE IF NOT EXISTS notifikasi (
  id bigserial PRIMARY KEY,
  pengguna_id uuid NOT NULL REFERENCES pengguna ON DELETE CASCADE,
  surat_id uuid NOT NULL REFERENCES surat ON DELETE CASCADE,
  -- A task waits for this person to act; it is settled for everyone once anyone acts.
  tugas boolean NOT NULL,
  judul text NOT NULL,
  isi text NOT NULL,
  dibuat timestamptz NOT NULL DEFAULT now(),
  dibaca_pada timestamptz
);
CREATE INDEX IF NOT EXISTS notifikasi_pengguna ON notifikasi (pengguna_id, id DESC);
CREATE INDEX IF NOT EXISTS notifikasi_surat ON notifikasi (surat_id);
