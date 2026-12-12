-- Our own uploads and our own AI-generated illustrations need no author or licence; anything else still does.
ALTER TABLE "GearImage" DROP CONSTRAINT "GearImage_provenance";
ALTER TABLE "GearImage" ADD CONSTRAINT "GearImage_provenance" CHECK ("source" IN ('UPLOAD', 'AI') OR ("author" IS NOT NULL AND length(trim("author")) > 0 AND "licence" IS NOT NULL AND length(trim("licence")) > 0 AND "sourceUrl" IS NOT NULL AND length(trim("sourceUrl")) > 0));
