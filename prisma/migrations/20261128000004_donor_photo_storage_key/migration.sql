ALTER TABLE "donors"
ADD COLUMN IF NOT EXISTS "photo_storage_key" VARCHAR(300);
