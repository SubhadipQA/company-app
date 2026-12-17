import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';

export const logosDir = fileURLToPath(new URL('../../../uploads/logos', import.meta.url));
mkdirSync(logosDir, { recursive: true });

const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

export const logoUpload = multer({
  storage: multer.diskStorage({
    destination: logosDir,
    filename: (_req, file, callback) => {
      callback(null, `${randomUUID()}${MIME_EXTENSIONS[file.mimetype] ?? ''}`);
    },
  }),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    callback(null, file.mimetype in MIME_EXTENSIONS);
  },
});
