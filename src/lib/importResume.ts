// Reads a resume file in the browser and returns its text. The file never leaves the device.
// The PDF and Word readers are loaded only when someone uploads a file, to keep the page fast.

export async function readResumeFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  const data = await file.arrayBuffer();

  if (name.endsWith('.pdf') || file.type === 'application/pdf') return readPdf(data);
  if (name.endsWith('.docx')) return readDocx(data);
  if (name.endsWith('.txt') || file.type.startsWith('text/')) return new TextDecoder().decode(data);
  if (name.endsWith('.doc')) throw new Error('Old .doc files aren\'t supported. Save it as .docx or PDF and try again.');
  throw new Error('Upload a PDF, Word (.docx) or text file.');
}

async function readPdf(data: ArrayBuffer): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const doc = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
  const pages: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    let text = '';
    for (const item of content.items) {
      if (!('str' in item)) continue;
      text += item.str;
      text += item.hasEOL ? '\n' : item.str && !item.str.endsWith(' ') ? ' ' : '';
    }
    pages.push(text);
  }
  const text = tidy(pages.join('\n'));
  if (text.replace(/\s/g, '').length < 50) {
    throw new Error('This PDF has almost no text. It may be a scanned image. Try the Word version, or paste the text.');
  }
  return text;
}

async function readDocx(data: ArrayBuffer): Promise<string> {
  const mammoth = (await import('mammoth')).default;
  const { value } = await mammoth.extractRawText({ arrayBuffer: data });
  // Word puts a blank line after every paragraph; drop those so the text reads like the resume.
  return tidy(value.replace(/\n\n/g, '\n'));
}

function tidy(text: string): string {
  return text
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
