import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

type BucketConfig = {
  id: string;
  fileSizeLimit: number;
  description: string;
};

const MIB = 1024 * 1024;

function getRequiredEnv(name: string) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

function getBucketName(name: string, fallback: string) {
  return process.env[name]?.trim() || fallback;
}

function validateBucketName(bucketName: string) {
  if (
    !bucketName ||
    bucketName.length > 100 ||
    bucketName !== bucketName.trim() ||
    bucketName.includes("/") ||
    bucketName.includes("\\") ||
    !/^[\w!.*'() &$@=;:+,?-]+$/.test(bucketName)
  ) {
    throw new Error(`Invalid Supabase Storage bucket name: ${bucketName}`);
  }
}

function isMissingBucketError(error: unknown) {
  const candidate = error as {
    status?: number;
    statusCode?: string;
    message?: string;
  };
  const message = candidate?.message ?? "";
  return (
    candidate?.status === 404 ||
    candidate?.statusCode === "404" ||
    /not found|does not exist/i.test(message)
  );
}

async function main() {
  const supabaseUrl = getRequiredEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceRoleKey = getRequiredEnv("SUPABASE_SERVICE_ROLE_KEY");

  const buckets: BucketConfig[] = [
    {
      id: getBucketName("SUPABASE_DOST_FORMS_BUCKET", "dost-forms"),
      fileSizeLimit: 25 * MIB,
      description: "Official DOST form files",
    },
    {
      id: getBucketName("SUPABASE_UPLOADS_BUCKET", "uploads"),
      fileSizeLimit: 10 * MIB,
      description: "Private operational uploads",
    },
    {
      id: "chat-uploads",
      fileSizeLimit: 10 * MIB,
      description: "Private chat and announcement attachments",
    },
  ];

  const seen = new Set<string>();
  for (const bucket of buckets) {
    validateBucketName(bucket.id);
    if (seen.has(bucket.id)) {
      throw new Error(`Duplicate Supabase Storage bucket configured: ${bucket.id}`);
    }
    seen.add(bucket.id);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  for (const bucket of buckets) {
    const options = {
      public: false,
      fileSizeLimit: bucket.fileSizeLimit,
      allowedMimeTypes: null,
    };

    const { data: existingBucket, error: getError } =
      await supabase.storage.getBucket(bucket.id);

    if (existingBucket) {
      const { error: updateError } = await supabase.storage.updateBucket(
        bucket.id,
        options,
      );
      if (updateError) {
        throw new Error(
          `Failed to update bucket ${bucket.id}: ${updateError.message}`,
        );
      }
      console.log(`Updated private bucket: ${bucket.id} (${bucket.description})`);
      continue;
    }

    if (getError && !isMissingBucketError(getError)) {
      throw new Error(`Failed to inspect bucket ${bucket.id}: ${getError.message}`);
    }

    const { error: createError } = await supabase.storage.createBucket(
      bucket.id,
      options,
    );
    if (createError) {
      throw new Error(
        `Failed to create bucket ${bucket.id}: ${createError.message}`,
      );
    }
    console.log(`Created private bucket: ${bucket.id} (${bucket.description})`);
  }

  console.log("Supabase Storage setup completed.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
