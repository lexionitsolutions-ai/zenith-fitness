const fs=require("fs");
fs.mkdirSync("public/bmi-ocr",{recursive:true});
for(const name of ["tesseract.js/dist/worker.min.js","tesseract.js-core/tesseract-core-lstm.wasm.js","@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"]){
 fs.copyFileSync("node_modules/"+name,"public/bmi-ocr/"+name.split("/").pop());
}
