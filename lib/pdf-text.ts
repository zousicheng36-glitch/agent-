import { PDFParse } from "pdf-parse";
import { pathToFileURL } from "node:url";

function dataUrlToBuffer(dataUrl: string) {
  const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
  return Buffer.from(base64, "base64");
}

export async function extractPdfTextFromDataUrl(dataUrl: string) {
  PDFParse.setWorker(pathToFileURL(`${process.cwd()}/node_modules/pdf-parse/dist/pdf-parse/cjs/pdf.worker.mjs`).toString());

  const parser = new PDFParse({ data: dataUrlToBuffer(dataUrl) });

  try {
    const result = await parser.getText();
    return result.text.replace(/\s+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  } finally {
    await parser.destroy();
  }
}
