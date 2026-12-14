"use node";

import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import JSZip from "jszip";
import mammoth from "mammoth";
// Import the library file directly: the package index runs a demo PDF read
// when `module.parent` is missing, which breaks the Convex bundle.
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { chunkPages } from "./study";

/**
 * Extracts plain text from an uploaded Study document and stores it in
 * page-aware chunks. Runs after the upload is saved, never on the client, so
 * the AI Tutor can cite the document without trusting browser text.
 */
export const extractFileText = internalAction({
  args: { fileId: v.id("studyFiles") },
  handler: async (ctx, args) => {
    const file = await ctx.runQuery(internal.study.getFileForExtract, {
      fileId: args.fileId,
    });
    if (!file) return;

    const name = file.fileName.toLowerCase();
    if (/\.(png|jpe?g)$/.test(name) || file.contentType.startsWith("image/")) {
      await ctx.runMutation(internal.study.replaceFileChunks, {
        fileId: args.fileId,
        status: "unsupported",
        chunks: [],
      });
      return;
    }

    try {
      const blob = await ctx.storage.get(file.storageId);
      if (!blob) throw new Error("File bytes are missing");
      const buffer = Buffer.from(await blob.arrayBuffer());

      let pages: { text: string; page?: number }[] = [];

      if (name.endsWith(".pdf") || file.contentType === "application/pdf") {
        const pageTexts: string[] = [];
        await pdfParse(buffer, {
          // Collect each page separately so answers can cite a page number.
          pagerender: (pageData: {
            getTextContent: (options: Record<string, unknown>) => Promise<{
              items: { str: string }[];
            }>;
          }) =>
            pageData
              .getTextContent({
                normalizeWhitespace: true,
                disableCombineTextItems: false,
              })
              .then((content) => {
                const text = content.items.map((item) => item.str).join(" ");
                pageTexts.push(text);
                return text;
              }),
        } as never);
        pages = pageTexts.map((text, index) => ({ text, page: index + 1 }));
      } else if (name.endsWith(".docx")) {
        const result = await mammoth.extractRawText({ buffer });
        pages = [{ text: result.value }];
      } else if (name.endsWith(".pptx")) {
        const zip = await JSZip.loadAsync(buffer);
        const slides: { index: number; text: string }[] = [];
        for (const [path, entry] of Object.entries(zip.files)) {
          const match = /^ppt\/slides\/slide(\d+)\.xml$/.exec(path);
          if (!match) continue;
          const xml = await entry.async("string");
          const pieces = [...xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map(
            (part) =>
              part[1]
                .replace(/&amp;/g, "&")
                .replace(/&lt;/g, "<")
                .replace(/&gt;/g, ">")
                .replace(/&quot;/g, '"')
                .replace(/&apos;/g, "'"),
          );
          slides.push({ index: Number(match[1]), text: pieces.join("\n") });
        }
        slides.sort((a, b) => a.index - b.index);
        pages = slides.map((slide) => ({
          text: slide.text,
          page: slide.index,
        }));
      } else {
        // TXT, and a best-effort read for legacy .doc/.ppt files. Those two
        // binary formats are offered for download but their text is not
        // reliable enough to quote.
        if (name.endsWith(".doc") || name.endsWith(".ppt")) {
          await ctx.runMutation(internal.study.replaceFileChunks, {
            fileId: args.fileId,
            status: "unsupported",
            chunks: [],
          });
          return;
        }
        pages = [{ text: buffer.toString("utf8") }];
      }

      const chunks = chunkPages(pages);
      await ctx.runMutation(internal.study.replaceFileChunks, {
        fileId: args.fileId,
        status: chunks.length > 0 ? "ready" : "failed",
        chunks,
      });
    } catch (error) {
      console.error("Study text extraction failed", args.fileId, error);
      await ctx.runMutation(internal.study.replaceFileChunks, {
        fileId: args.fileId,
        status: "failed",
        chunks: [],
      });
    }
  },
});
