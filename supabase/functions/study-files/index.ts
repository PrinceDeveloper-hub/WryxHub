// Study Zone file list Edge Function.
// Public read of Study material metadata (matches GET /api/zones/study/files).
import { createDocumentCtx, createServiceClient, toDoc } from '../_shared/db.ts';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders },
  });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  try {
    const url = new URL(request.url);
    const zoneSlug = url.searchParams.get('zone') || 'study';
    const supabase = createServiceClient();
    const ctx = createDocumentCtx(supabase, null);
    const { data, error } = await supabase
      .from('study_files')
      .select('*')
      .eq('zone_slug', zoneSlug)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    const files = await Promise.all(
      (data ?? []).map(async (row) => {
        const doc = toDoc('studyFiles', row as Record<string, unknown>) as Record<string, unknown>;
        const storageId = typeof doc.storageId === 'string' ? doc.storageId : undefined;
        return { ...doc, url: storageId ? await ctx.storage.getUrl(storageId) : null };
      }),
    );
    return json({ files });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Request failed' }, 400);
  }
});
