/** PDF only (14 December 2026): no Word file is built, returned or named. */
export type DocumentFormat = 'pdf';
export function documentFileName(name: string, _format: DocumentFormat = 'pdf'): string {
  return `${name.replace(/\.(?:pdf|docx?)$/i, '')}.pdf`;
}
export function documentEnvelope(pdf: string, name: string) {
  if (!pdf.startsWith('JVBER')) throw new Error('No valid PDF was generated.');
  return { pdf, fileName: documentFileName(name) };
}
