const fs=require('fs'),crypto=require('crypto');
const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
function token(){const now=Math.floor(Date.now()/1000),head=enc({alg:'ES256',kid:process.env.APP_STORE_CONNECT_KEY_ID,typ:'JWT'}),body=enc({iss:process.env.APP_STORE_CONNECT_ISSUER_ID,iat:now,exp:now+600,aud:'appstoreconnect-v1'}),input=head+'.'+body;return input+'.'+crypto.sign('sha256',Buffer.from(input),{key:process.env.APP_STORE_CONNECT_PRIVATE_KEY,dsaEncoding:'ieee-p1363'}).toString('base64url');}
async function api(path,method='GET',data){const r=await fetch('https://api.appstoreconnect.apple.com/v1/'+path,{method,headers:{Authorization:'Bearer '+token(),'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});const j=await r.json();if(!r.ok)throw Error(JSON.stringify({status:r.status,errors:j.errors?.map(e=>({code:e.code,detail:e.detail}))}));return j;}
async function main(){
 const bundle='com.zenithfitness.app.widget';let id=(await api('bundleIds?filter[identifier]='+bundle)).data[0];
 if(!id)id=(await api('bundleIds','POST',{data:{type:'bundleIds',attributes:{identifier:bundle,name:'Zenith Fitness Widget',platform:'IOS'}}})).data;
 const certs=(await api('certificates?filter[certificateType]=DISTRIBUTION')).data;
 const certificate=certs.find(c=>c.id==='33MFFV9M8L');if(!certificate)throw Error('Matching distribution certificate not found');
 const profiles=(await api('profiles?filter[name]=Zenith%20Widget%20App%20Store')).data;
 let profile=profiles.find(p=>p.attributes.profileState==='ACTIVE');
 if(!profile)profile=(await api('profiles','POST',{data:{type:'profiles',attributes:{name:'Zenith Widget App Store',profileType:'IOS_APP_STORE'},relationships:{bundleId:{data:{type:'bundleIds',id:id.id}},certificates:{data:[{type:'certificates',id:certificate.id}]}}}})).data;
 fs.writeFileSync(process.env.SIGNING_DIR+'/widget.mobileprovision',Buffer.from(profile.attributes.profileContent,'base64'),{mode:0o600});
 console.log('Prepared Apple distribution profile for the Zenith widget extension.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
