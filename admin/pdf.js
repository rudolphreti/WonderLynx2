// Parse uploaded bytes in an isolated worker. No URL or user data is sent to a service.
import { getDocument } from 'unpdf/pdfjs';

self.onmessage = async ({data}) => {
  try {
    const pdf = await getDocument({data, useWasm:false, isEvalSupported:false, verbosity:0}).promise;
    if (pdf.numPages > 150) throw Error('size');
    let text = '';
    for (let i=1; i<=pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map(t=>t.str).join(' ') + '\n';
      if (text.length > 4_000_000) throw Error('size');
      page.cleanup();
    }
    self.postMessage(text);
  } catch { self.postMessage(''); }
};
