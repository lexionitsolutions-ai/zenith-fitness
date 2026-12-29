import { parseMeasurements } from "./bmi-values";
import { createWorker, PSM } from "tesseract.js";

// SavvyProMax embeds one full-page JPEG. Decode only that image, never PDF scripts.
export async function readReport(file: File) {
  if (file.size > 8000000) throw Error();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = new TextDecoder("latin1").decode(bytes);
  const start = pdf.indexOf("stream", pdf.indexOf("/DCTDecode"));
  const end = pdf.indexOf("endstream", start);
  const jpeg = pdf.indexOf("\xff\xd8\xff",start);
  if (!pdf.startsWith("%PDF-") || pdf.split("/DCTDecode").length !== 2 ||
      start < 0 || jpeg < start || jpeg > start+16 || end < jpeg) throw Error();
  const img = new Image();
  img.src = URL.createObjectURL(file.slice(jpeg,end,"image/jpeg"));
  try { await img.decode(); } finally { URL.revokeObjectURL(img.src); }
  const scale = img.width/620;
  if (scale < 2 || scale > 4 || img.height/img.width < 1.64 || img.height/img.width > 1.76) throw Error();
  const path = location.origin+"/bmi-ocr";
  const worker = await createWorker("eng",1,{
    workerPath:path+"/worker.min.js",workerBlobURL:false,
    corePath:path+"/tesseract-core-lstm.wasm.js",langPath:path,
    cacheMethod:"none"
  });
  try {
    await worker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE});
    const line = async (x:number,y:number,w:number,h:number)=>{
      const canvas=document.createElement("canvas");
      canvas.width=w*5;canvas.height=h*5;
      const ctx=canvas.getContext("2d")!;
      ctx.drawImage(img,x*scale,y*scale,w*scale,h*scale,0,0,canvas.width,canvas.height);
      return (await worker.recognize(canvas)).data.text.trim();
    };
    return parseMeasurements([await line(490,76,119,17),await line(105,144,101,19),await line(105,165,101,18),await line(105,267,101,16),await line(240,165,54,18)]);
  } finally { await worker.terminate(); }
}

