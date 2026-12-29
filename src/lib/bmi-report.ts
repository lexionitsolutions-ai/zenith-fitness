import { parseMeasurements } from "./bmi-values";
import { createWorker, PSM } from "tesseract.js";

// Use the first turquoise table heading as a ruler for photos with margins or tilt.
function alignPhoto(img: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  const ratio = Math.min(1, 1500 / img.width);
  canvas.width = Math.round(img.width * ratio);
  canvas.height = Math.round(Math.min(img.height * ratio, canvas.width * 1.1));
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, canvas.width, img.height * ratio);
  const {width, height} = canvas;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const points: [number, number][] = [];
  for (let x = 0; x < width; x++) {
    let run = 0;
    for (let y = 0; y < height; y++) {
      const i = 4 * (y * width + x);
      const r = pixels[i], g = pixels[i+1], b = pixels[i+2];
      if (g > r + 32 && b > r + 32 && Math.abs(g-b) < 36) run++;
      else {
        if (run > width * .012 && run < width * .05) {
          points.push([x, y - run / 2]);
          break;
        }
        run = 0;
      }
    }
  }
  if (points.length < width * .32) throw Error();
  const median = (values: number[]) => values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
  const mid = median(points.map(p=>p[1]));
  const band = points.filter(p=>Math.abs(p[1]-mid) < width*.07);
  const left = band.slice(0, 60), right = band.slice(-60);
  const center = (part: typeof points, axis: number) => median(part.map(p=>p[axis]));
  const slope = (center(right,1)-center(left,1))/(center(right,0)-center(left,0));
  const intercept = median(band.map(([x,y])=>y-slope*x));
  const bar = band.filter(([x,y])=>Math.abs(y-slope*x-intercept)<width*.005);
  if (bar.length < width*.32 || Math.abs(slope) > .16) throw Error();
  const start = bar[0][0], end = bar[bar.length-1][0]+1;
  const scale = (end-start) / 377 / ratio;
  if (scale < 1.35) throw Error();
  return {scale, slope, x: start/ratio, y:(intercept+slope*start)/ratio};
}

export async function readReport(file: File) {
  if (file.size > 16000000) throw Error();
  const isPhoto = file.type.startsWith("image/");
  let source: Blob = file;
  if (!isPhoto) {
    // SavvyProMax embeds one full-page JPEG. Never execute PDF scripts.
    const pdf = new TextDecoder("latin1").decode(await file.arrayBuffer());
    const start = pdf.indexOf("stream", pdf.indexOf("/DCTDecode"));
    const end = pdf.indexOf("endstream", start);
    const jpeg = pdf.indexOf("\xff\xd8\xff",start);
    if (!pdf.startsWith("%PDF-") || pdf.split("/DCTDecode").length !== 2 ||
        start < 0 || jpeg < start || jpeg > start+16 || end < jpeg) throw Error();
    source = file.slice(jpeg,end,"image/jpeg");
  }
  const img = new Image();
  img.src = URL.createObjectURL(source);
  try { await img.decode(); } finally { URL.revokeObjectURL(img.src); }
  if (img.width * img.height > 50000000) throw Error();
  const fullPage = img.height/img.width >= 1.64 && img.height/img.width <= 1.76;
  const anchor = isPhoto && !(img.width === 1580 && fullPage) ? alignPhoto(img) : null;
  const scale = anchor?.scale ?? img.width/620;
  if (scale < 1.35 || (!isPhoto && !fullPage)) throw Error();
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
      if (anchor) {
        const k = 5 / (scale * (1 + anchor.slope ** 2));
        ctx.translate((12-x)*5, (134-y)*5);
        ctx.transform(k,-anchor.slope*k,anchor.slope*k,k,0,0);
        ctx.drawImage(img,-anchor.x,-anchor.y);
      } else ctx.drawImage(img,x*scale,y*scale,w*scale,h*scale,0,0,canvas.width,canvas.height);
      return (await worker.recognize(canvas)).data.text.trim();
    };
    return parseMeasurements([await line(490,76,119,17),await line(105,144,101,19),await line(105,165,101,18),await line(105,267,101,16),await line(240,165,54,18)]);
  } finally { await worker.terminate(); }
}

