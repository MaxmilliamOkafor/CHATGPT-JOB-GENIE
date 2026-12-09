import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { PDFDocument } from "https://esm.sh/pdf-lib@1.17.1";
// @ts-expect-error esm.sh supplies the CommonJS default at runtime.
import fontkit from "https://esm.sh/@pdf-lib/fontkit@1.1.1?target=denonext";
import { REGULAR_TTF, BOLD_TTF, ITALIC_TTF, decodeFont } from "./fonts/fontBytes.ts";

Deno.test("bundled Tinos fonts decode and embed as subset PDF fonts", async () => {
  const regular = decodeFont(REGULAR_TTF);
  const bold = decodeFont(BOLD_TTF);
  const italic = decodeFont(ITALIC_TTF);
  for (const bytes of [regular, bold, italic]) {
    assert(bytes.length > 500_000);
    assertEquals([...bytes.slice(0, 4)], [0, 1, 0, 0]);
  }
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(regular, { subset: true });
  const page = pdf.addPage([595, 842]);
  page.drawText("Embedded font check", { x: 40, y: 780, size: 11, font });
  const bytes = await pdf.save();
  assert(bytes.length > 1000);
  assertEquals(new TextDecoder().decode(bytes.slice(0, 4)), "%PDF");
});
