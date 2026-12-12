"use node";

import { action } from "./_generated/server";
import { v } from "convex/values";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const s3 = new S3Client({
  region: "us-east-1",
  endpoint: "https://s3.filebase.io",
  credentials: {
    accessKeyId: process.env.FILEBASE_ACCESS_KEY!,
    secretAccessKey: process.env.FILEBASE_SECRET_KEY!,
  },
});

const BUCKET = process.env.FILEBASE_BUCKET!;

export const generateUploadUrl = action({
  args: { key: v.string(), contentType: v.string() },
  handler: async (_ctx, args) => {
    const command = new PutObjectCommand({
      Bucket: BUCKET,
      Key: args.key,
      ContentType: args.contentType,
    });
    return await getSignedUrl(s3, command, { expiresIn: 3600 });
  },
});

export const generateDownloadUrl = action({
  args: { key: v.string() },
  handler: async (_ctx, args) => {
    const command = new GetObjectCommand({
      Bucket: BUCKET,
      Key: args.key,
    });
    return await getSignedUrl(s3, command, { expiresIn: 3600 });
  },
});

export const deleteFile = action({
  args: { key: v.string() },
  handler: async (_ctx, args) => {
    const command = new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: args.key,
    });
    await s3.send(command);
    return true;
  },
});