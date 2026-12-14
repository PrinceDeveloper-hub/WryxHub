declare module "pdf-parse/lib/pdf-parse.js" {
  interface PdfParseOptions {
    pagerender?: (pageData: {
      getTextContent: (options: Record<string, unknown>) => Promise<{
        items: { str: string }[];
      }>;
    }) => Promise<string>;
  }

  function pdfParse(
    data: Buffer | Uint8Array,
    options?: PdfParseOptions,
  ): Promise<{ text: string; numpages: number }>;

  export default pdfParse;
}
