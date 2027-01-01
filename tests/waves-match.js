// GLSL wave == JS wave at every spot (transpiles the GLSL text; test only)
const P=require('../physics.js'),G=require('../mod/waveglsl.js');
const mod=(a,n)=>a-n*Math.floor(a/n),smoothstep=(a,b,v)=>{const k=Math.min(1,Math.max(0,(v-a)/(b-a)));return k*k*(3-2*k)},mix=(a,b,k)=>a+(b-a)*k,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),{exp,abs,max,min,cosh,sin,cos,sqrt,pow,floor}=Math,int=Math.trunc,vec4=(x,y,z,w)=>({x,y,z,w});
let bad=0;for(const sp of Object.keys(P.SPOTS)){P.setSpot(sp);let s=G.glsl;
 const names=/struct WaveP \{(.*?)\}/.exec(s)[1].split(';').map(x=>x.trim().split(' ')[1]).filter(Boolean);
 s=s.replace(/struct WaveP.*\n/,'').replace(/vec3 waveN[\s\S]*?\n}\n/,'').replace(/float fold(Back|Front).*\n/g,'').replace(/const \w+ (\w+)\[\d+\] = \w+\[\d+\]\((.*)\);/g,'const $1=[$2];').replace(/const float WK/,'const WK')
  .replace(/^(WaveP|float) (\w+)\((.*?)\) \{/gm,(m,t,n,a)=>'function '+n+'('+a.replace(/(vec2|float|WaveP) /g,'')+') {').replace(/\b(float|WaveP|vec4|int) (\w+) =/g,'let $2 =').replace(/return WaveP\((.*)\);/,(m,a)=>'return {'+a.split(',').map((v,i)=>names[i]+':'+v).join(',')+'};');
 const f=eval('(()=>{'+s+';return {waveH,waveFoam}})()');let e=0,ef=0;for(let i=0;i<20000;i++){const x=(Math.random()-.5)*900,z=(Math.random()-.5)*2400,t=Math.random()*G.period;e=Math.max(e,Math.abs(f.waveH({x,y:z},t)-P.height(x,z,t)));ef=Math.max(ef,Math.abs(f.waveFoam({x,y:z},t)-P.foam(x,z,t)))}
 console.log(sp,'max GLSL/JS difference height',e.toExponential(1),'foam',ef.toExponential(1));if(!(e<1e-3&&ef<1e-3))bad=1}
process.exit(bad);
