// Backblaze B2 presigned upload helpers (S3-compatible).
// Generates presigned PUT URLs so the browser can upload directly to B2.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function getEnv(key: string): string {
  return (globalThis as any).process?.env?.[key] ?? Deno.env.get(key) ?? '';
}

async function hmacSha256(key: Uint8Array, data: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(data));
  return new Uint8Array(sig);
}

async function sha256Hex(data: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function getSignatureKey(
  secret: string,
  dateStamp: string,
  region: string,
  service: string,
): Promise<Uint8Array> {
  const kDate = await hmacSha256(new TextEncoder().encode('AWS4' + secret), dateStamp);
  const kRegion = await hmacSha256(kDate, region);
  const kService = await hmacSha256(kRegion, service);
  return hmacSha256(kService, 'aws4_request');
}

function regionFromEndpoint(endpoint: string): string {
  // e.g. https://s3.us-west-004.backblazeb2.com -> us-west-004
  const m = endpoint.match(/s3\.([a-z0-9-]+)\./);
  return m ? m[1] : 'us-west-004';
}

export async function presignUpload(ctx: any, args: { path: string; contentType?: string }): Promise<{ url: string; bucket: string; key: string }> {
  const endpoint = getEnv('B2_ENDPOINT') || 'https://s3.us-west-004.backblazeb2.com';
  const bucket = getEnv('B2_BUCKET') || 'wryxhub-clips';
  const accessKeyId = getEnv('B2_KEY');
  const secretAccessKey = getEnv('B2_SECRET_KEY') || getEnv('B2_SECRET');
  const region = regionFromEndpoint(endpoint);

  if (!accessKeyId || !secretAccessKey) {
    throw new Error('B2 credentials not configured');
  }

  const key = args.path || `clips/${Date.now()}.mp4`;
  const expires = 3600;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);

  const host = new URL(endpoint).host;
  const canonicalUri = `/${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;

  const credential = `${accessKeyId}/${dateStamp}/${region}/s3/aws4_request`;
  const canonicalQueryString = [
    `X-Amz-Algorithm=AWS4-HMAC-SHA256`,
    `X-Amz-Credential=${encodeURIComponent(credential)}`,
    `X-Amz-Date=${amzDate}`,
    `X-Amz-Expires=${expires}`,
    `X-Amz-SignedHeaders=host`,
  ].join('&');

  const canonicalHeaders = `host:${host}\n`;
  const signedHeaders = 'host';
  const payloadHash = 'UNSIGNED-PAYLOAD';

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    `${dateStamp}/${region}/s3/aws4_request`,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = await getSignatureKey(secretAccessKey, dateStamp, region, 's3');
  const signature = await hmacSha256(signingKey, stringToSign);
  const signatureHex = Array.from(signature).map((b) => b.toString(16).padStart(2, '0')).join('');

  const url = `${endpoint}/${bucket}/${key}?${canonicalQueryString}&X-Amz-Signature=${signatureHex}`;

  return { url, bucket, key };
}

export default { presignUpload };
export const handler = presignUpload;
