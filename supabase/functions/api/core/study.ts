import { query } from "../../_shared/stub.ts";
import { v } from "../../_shared/stub.ts";

/**
 * Study Zone backend.
 *
 * Only the file list is kept because `convex/http.ts` still reads it.
 * Upload, AI Tutor, quiz and planner functions were removed with the old UI.
 */

const ZONE_SLUG = "study";

export const listStudyFiles = query({
  args: { zoneSlug: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const zoneSlug = args.zoneSlug ?? ZONE_SLUG;
    const files = await ctx.db
      .query("studyFiles")
      .withIndex("by_zone_created", (q) => q.eq("zoneSlug", zoneSlug))
      .order("desc")
      .take(100);

    return await Promise.all(
      files.map(async (file) => ({
        ...file,
        url: await ctx.storage.getUrl(file.storageId),
      })),
    );
  },
});
