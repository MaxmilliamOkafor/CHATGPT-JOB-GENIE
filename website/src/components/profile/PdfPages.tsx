import { useEffect, useRef, useState } from 'react';

/**
 * Draws a PDF's pages on the page itself. Chrome refuses to run its own PDF
 * viewer inside a sandboxed frame, which is what Lovable's preview is: an
 * iframe there showed a grey box. pdf.js 4.10.38 is served from /public/pdfjs.
 */
export const PdfPages = ({ url }: { url: string }) => {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    let task: any = null;
    const holder = box.current;
    setFailed(false);
    (async () => {
      try {
        const lib = new URL('/pdfjs/pdf.min.mjs', window.location.origin).href;
        const pdfjs: any = await import(/* @vite-ignore */ lib);
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('/pdfjs/pdf.worker.min.mjs', window.location.origin).href;
        const data = await (await fetch(url)).arrayBuffer();
        if (!live) return;
        task = pdfjs.getDocument({ data });
        const doc = await task.promise;
        const pages: HTMLCanvasElement[] = [];
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          const viewport = page.getViewport({ scale: 2 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          canvas.className = 'mx-auto mb-3 block w-full max-w-[800px] bg-white shadow';
          canvas.setAttribute('role', 'img');
          canvas.setAttribute('aria-label', `CV page ${n} of ${doc.numPages}`);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          if (!live) return;
          pages.push(canvas);
        }
        holder?.replaceChildren(...pages);
      } catch (e) {
        console.error('CV preview could not be drawn:', e);
        if (live) setFailed(true);
      }
    })();
    return () => {
      live = false;
      holder?.replaceChildren();
      task?.destroy?.();
    };
  }, [url]);

  return (
    <div className="h-full overflow-y-auto p-3">
      {failed && (
        <p className="p-8 text-center text-sm text-muted-foreground">
          The CV is ready but could not be shown here. Press Download PDF to open it.
        </p>
      )}
      <div ref={box} />
    </div>
  );
};
