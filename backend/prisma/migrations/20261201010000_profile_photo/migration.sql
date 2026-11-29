-- Add an optional, server-generated profile photo reference.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "photoUrl" TEXT;