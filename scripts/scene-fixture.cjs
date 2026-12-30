const js=require('esbuild').buildSync({stdin:{contents:`
import {createRoot} from "react-dom/client";
import {WidgetSync} from "./src/components/dashboard/widget-sync";
import {supportsMealRecording} from "./src/app/diet-logging/recording-support";
createRoot(document.getElementById("root")).render(<WidgetSync/>)
fetch("/platform/"+window.Capacitor?.getPlatform());
if(location.pathname==="/diet-logging" && location.hash==="#log-meal"){
  if(location.search==="?voice=1"){fetch("/pass/voice");fetch("/microphone-supported/"+supportsMealRecording())}
  if(location.search==="?voice=0")fetch("/pass/meal")
}
`,loader:"tsx",resolveDir:process.cwd()},tsconfig:"tsconfig.json",jsx:"automatic",bundle:true,write:false,define:{"process.env.NODE_ENV":'"production"'}}).outputFiles[0].text;
require('http').createServer((req,res)=>{
 console.log(req.url)
 if(req.url.startsWith('/pass/'))console.log("PASS "+req.url.slice(6))
 if(req.url==='/'){res.writeHead(302,{Location:'/membership'});return res.end()}
 if(req.url==='/js'){res.setHeader('Content-Type','text/javascript');return res.end(js)}
 if(req.url.startsWith('/api/')){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type','text/html')
 res.end('<div id="root"></div><script>window.onerror=m=>fetch("/js-error/"+encodeURIComponent(m));fetch("/seen/"+location.pathname)</script><script src="/js"></script>')
}).listen(8732,'127.0.0.1')
