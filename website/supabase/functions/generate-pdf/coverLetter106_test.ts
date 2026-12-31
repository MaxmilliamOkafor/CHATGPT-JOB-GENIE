import { assert, assertEquals, assertRejects } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { PDFDocument, StandardFonts } from "https://esm.sh/pdf-lib@1.17.1";
import { renderAtsCoverLetter, letterContactLine } from './coverLetterPdfTemplate.ts';
Deno.test('106: only non-empty location, phone, email and LinkedIn on one contact line', () => {
  assertEquals(letterContactLine({ location: 'Dublin', phone: '', email: 'sam@example.com', linkedin: 'linkedin.com/in/sam' }), 'Dublin · sam@example.com · linkedin.com/in/sam');
});
Deno.test('106: letter stays one page with real text, saved sign-off, normal typed name and no invented signature', async () => {
  const pdf = await PDFDocument.create();
  const fonts = { regular: await pdf.embedFont(StandardFonts.TimesRoman), bold: await pdf.embedFont(StandardFonts.TimesRomanBold), italic: await pdf.embedFont(StandardFonts.TimesRomanItalic) };
  const trace: Array<{ text: string; options: any }> = [];
  const addPage = pdf.addPage.bind(pdf);
  pdf.addPage = (...args: Parameters<typeof pdf.addPage>) => {
    const page = addPage(...args);
    const draw = page.drawText.bind(page);
    page.drawText = (text, options) => { trace.push({ text, options }); return draw(text, options); };
    return page;
  };
  const pages = await renderAtsCoverLetter(pdf, fonts, { personalInfo: { name: 'Sam', contact: { location: 'Dublin', email: 'sam@example.com' } }, paragraphs: ['Dear Acme team,', 'I built useful services for clients.', 'My notice period is one month. I am available for a call whenever suits you.', 'Kind regards,', 'Sam'] });
  assertEquals(pages.length, 1);
  assertEquals(pdf.getPageCount(), 1);
  assertEquals(trace.slice(0, 2).map((t) => [t.text, t.options.size]), [['S', 22], ['AM', 17.6]]);
  assertEquals(trace[2].text, 'Dublin · sam@example.com');
  assertEquals(trace[2].options.size, 9.5);
  assertEquals(trace.at(-2)?.text, 'Kind regards,');
  assertEquals(trace.at(-1)?.options.font, fonts.regular);
  assertEquals(trace.filter(({ text }) => text.includes('I would welcome a conversation about how I can help.')).length, 1);
  assert(trace.every(({ text }) => !text.includes('available for a call') && !/^[PE]:/.test(text)));
  assert((await pdf.save()).length > 1000);
});
Deno.test('106: overflow is rejected rather than clipped or sent on two pages', async () => {
  const pdf = await PDFDocument.create();
  const fonts = { regular: await pdf.embedFont(StandardFonts.TimesRoman), bold: await pdf.embedFont(StandardFonts.TimesRomanBold), italic: await pdf.embedFont(StandardFonts.TimesRomanItalic) };
  await assertRejects(() => renderAtsCoverLetter(pdf, fonts, { personalInfo: { name: 'Sam', contact: {} }, paragraphs: ['A long saved sentence. '.repeat(1000)] }), Error, 'too long for one page');
});
