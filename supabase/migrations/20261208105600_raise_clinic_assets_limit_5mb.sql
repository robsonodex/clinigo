-- Alinha o limite de tamanho do bucket publico clinic-assets para 5MB (5242880 bytes)
-- e adiciona image/jpg aos MIME types permitidos, em paridade com next.config.js (10mb)
-- e app/actions/white-label.ts (5MB).
--
-- Rollback (down):
-- UPDATE storage.buckets
-- SET file_size_limit = 2097152,
--     allowed_mime_types = ARRAY['image/png','image/jpeg','image/webp','image/svg+xml','image/gif'],
--     updated_at = NOW()
-- WHERE id = 'clinic-assets';

UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/png','image/jpeg','image/jpg','image/webp','image/svg+xml','image/gif'],
    updated_at = NOW()
WHERE id = 'clinic-assets';
