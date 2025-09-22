-- AlterTable
ALTER TABLE "public"."roles" ADD COLUMN     "menu_config" JSONB NOT NULL DEFAULT '[]';
