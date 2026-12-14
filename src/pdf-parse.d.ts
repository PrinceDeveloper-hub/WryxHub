// `convex/studyExtract.ts` imports this library file directly, and the Convex
// tree is pulled into the app program through `convex/_generated/api`. The copy
// of this declaration next to the Convex file is outside the app `include`, so
// the type must be declared here as well.
declare module 'pdf-parse/lib/pdf-parse.js' {
  interface PdfParseOptions {
    pagerender?: (pageData: {
      getTextContent: (options: Record<string, unknown>) => Promise<{
        items: { str: string }[];
      }>;
    }) => Promise<string>;
  }

  function pdfParse(
    data: Buffer | Uint8Array,
    options?: PdfParseOptions
  ): Promise<{ text: string; numpages: number }>;

  export default pdfParse;
}
