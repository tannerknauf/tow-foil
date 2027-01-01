// Small WebGL2 renderer: sky, meshes, people, see-through ocean, wakes, spray, with sun shadows, reflections, glow and colour grading.
(function (root) {
  const F = root.Foil = root.Foil || {};
  const SHN = 1536;                                                  // shadow map size
  const R = 900;                                                     // half-size of the ocean sheet, metres
  const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\n';

  F.engine = { create };
  function create(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This browser has 3D graphics (WebGL2) turned off.');
    const sl = Math.hypot(0.45, 0.55, 0.70), sun = [0.45 / sl, 0.55 / sl, 0.70 / sl];

    function prog(vs, fs, name) {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, HEAD + vs], [gl.FRAGMENT_SHADER, HEAD + fs]]) {
        const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
        if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(h));
        gl.attachShader(p, h);
      }
      gl.linkProgram(p); made.push(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[a] = gl.getUniformLocation(p, a); }
      return { p, u };
    }
    // Every shader that knows the wave or the sky is built for one surf spot, and built again when the spot changes.
    let sky, pano, mesh, limb, skin, skinS, land, shore, meshS, limbS, sea, fold, wake, dots, puffs, made = [];
    function build() {
    const old = made; made = [];
    const WAVE = F.waveglsl.glsl, SKY = F.sky.glsl, OCEAN = F.ocean.glsl, k = root.Phys.W.k, LK = F.spots.now, V3 = F.spots.vec;
    const SHADOW = `
      uniform highp sampler2DShadow uSh; uniform mat4 uLP; uniform float uShOn;
      float sunlit(vec3 P){                                          // 1 in the sun, 0 in the shade; softened over a few texels
        if(uShOn < 0.5) return 1.0;
        vec3 q = (uLP*vec4(P,1.0)).xyz*0.5+0.5; vec2 e = abs(q.xy-0.5); float edge = max(e.x,e.y);
        if(edge > 0.5 || q.z > 1.0) return 1.0;
        const float t = 1.0/${SHN}.0; float s = 0.0, a = fract(52.98*fract(dot(gl_FragCoord.xy,vec2(0.0671,0.00584))))*6.283; mat2 R = mat2(cos(a),sin(a),-sin(a),cos(a));
        s += texture(uSh, vec3(q.xy+R*vec2(-0.35,-0.20)*t*1.4,q.z)); s += texture(uSh, vec3(q.xy+R*vec2(0.9,-0.5)*t*1.4,q.z)); s += texture(uSh, vec3(q.xy+R*vec2(-0.6,1.0)*t*1.4,q.z));
        s += texture(uSh, vec3(q.xy+R*vec2(0.3,1.3)*t*1.4,q.z)); s += texture(uSh, vec3(q.xy+R*vec2(-1.4,-0.3)*t*1.4,q.z)); s += texture(uSh, vec3(q.xy+R*vec2(1.3,0.8)*t*1.4,q.z));
        return mix(s/6.0, 1.0, smoothstep(0.42,0.5,edge));
      }`;
    // What stands on or over the water, as a few egg shapes: uOc takes a point to the inside of each one (1 = its skin), uOcN = how many, people first, then how many people. uOcC: a circle round the lot, so the rest of the sea skips this
    const NEAR = `uniform mat4 uOc[6]; uniform ivec2 uOcN; uniform vec3 uOcC;
      float closed(vec3 q){ float r=length(q); return smoothstep(2.1,0.85,r); }`;
    // Solid things. c: linear colour, m = (roughness, metal, clear coat)
    const LIGHT = SHADOW + `
      uniform vec3 uCam, uSun, uSunC; uniform float uT;
      float ggx(float nh, float a){ float a2=a*a, d=nh*nh*(a2-1.0)+1.0; return a2/(3.14159*d*d); }
      vec3 lit(vec3 c, vec3 n, vec3 P, vec3 m, float occ){
        vec3 v = normalize(uCam - P); float nv = dot(n,v); if(nv < 0.0){ n = normalize(n - v*nv*1.02); nv = 0.01; }
        float nl = dot(n,uSun), sh = nl > -0.05 ? sunlit(P + n*0.03) : 0.0, rough = clamp(m.x,0.045,1.0), a = rough*rough; vec3 h = normalize(uSun+v); float nh = max(dot(n,h),0.0), vh = max(dot(v,h),0.0);
        vec3 f0 = mix(vec3(0.04), c, m.y), F = f0 + (1.0-f0)*pow(1.0-vh,5.0), Fe = f0 + (max(vec3(1.0-rough),f0)-f0)*pow(1.0-nv,5.0);
        // light that is not straight from the sun: the bit of sky it faces (bright towards the sun, blue away from it), and from below the sea, which gives back a little sky and a little of its own color
        vec3 up = skyAmb(1.0), side = textureLod(uEnv, vec2(envUV(n).x, 0.46), 8.0).rgb, sea = up*0.16 + (${V3(LK.deep)}*1.6 + ${V3(LK.turq)}*0.16 + 0.012)*uSunC*0.30, amb = mix(sea, mix(side, up, max(n.y,0.0)*0.8), smoothstep(-0.85,0.55,n.y))*occ;
        float vis = 0.25/max(mix(max(nl,0.0)*nv*2.0, max(nl,0.0)+nv, a)*0.5, 0.02)*0.5, L = max(nl,0.0)*sh;
        vec3 o = c*(1.0-m.y)*(amb*0.82 + uSunC*0.47*L);
        o += uSunC*min(ggx(nh,a)*vis,60.0)*F*L*0.9;
        float hz = 0.9*max(rough-0.3,0.0);                             // the rougher it is, the softer the horizon in it
        vec3 rf = reflect(-v,n), env = rf.y > 0.0 ? skyLook(rf, rough*7.0) : vec3(0.0), wet0 = ${V3(LK.deep)}*uSunC*0.55 + skyLook(vec3(rf.x,abs(rf.y)*0.6+0.05,rf.z), 5.0)*0.16; env = mix(wet0, rf.y > 0.0 ? env : skyFog(rf), smoothstep(-0.10-hz,0.06+hz,rf.y));
        o += env*Fe*occ*(1.0-0.35*rough);
        if(m.z > 0.0){ float Fc = 0.04+0.96*pow(1.0-nv,5.0); o = o*(1.0-Fc*m.z) + m.z*(skyLook(vec3(rf.x,max(rf.y,0.02),rf.z),1.2)*Fc*smoothstep(-0.12,0.08,rf.y)*occ + uSunC*min(ggx(nh,0.012),90.0)*0.25*(0.04+0.96*pow(1.0-vh,5.0))*L); }
        float D = length(uCam-P); return D < 60.0 ? o : mix(skyFog(P-uCam), o, exp(-D/${(LK.air).toFixed(1)}));
      }
      uniform float uGhost;                                            // 1: second pass, only the parts under water, seen through it
      vec4 wet(vec3 c, vec3 P){
        if(uGhost < 0.5) return vec4(c,1.0);
        float d = waveH(P.xz,uT)-P.y;
        if(d < 0.0 || d > 1.8) discard;
        return vec4(mix(c*0.8, (${V3(LK.deep)}*1.4+${V3(LK.turq)}*0.22)*uSunC, clamp(0.25+d*0.50,0.0,0.92)), 0.62*(1.0-smoothstep(0.5,1.8,d)));
      }`;
    const FULL = `out vec2 q; void main(){ q=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2))*2.0-1.0; gl_Position=vec4(q,1.0,1.0);} `;
    sky = prog(FULL, `${SKY}${F.sky.scene}`, 'sky');
    pano = prog(`out vec2 q; void main(){ q=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); gl_Position=vec4(q*2.0-1.0,0.0,1.0);} `, F.sky.pano, 'sky picture');

    mesh = prog(`layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec3 aM;
      uniform mat4 uM, uVP; out vec3 P,N,M,Q; out vec4 C; void main(){ vec4 w=uM*vec4(aP,1.0); P=w.xyz; Q=aP; N=mat3(uM)*aN; C=aC; M=aM; gl_Position=uVP*w; }`,
      `${WAVE}${SKY}${LIGHT}${F.look.mesh} in vec3 P,N,M,Q; in vec4 C; out vec4 o; ${NEAR} void main(){ vec3 c=C.rgb*C.rgb, m=M, n=normalize(N); float occ=C.a; detail(Q,n,c,m,occ);
        for(int i=0;i<uOcN.y;i++) occ*=1.0-0.62*closed((uOc[i]*vec4(P,1.0)).xyz)*smoothstep(0.3,0.9,n.y);                                                  // darker round the feet that stand on it
        o=wet(lit(c,n,P,m,occ),P); }`, 'mesh');

    limb = prog(`layout(location=0) in vec4 aS; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; layout(location=3) in vec3 iC;
      uniform mat4 uVP; out vec3 P,N,C; void main(){
        vec3 ax=iB.xyz-iA.xyz; float l=length(ax); vec3 y=l>1e-5?ax/l:vec3(0,1,0);
        vec3 x=normalize(cross(y,abs(y.y)<0.9?vec3(0,1,0):vec3(1,0,0))), z=cross(x,y);
        N=x*aS.x+y*aS.y+z*aS.z; P=mix(iA.xyz,iB.xyz,aS.w)+N*mix(iA.w,iB.w,aS.w)*(1.0+0.36*aS.w*(1.0-aS.w)*smoothstep(0.12,0.3,l)); C=iC; gl_Position=uVP*vec4(P,1.0); }`,
      `${WAVE}${SKY}${LIGHT} in vec3 P,N,C; out vec4 o; void main(){ o=wet(lit(C*C,normalize(N),P,vec3(0.62,0.0,0.0),1.0),P); }`, 'limb');

    // people: one smooth body moved by its bones
    const SKIN = `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aI; layout(location=3) in vec4 aW; layout(location=4) in vec4 aC; layout(location=5) in vec4 aK; layout(location=6) in vec2 aT; uniform mat4 uB[${F.people.BONES}];
      mat4 bone(){ return uB[int(aI.x)]*aW.x+uB[int(aI.y)]*aW.y+uB[int(aI.z)]*aW.z+uB[int(aI.w)]*aW.w; }`;
    skin = prog(`${SKIN} uniform mat4 uVP; out vec3 P,N,Q,vT; out vec4 vC,vK; void main(){ mat4 B=bone(); vec3 t=vec3(aT,1.0-abs(aT.x)-abs(aT.y)); if(t.z<0.0) t.xy=(1.0-abs(t.yx))*(step(0.0,t.xy)*2.0-1.0); vT=mat3(B)*t; Q=aP/16000.0; vec4 w=B*vec4(Q,1.0); P=w.xyz; vC=aC; vK=aK; N=mat3(B)*aN; gl_Position=uVP*w; }`,
      `${WAVE}${SKY}${LIGHT}${F.people.glsl} out vec4 o; void main(){ vec3 c,m,n=normalize(N),to=normalize(uCam-P),g=normalize(cross(dFdx(P),dFdy(P))+vec3(1e-9)); g*=dot(g,to)<0.0?-1.0:1.0; float occ; person(Q,n,c,m,occ); if(kind!=4){ n=normalize(mix(n,g,smoothstep(0.12,-0.25,dot(n,to)))); if(!gl_FrontFacing){ n=g; occ*=0.4; m.x=1.0; } } o=wet(glowing(lit(c,n,P,m,occ),c,n,P,occ),P); if(uGhost<0.5) o.a=cover; }`, 'person');
    skinS = prog(`${SKIN} uniform mat4 uLP; void main(){ gl_Position=uLP*(bone()*vec4(aP/16000.0,1.0)); }`, `void main(){}`, 'person shadow');

    meshS = prog(`layout(location=0) in vec3 aP; uniform mat4 uM, uLP; void main(){ gl_Position=uLP*uM*vec4(aP,1.0); }`, `void main(){}`, 'mesh shadow');
    limbS = prog(`layout(location=0) in vec4 aS; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; uniform mat4 uLP; void main(){
        vec3 ax=iB.xyz-iA.xyz; float l=length(ax); vec3 y=l>1e-5?ax/l:vec3(0,1,0); vec3 x=normalize(cross(y,abs(y.y)<0.9?vec3(0,1,0):vec3(1,0,0))), z=cross(x,y);
        gl_Position=uLP*vec4(mix(iA.xyz,iB.xyz,aS.w)+(x*aS.x+y*aS.y+z*aS.z)*mix(iA.w,iB.w,aS.w),1.0); }`, `void main(){}`, 'limb shadow');

    shore = prog(F.shore.vert, SKY + F.shore.frag(LK, V3), 'beach');
    // The hills, behind the beach.
    land = prog(`layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform mat4 uVP; uniform vec3 uAt; out vec3 P,Q,N; void main(){ Q=aP; N=aN; P=aP+uAt; gl_Position=uVP*vec4(P,1.0); }`,
      `${SKY} in vec3 P,Q,N; uniform vec3 uCam,uSun,uSunC; uniform vec4 uMap; uniform sampler2D uLand,uFoam; uniform float uT; out vec4 o;
      vec3 tri(vec3 p, vec3 n, float f){ vec3 w=pow(abs(n),vec3(4.0)); w/=w.x+w.y+w.z; return texture(uFoam,p.zy*f).rba*w.x+texture(uFoam,p.xz*f).rba*w.y+texture(uFoam,p.xy*f).rba*w.z; }
      const mat3 T1=mat3(0.36,0.48,-0.80,-0.80,0.60,0.0,0.48,0.64,0.60), T2=mat3(0.60,0.0,0.80,0.64,0.60,-0.48,-0.48,0.80,0.36);          // each size of detail is turned its own way, so no repeat lines up
      vec2 flute(vec3 q, float f){ return vec2(texture(uFoam,vec2(q.x+0.25*q.z,q.y*0.10)*f).b,texture(uFoam,vec2(q.z-0.25*q.x,q.y*0.10)*f+0.4).b); }
      void main(){ vec2 uv=vec2((Q.x+uMap.x*0.5)/uMap.x,(Q.z-uMap.z)/uMap.y), ed=min(uv,1.0-uv); float in1=smoothstep(0.0,0.06,min(ed.x,ed.y)); vec4 b=texture(uLand,uv);
        vec3 nm=vec3(b.x*2.0-1.0,0.0,b.y*2.0-1.0); nm.y=sqrt(max(0.02,1.0-dot(nm.xz,nm.xz))); vec3 geo=normalize(N), n=normalize(mix(geo,mix(nm,geo,0.70),in1));
        float D=length(P-uCam), fine=1.0-smoothstep(1500.0,6000.0,D), near=1.0-smoothstep(900.0,3800.0,D); vec3 d0=tri(Q,n,1.0/420.0), d1=tri(T1*Q+31.0,T1*n,1.0/110.0), d2=tri(T2*Q+77.0,T2*n,1.0/29.0);
        // rock: runs of flutes and gullies straight down the face
        float steep=smoothstep(0.84,0.52,n.y); vec2 wf=abs(n.zx)/(abs(n.x)+abs(n.z)+0.001); vec2 e=vec2(3.0,0.0); vec2 f0=flute(Q,1.0/330.0), f1=flute(Q+e.xyx,1.0/330.0), h0=flute(Q+90.0,1.0/120.0), h1=flute(Q+90.0+e.xyx,1.0/120.0);
        float fl=dot(0.6*f0+0.4*h0,wf); vec2 fs=((f1-f0)*1.3+(h1-h0)*0.5)*vec2(1.0,1.0)*wf; vec3 rn=normalize(n-vec3(fs.x,0.0,fs.y)*6.0*steep*(0.45+0.55*fine));
        n=normalize(rn+vec3(d1.y-0.5+0.7*(d2.y-0.5),0.25*(d0.z-0.5),d1.z-0.5+0.7*(d2.z-0.5))*(0.65+0.45*fine)*mix(0.35,1.0,steep));
        float slope=n.y, wander=(d0.y-0.5)*0.36+(d1.y-0.5)*0.26+(d2.y-0.5)*0.14+(0.5-fl)*0.55*steep, green=smoothstep(${LK.steep[0].toFixed(3)}-0.12,${LK.steep[1].toFixed(3)},mix(slope,geo.y,0.5)+wander), lay=0.5+0.5*sin(Q.y*0.16+5.0*d0.y+2.0*d1.y);
        vec3 rock=mix(${V3(LK.rock2)},${V3(LK.rock)},clamp(0.10+0.75*d1.y+0.75*(fl-0.35)+${(LK.strata * 0.45).toFixed(3)}*(lay-0.5)+0.4*(d2.x-0.5),0.0,1.0))*mix(1.0,0.55+0.85*smoothstep(0.25,0.65,fl),steep);
        // trees: round crowns with dark gaps between, big ones and small ones
        vec2 tp=Q.xz+vec2(0.0,0.8)*Q.y, te=vec2(1.6,0.0); float c0=1.0-texture(uFoam,tp/270.0).r, c1=1.0-texture(uFoam,(T1*vec3(tp,0.0)).xy/130.0).r, cx=1.0-texture(uFoam,(tp+te)/270.0).r, cz=1.0-texture(uFoam,(tp+te.yx)/270.0).r, crown=smoothstep(0.18,0.62,0.6*c0+0.4*c1);
        n=normalize(n-vec3(cx-c0,0.0,cz-c0)*3.2*green*near);
        vec3 veg=mix(${V3(LK.low)},${V3(LK.high)},clamp(1.4*(d0.y-0.2)+0.6*(d2.y-0.5)+0.35*(d1.x-0.5),0.0,1.0))*mix(0.60+0.75*d2.y,0.42+1.05*crown,0.45+0.55*near);
        vec3 c=mix(rock,veg,green); float shore=1.0-smoothstep(3.0+5.0*d1.y,10.0+9.0*d1.y,Q.y); c=mix(c,${V3(LK.sand)}*(0.75+0.4*d2.y),shore*smoothstep(0.55,0.9,nm.y)*in1); c*=mix(1.0,0.45,(1.0-smoothstep(0.5,4.0+3.0*d2.y,Q.y))*in1);       // wet at the foot
        float open=mix(0.9,b.w,in1), sun1=mix(1.0,b.z,in1)*max(dot(n,uSun),0.0), cloud=smoothstep(0.36,0.58,texture(uFoam,(Q.xz+vec2(1.0,0.4)*Q.y*1.3)/5200.0+uT*0.0006).b);
        vec3 l=c*(skyAmb(n.y)*open*open*1.05+uSunC*0.40*sun1*mix(0.30,1.0,cloud)+${V3(LK.sand)}*0.05*(1.0-abs(n.y)));
        float surfl=smoothstep(2.4,0.6,abs(Q.y-0.4-1.1*sin(uT*0.35+Q.x*0.011)))*step(0.30,d1.x)*in1; l=mix(l,uSunC*0.30+skyAmb(1.0)*0.5,0.75*surfl);          // shore break
        float f=exp(-pow(D/${(LK.landAir).toFixed(1)},1.15)*exp(-max(Q.y,0.0)/2600.0)); vec3 hz=skyFog(P-uCam); ${LK.blue ? `hz=mix(hz,vec3(0.12,0.33,0.74)*dot(hz,vec3(0.33))*1.08,${LK.blue.toFixed(2)}*exp(-D/16000.0));` : ''}
        o=vec4(mix(hz,l,f),1.0); }`, 'land');

    const SEAIN = `in vec3 P; in vec3 N; uniform vec3 uCam,uSun; uniform float uT,uNear,uFar; out vec4 o;`;
    sea = prog(`${WAVE} layout(location=0) in vec2 aG; layout(location=1) in float aS; uniform mat4 uVP; uniform vec2 uO; uniform float uT,uFar; out vec3 P; out vec3 N;
      void main(){ if(uFar>0.5){ P=vec3(uO.x+aG.x*${R}.0,-0.02,uO.y+aG.y*${R}.0); vec2 d=aG; float l=max(abs(d.x),abs(d.y)); P=vec3(uO.x+d.x/l*mix(${R}.0*0.985,42000.0,step(0.6,l)),-0.02,uO.y+d.y/l*mix(${R}.0*0.985,42000.0,step(0.6,l))); N=vec3(0,1,0); gl_Position=uVP*vec4(P,1.0); return; }
        vec2 xz=uO+aG*${R.toFixed(1)}; float far=1.0-smoothstep(560.0,870.0,length(aG)*${R.toFixed(1)});
        float gap=aS*${R.toFixed(1)}, cs; WaveP w=waveParts(xz,uT); cs=w.s; if(abs(cs)<0.5*gap){ cs*=smoothstep(1.0,2.5,gap); xz.y-=cs; w.s-=cs; }      // far out the mesh is coarse: a row of it slides onto the crest, so crests stay whole
        P=vec3(xz.x,(waveProf(w,w.s)+waveLull(xz,uT))*far,xz.y); N=normalize(mix(vec3(0,1,0),waveN(w,xz,uT),far)); gl_Position=uVP*vec4(P,1.0); }`,
      `${WAVE}${SKY}${SHADOW}${OCEAN} ${SEAIN} ${NEAR}
      void main(){ float far=length(P-uCam); WaveP wp=waveParts(P.xz,uT);
        if(uFar<0.5&&wp.zp>${(root.Phys.W.B0 - 42 * k).toFixed(2)}&&wp.zp<${(310 * k).toFixed(2)}&&wp.d<${(F.waveglsl.D1 * k - 2.2).toFixed(2)}&&wp.d>-${(F.waveglsl.D0 * k - 2.2).toFixed(2)}&&wp.s>1.6-foldBack(wp)&&wp.s<foldFront(wp)-1.6) discard;
        vec3 n=far<uNear?mix(waveN(wp,P.xz,uT),normalize(N),smoothstep(uNear*0.6,uNear,far)):normalize(N);   // shape worked out for every pixel close by, so the mesh never shows
        float keep=1.0-smoothstep(560.0,860.0,far); wp.grow*=keep; wp.e*=keep; vec3 Q=P; Q.y=mix(P.y,(waveProf(wp,wp.s)+waveLull(P.xz,uT))*keep,smoothstep(20.0,60.0,far)); float s=sunlit(Q+n*0.2);      // light and colour follow the true shape, not the coarse mesh
        float fm=waveFoamOf(wp,wp.s)*keep, dw=P.z>${(root.Phys.W.ZS - 60).toFixed(1)}||abs(P.x)>700.0?P.y-groundY(P.xz):9.0; if(dw<0.5) fm=max(fm,0.62*smoothstep(0.34,0.04,dw)*smoothstep(0.25,0.6,texture(uFoam,P.xz/31.0+vec2(0.0,uT*0.008)).b+0.18));      // lace left along the waterline
        o=vec4(shadeWater(Q,n,uCam,uT,uSun,wp,wp.s,P.xz,fm,vec3(0.0),s),1.0);
        if(uFar<0.5&&distance(P.xz,uOcC.xy)<uOcC.z) for(int i=0;i<uOcN.x;i++){ vec3 q=(uOc[i]*vec4(Q,1.0)).xyz; if(dot(q,q)>60.0) continue;                                           // the dark shape of the ski, the board and the rider mirrored in the ripples beside them
          vec4 rp=texture(uFoam,P.xz/1.9+uT*vec2(0.031,0.023)); vec3 w=reflect((Q-uCam)/far,normalize(n+vec3(rp.b-0.5,0.0,rp.g-0.5)*0.55)); w.y=abs(w.y); vec3 d=mat3(uOc[i])*w; float b=max(-dot(q,d)/dot(d,d),0.0), hit=smoothstep(1.35,0.60,length(q+d*b));
          o.rgb*=1.0-max(0.55*hit*(1.0-fm),0.42*closed(q)); } }`, 'sea');

    wake = prog(`${WAVE} layout(location=0) in vec4 aW; uniform mat4 uVP; uniform vec3 uCam; uniform float uT; out vec4 W; out float D;
      void main(){ W=aW; W.z*=1.0-smoothstep(0.05,0.4,waveFoam(aW.xy,uT)); vec3 P=vec3(aW.x,waveH(aW.xy,uT)+0.04,aW.y); vec3 v=uCam-P; D=length(v); gl_Position=uVP*vec4(P+v/D*0.12,1.0); }`,
      `in vec4 W; in float D; out vec4 o; float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*4373.5); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      uniform vec3 uFoamC; uniform sampler2D uFoam; void main(){ vec2 p=W.xy; vec4 L0=texture(uFoam,p/3.7), L1=texture(uFoam,p/1.27+0.3); float lace=0.55*L0.r+0.45*L1.r, boil=0.6*L0.b+0.4*L1.b, a=clamp(W.z*1.25,0.0,1.0)*(1.0-W.w*W.w);
        float th=0.98-1.08*a, web=smoothstep(th,th+0.34,lace), thick=smoothstep(0.55,0.95,a+0.5*(boil-0.5)); a=mix(web*0.80,0.95,thick)*smoothstep(0.02,0.16,a);
        o=vec4(uFoamC*(0.74+0.42*boil),a*(1.0-smoothstep(120.0,260.0,D))); }`, 'wake');

    dots = prog(`layout(location=0) in vec4 aD; layout(location=1) in float aA; layout(location=2) in vec3 aV; uniform mat4 uVP; uniform float uPx,uH; uniform vec3 uEyeV; out float A; out vec4 S; out vec3 K;
      void main(){ gl_Position=uVP*vec4(aD.xyz,1.0); float soft=smoothstep(0.10,0.2,aD.w), z=clamp(aD.w*uPx/max(gl_Position.w,0.1),1.2,mix(uPx*0.0029,220.0,soft)); A=aA*smoothstep(0.35,1.6,gl_Position.w)*(1.0-soft*smoothstep(0.045,0.13,aD.w/max(gl_Position.w,0.1))); vec4 p=gl_Position,g=uVP*vec4(aD.xyz+(aV-uEyeV)*0.009,1.0); vec2 k=vec2(0.0); if(soft<0.5&&min(p.w,g.w)>0.1) k=(g.xy/g.w-p.xy/p.w)*vec2(length(vec3(uVP[0][1],uVP[1][1],uVP[2][1]))/length(vec3(uVP[0][0],uVP[1][0],uVP[2][0])),1.0)*uH*0.5;      // drops smear along the way they fly
        float l=length(k), ex=min(l,z*4.0); A*=mix(clamp(aD.w*uPx/max(p.w,0.1)/1.2,0.3,1.0),1.0,soft)*mix(1.0,z/(z+ex),0.7); K=vec3(l>0.3?k/l:vec2(0.0,1.0),(z+ex)/z); gl_PointSize=z+ex; S=vec4(float(gl_VertexID%61)*3.7,float(gl_VertexID%47)*5.3,smoothstep(4.0,16.0,z)*soft,soft); }`,
      `uniform highp sampler2D uNoise; uniform vec3 uFoamC; in float A; in vec4 S; in vec3 K; out vec4 o; float n(vec2 p){ vec2 i=floor(p),f=p-i; vec4 h=texelFetch(uNoise,ivec2(i)&63,0); f=f*f*(3.0-2.0*f); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }
      void main(){ vec2 q=gl_PointCoord*2.0-1.0; float d=dot(q,q); if(K.z>1.02){ vec2 f=vec2(q.x,-q.y); float al=dot(f,K.xy), ac=dot(f,vec2(-K.y,K.x))*K.z/mix(1.0,1.0-0.75*al*al,min(K.z-1.0,1.0)); d=max(ac*ac,al*al); d=mix(d,ac*ac+al*al,0.6); } if(d>1.0) discard; float a=A*(1.0-d)*0.95, l=0.85+0.25*(-q.y);
        if(S.z>0.0){ vec2 u=gl_PointCoord*vec2(1.0,1.0); float k=0.5*n(u*2.4+S.xy)+0.3*n(u*5.7+S.yx)+0.2*n(u*13.0+S.xy*1.7), f=(1.0-d); f*=f; a=mix(a,A*f*smoothstep(0.40,0.80,k+0.22*f),S.z); l=mix(l,0.72+0.55*k-0.18*q.y,S.z); }        // mist: torn wisps, thin at the edges
        o=vec4(uFoamC*l,a*(1.0-0.55*S.w)); }`, 'spray');

    // The breaking part of each wave: a sheet folded over at the crest, drawn in place of the flat-mapped sea there.
    fold = prog(`uniform highp sampler2D uNoise; ${WAVE}${F.waveglsl.fold} layout(location=0) in vec2 aG; uniform mat4 uVP; uniform float uT; uniform vec4 uFo; out vec3 P, N; out vec4 M; out vec2 K;
      void main(){ float x=uFo.x+uFo.z*max(0.0,uFo.w+aG.x), v=aG.y; vec4 m,q; WaveP w=waveParts(vec2(x,uFo.y),uT); P=waveFold(w,x,v,uFo.y,uT,m); M=m; float fv=fract(v), ev=fv>0.5||(fv==0.0&&v>0.5&&v!=1.0&&v!=3.0)?-0.012:0.012, ex=0.10*sqrt(WK); if(v>3.985) ev=-0.012;
        vec3 a=waveFold(waveParts(vec2(x+ex,uFo.y),uT),x+ex,v,uFo.y,uT,q)-P, b=(waveFold(w,x,v+ev,uFo.y,uT,q)-P)*sign(ev); vec3 n=cross(b,a); float l=length(n); N=l>1e-7?n/l:vec3(0,1,0);
        K=vec2(v,uFo.y); gl_Position=uVP*vec4(P,1.0); }`,
      `${WAVE}uniform highp sampler2D uNoise;${SKY}${SHADOW}${OCEAN} in vec3 P, N; in vec4 M; in vec2 K; uniform vec3 uCam,uSun; uniform float uT; out vec4 o;
      void main(){ WaveP p=waveParts(vec2(P.x,K.y),uT); float live=1.0-p.c, open=smoothstep(0.02,0.4,p.q)*live; vec3 n=normalize(N); if(p.q<0.30&&p.d>-12.0) { WaveP w=p; w.s+=P.z-K.y; n=normalize(mix(waveN(w,P.xz,uT),n,smoothstep(0.0,0.30,p.q))); }      // ahead of the break it is still the plain wave
        if(K.x>1.0&&K.x<3.0&&live>0.5){ float g=(M.z/live-0.35)/0.65, z=1.0/sqrt(WK), a=M.w; vec2 r=vec2(P.x*1.5*z,a*1.7*z+uT*2.6); float tear=0.6*texture(uFoam,r*0.09).b+0.4*texture(uFoam,r*0.31+0.3).a; if(g>1.06-0.24*tear) discard; }   // a torn edge, not a cut one
        float roof=step(2.0,K.x)*step(K.x,3.0), in3=step(3.0,K.x)*(1.0-smoothstep(0.5,1.25,M.x/max(waveReach(p)*min(p.q,1.0),0.1)));
        float deep=clamp(p.q/p.q2,0.0,1.0), cave=open*max(roof*(1.0-0.55*M.z),in3)*mix(0.45,1.0,deep);
        o=vec4(shadeWater(P,n,uCam,uT,uSun,p,M.x,vec2(P.x,K.y-p.s+M.w),clamp(M.y,0.0,1.0),vec3(K.x>=1.0&&K.x<=3.0?M.z*smoothstep(0.05,0.4,p.q):0.0,cave,1.0),sunlit(P+n*0.2)),1.0); }`, 'breaking wave');

    // Puffs: hundreds of soft balls of foam that tumble down the front of the whitewater, blow off its top and burst up where the lip lands.
    // Nothing is stored: each one's place comes from the wave, the clock and its own number.
    puffs = prog(`uniform highp sampler2D uNoise; ${WAVE}${SKY} uniform mat4 uVP; uniform vec3 uCam,uX,uY; uniform float uT; uniform vec4 uPu; uniform int uSt; out vec2 Q; out vec4 S; out vec3 B; out vec3 Av; const int SL=20;
      float rnd(int c,int j){ return texelFetch(uNoise,ivec2(c&63,(j*5+(c>>6)*23)&63),0).x; }
      void main(){ int ci=int(uPu.x)+gl_InstanceID/SL*uSt, j=gl_InstanceID%SL; float r1=rnd(ci,j),r2=rnd(ci,j+16),r3=rnd(ci,j+32),r4=rnd(ci,j+48), dx=uPu.z, x=(float(ci)+1.6*r1-0.3)*dx, rk=1.0/sqrt(WK);
        gl_Position=vec4(2.0,2.0,2.0,1.0); Q=vec2(0.0); S=vec4(0.0); B=vec3(0.0); Av=vec3(0.0);
        WaveP p=waveParts(vec2(x,uPu.y),uT); float wob=p.s, H=p.H, F=1.25*H+0.5, L=waveReach(p), live=1.0-p.c, s, y, r, a, f, w, lit=1.0;
        if(j<8){ w=p.c*(1.0-0.45*p.old); f=fract(uT*(0.42+0.22*r3)*rk+r2); s=mix(-0.55*H-0.3,1.02*F,f)+0.5*(r4-0.5); r=(0.10+0.13*r3)*H+0.16; y=waveProf(p,s)+r*(0.15+0.50*r4); a=0.80*smoothstep(0.0,0.18,f)*(1.0-smoothstep(0.72,1.0,f)); r*=0.8+0.4*f; lit=mix(1.0,0.86,smoothstep(0.45,1.0,f)); }
        else if(j<10){ w=p.c*(1.0-0.75*p.old); f=fract(uT*(0.34+0.2*r3)*rk+r2); s=mix(0.1*H,-1.5*H,f); r=(0.10+0.10*r4+0.26*f)*H+0.18; y=waveProf(p,min(s,0.0))+H*(0.06+0.42*r4*r4)*f*(1.8-f); a=0.34*smoothstep(0.0,0.2,f)*(1.0-f); lit=2.0; }
        else if(j<16){ w=smoothstep(0.84,1.0,p.q)*(1.0-smoothstep(p.q2+0.5,p.q2+1.9,p.q)); f=fract(uT*(0.60+0.25*r3)*rk+r2); s=L+H*(0.55*(r4-0.35)+0.45*f); r=(0.05+0.06*r3+0.10*f)*H+0.11; y=max(waveProf(p,s),0.0)+H*(0.16+0.62*r1*r4+0.16*r3)*3.2*f*(1.0-f)+0.3*r; a=0.62*smoothstep(0.0,0.10,f)*(1.0-smoothstep(0.5,1.0,f)); }
        else if(j<19){ w=p.c*(1.0-0.55*p.old); f=fract(uT*(0.8+0.5*r3)*rk+r2); s=F*(0.86+0.10*r1)+(0.10+0.42*r4)*H*f; r=(0.045+0.06*r3+0.05*f)*H+0.11; y=max(waveProf(p,s),0.0)+0.35*r+H*(0.05+0.22*r4)*2.6*f*(1.0-f); a=0.80*smoothstep(0.0,0.12,f)*(1.0-smoothstep(0.45,1.0,f)); }      // spills ahead of the foot, so there is no hard line on the water
        else { float tau=min(p.q,1.0); w=live*smoothstep(0.12,0.4,p.q); f=fract(uT*(0.9+0.4*r3)*rk+r2); float u=tau*(1.0-0.10*f); s=L*u; y=H*(1.0-0.93*u*u)+H*0.10*f; r=(0.045+0.05*r4+0.05*f)*H+0.09; a=0.62*smoothstep(0.0,0.15,f)*(1.0-f); }
        vec3 C=vec3(x,y,uPu.y+s-wob); C.y+=waveLull(C.xz,uT); vec3 e=uCam-C; float D=length(e); e/=D; a*=w*smoothstep(0.9,3.6,D)*(1.0-smoothstep(0.62*uPu.w,0.96*uPu.w,D)); if(a<0.015) return;
        vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.0-1.0; Q=c; S=vec4(r2*7.0+r1,r4*5.0+r3,a,lit); B=e; Av=C;
        gl_Position=uVP*vec4(C+e*min(r*0.6,D*0.4)+(uX*c.x+uY*c.y)*r,1.0); }`,
      `${SKY} uniform sampler2D uFoam,uBub; uniform vec3 uCam,uX,uY,uSun,uSunC; in vec2 Q; in vec4 S; in vec3 B; in vec3 Av; out vec4 o;
      void main(){ float c1=cos(S.x*6.0),s1=sin(S.x*6.0), mist=step(1.5,S.w); vec2 qe=mat2(c1,s1,-s1,c1)*Q*vec2(1.0,1.18+0.42*fract(S.y*7.3)); float d=dot(qe,qe); if(d>1.0) discard;      // no two the same shape, none of them round
         float D=length(Av-uCam), z=mix(0.21,0.115,smoothstep(4.0,22.0,D)); vec2 u=mat2(c1,s1,-s1,c1)*Q*z+S.xy; vec4 t0=texture(uFoam,u), t1=texture(uFoam,u*2.9+0.4); float h=0.55*t0.g+0.45*t1.g, ragged=0.42*t0.b+0.30*t0.g+0.28*t1.b;
        float gone=0.72*(1.0-min(S.z*1.35,1.0)), a=min(S.z*1.5,0.84)*smoothstep(0.26+gone,0.86+gone,(1.0-d)*0.74+1.75*(ragged-0.45)+0.08)*smoothstep(0.0,0.42,1.0-d); a=mix(a,S.z*(1.0-d)*(1.0-d)*smoothstep(0.30,0.66,ragged),mist); if(a<0.004) discard;
        vec2 bump=vec2(texture(uFoam,u+vec2(0.012,0.0)).g-t0.g,texture(uFoam,u+vec2(0.0,0.012)).g-t0.g)*mat2(c1,s1,-s1,c1)*3.2;
        vec3 n=normalize(uX*(0.55*Q.x-bump.x)+uY*(0.55*Q.y-bump.y+0.18)+B*(0.75+0.5*sqrt(1.0-d))); float wrap=clamp((dot(n,uSun)+0.85)/1.85,0.0,1.0);
        vec3 c=vec3(0.72,0.755,0.775)*(skyAmb(max(n.y,0.35))*1.08+uSunC*0.375*max(wrap,0.30))*mix(0.60,1.0,smoothstep(0.22,0.72,h))*min(S.w,1.0)*mix(0.80,1.0,smoothstep(0.02,0.62,1.0-d+0.35*(ragged-0.45)))*(0.92+0.10*fract(S.x*5.7));        // dark where it tucks in behind the next one, so each heap reads as its own
        float nb=1.0-smoothstep(9.0,34.0,D); if(nb>0.01){ vec4 b=texture(uBub,u*2.6+S.yx); float f=0.50*b.a+0.50*b.r; c*=mix(1.0,0.74+0.40*f+0.16*b.g,nb); a*=mix(1.0,smoothstep(-0.10,0.40,f+a*0.9),0.8*nb); }
        o=vec4(mix(skyFog(-B),c,exp(-D/${LK.air.toFixed(1)})),a); }`, 'foam puffs');

    for (const p of old) if (!keep.has(p)) gl.deleteProgram(p);
    }
    const keep = new Set();
    /* ---- pictures that stay loaded ---- */
    const UNIT = { uDecal: 9, uNoise: 0, uSh: 1, uEnv: 4, uSea: 5, uFoam: 6, uLand: 7, uCloud: 8, uBub: 10 }, half = !!gl.getExtension('EXT_color_buffer_float') | !!gl.getExtension('EXT_color_buffer_half_float'), aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const par = (T, o) => { for (const k in o) gl.texParameteri(T, gl[k], o[k]); }, bind = (u, T, t) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(T, t || gl.createTexture()); };
    { const n = 64, r = F.tex.seeded(3), h = Float32Array.from({ length: n * n }, r), d = new Float32Array(n * n * 4);            // plain random corners, four to a texel
      for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++) { const x1 = (x + 1) % n, y1 = (y + 1) % n; d[k++] = h[y * n + x]; d[k++] = h[y * n + x1]; d[k++] = h[y1 * n + x]; d[k++] = h[y1 * n + x1]; }
      bind(0, gl.TEXTURE_2D); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, n, n, 0, gl.RGBA, gl.FLOAT, d); par(gl.TEXTURE_2D, { TEXTURE_MIN_FILTER: gl.NEAREST, TEXTURE_MAG_FILTER: gl.NEAREST }); }
    const mostA = aniso ? gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1, sharp = (T, n = 8) => { if (aniso) gl.texParameterf(T, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(n, mostA)); };
    { const q = F.tex.SEA, d = F.tex.sea().data; bind(5, gl.TEXTURE_2D_ARRAY); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, q.N, q.N, q.FR, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); par(gl.TEXTURE_2D_ARRAY, { TEXTURE_MIN_FILTER: gl.LINEAR_MIPMAP_LINEAR, TEXTURE_WRAP_S: gl.REPEAT, TEXTURE_WRAP_T: gl.REPEAT }); sharp(gl.TEXTURE_2D_ARRAY); }
    bind(6, gl.TEXTURE_2D); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, F.tex.foam(512)); gl.generateMipmap(gl.TEXTURE_2D); par(gl.TEXTURE_2D, { TEXTURE_MIN_FILTER: gl.LINEAR_MIPMAP_LINEAR }); sharp(gl.TEXTURE_2D);
    bind(10, gl.TEXTURE_2D); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, F.tex.bubbles(512)); gl.generateMipmap(gl.TEXTURE_2D); par(gl.TEXTURE_2D, { TEXTURE_MIN_FILTER: gl.LINEAR_MIPMAP_LINEAR }); sharp(gl.TEXTURE_2D);
    { const c = F.tex.cloud(); bind(8, gl.TEXTURE_3D); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, c.n, c.n, c.n, 0, gl.RG, gl.UNSIGNED_BYTE, c.data); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); par(gl.TEXTURE_3D, { TEXTURE_MIN_FILTER: gl.LINEAR, TEXTURE_MAG_FILTER: gl.LINEAR }); }
    function letters() { bind(9, gl.TEXTURE_2D, decalT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, F.look.decals()); gl.generateMipmap(gl.TEXTURE_2D); par(gl.TEXTURE_2D, { TEXTURE_MIN_FILTER: gl.LINEAR_MIPMAP_LINEAR }); sharp(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE0); }
    const decalT = gl.createTexture(); letters(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(letters).catch(() => {});
    const EW = 2048, EH = 512, env = gl.createTexture(), envF = gl.createFramebuffer(), landT = gl.createTexture(); let landG = null, beach = null, foamC = [0.8, 0.85, 0.86];
    bind(4, gl.TEXTURE_2D, env); gl.texStorage2D(gl.TEXTURE_2D, 11, half ? gl.RGBA16F : gl.RGBA8, EW, EH); par(gl.TEXTURE_2D, { TEXTURE_MIN_FILTER: gl.LINEAR_MIPMAP_LINEAR, TEXTURE_MAG_FILTER: gl.LINEAR, TEXTURE_WRAP_S: gl.REPEAT, TEXTURE_WRAP_T: gl.CLAMP_TO_EDGE });
    gl.activeTexture(gl.TEXTURE0);
    function scenery() {                                               // the sky picture and the hills for the spot in use
      const L = F.spots.now; bind(4, gl.TEXTURE_2D, env); gl.bindFramebuffer(gl.FRAMEBUFFER, envF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, env, 0);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(null); gl.useProgram(pano.p); gl.uniform3fv(pano.u.uSun, L.sun); gl.uniform1i(pano.u.uCloud, 8); gl.viewport(0, 0, EW, EH); gl.enable(gl.SCISSOR_TEST);
      bind(4, gl.TEXTURE_2D, null); for (let i = 0; i < 16; i++) { gl.scissor(i * EW / 16, 0, EW / 16, EH); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); } gl.disable(gl.SCISSOR_TEST);        // in strips, so a slow machine does not give up on it
      bind(4, gl.TEXTURE_2D, env); gl.generateMipmap(gl.TEXTURE_2D);
      const g = F.land.build(root.Phys.W.id, L.sun); if (landG) { gl.deleteVertexArray(landG.vao); gl.deleteBuffer(landG.b); gl.deleteBuffer(landG.e); }
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, g.pos.byteLength + g.nor.byteLength, gl.STATIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, g.pos); gl.bufferSubData(gl.ARRAY_BUFFER, g.pos.byteLength, g.nor); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 4, g.pos.byteLength);
      const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.idx, gl.STATIC_DRAW); gl.bindVertexArray(null); if (landG && landG.town) dropMesh(landG.town); landG = { vao, b, e, n: g.idx.length, g, town: root.Phys.W.id === 'nazare' ? makeMesh(F.town.build(g)) : null };
      { if (beach) { gl.deleteVertexArray(beach.vao); gl.deleteBuffer(beach.b); gl.deleteBuffer(beach.e); if (beach.palms) dropMesh(beach.palms); }
        const q = F.shore.build(root.Phys.W.id), vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = buf(q.v); attr(0, 3, 8, 0); attr(1, 3, 8, 3); attr(2, 2, 8, 6); const e = buf(q.idx, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); beach = { vao, b, e, n: q.idx.length, palms: q.palms ? makeMesh(q.palms) : null }; }
      bind(7, gl.TEXTURE_2D, landT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, g.nx, g.nz, 0, gl.RGBA, gl.UNSIGNED_BYTE, g.tex); gl.generateMipmap(gl.TEXTURE_2D); par(gl.TEXTURE_2D, { TEXTURE_MIN_FILTER: gl.LINEAR_MIPMAP_LINEAR, TEXTURE_WRAP_S: gl.CLAMP_TO_EDGE, TEXTURE_WRAP_T: gl.CLAMP_TO_EDGE }); sharp(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); foamC = L.sunC.map((v, i) => 0.34 * v + [0.16, 0.22, 0.28][i]);
    }
    const landAt = () => F.shore.at();                               // the hills stand still, like the beach in front of them
    build();

    const buf = (data, usage, target = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, usage || gl.STATIC_DRAW); return b; };
    const attr = (i, n, stride, off, div) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); if (div) gl.vertexAttribDivisor(i, div); };

    // Smooth shading that keeps real edges: corners share a normal only with neighbours within 40 degrees.
    // Curved surfaces for models built from flat pieces: every triangle becomes nine, bent to meet its smoothed corners. Real edges stay sharp.
    function rounded(d, n) {
      const S = 12, key = i => Math.round(d[i * S] * 2000) + ',' + Math.round(d[i * S + 1] * 2000) + ',' + Math.round(d[i * S + 2] * 2000), ks = Array.from({ length: n }, (_, i) => key(i)), edge = new Map(), nr = i => [d[i * S + 3], d[i * S + 4], d[i * S + 5]], ps = i => [d[i * S], d[i * S + 1], d[i * S + 2]];
      const nk = v => v.map(x => Math.round(x * 60)).join(); for (let t = 0; t < n; t += 3) for (let e = 0; e < 3; e++) { const a = t + e, b = t + (e + 1) % 3, f = ks[a] < ks[b], k = f ? ks[a] + '|' + ks[b] : ks[b] + '|' + ks[a], v = f ? nk(nr(a)) + '/' + nk(nr(b)) : nk(nr(b)) + '/' + nk(nr(a)); const o = edge.get(k); if (o === undefined) edge.set(k, v); else if (o !== v) edge.set(k, ''); }
      const out = new Float32Array(n * 9 * S), dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; let w = 0;
      for (let t = 0; t < n; t += 3) {
        const P = [ps(t), ps(t + 1), ps(t + 2)], N = [nr(t), nr(t + 1), nr(t + 2)], bend = [0, 1, 2].map(e => { const a = t + e, b = t + (e + 1) % 3, f = ks[a] < ks[b]; return !!edge.get(f ? ks[a] + '|' + ks[b] : ks[b] + '|' + ks[a]); });
        const third = (i, j, on) => { const q = [0, 1, 2].map(k => (2 * P[i][k] + P[j][k]) / 3); if (!on) return q; const h = dt([P[j][0] - P[i][0], P[j][1] - P[i][1], P[j][2] - P[i][2]], N[i]) / 3; return q.map((v, k) => v - h * N[i][k]); };
        const B = { 300: P[0], 30: P[1], 3: P[2], 210: third(0, 1, bend[0]), 120: third(1, 0, bend[0]), 21: third(1, 2, bend[1]), 12: third(2, 1, bend[1]), 102: third(2, 0, bend[2]), 201: third(0, 2, bend[2]) }, E = [210, 120, 21, 12, 102, 201].reduce((s, k) => s.map((v, i) => v + B[k][i] / 6), [0, 0, 0]), V = [0, 1, 2].map(k => (P[0][k] + P[1][k] + P[2][k]) / 3), M = E.map((v, k) => v + (v - V[k]) / 2);
        const put = (u, v) => { const q = 1 - u - v, o = w++ * S, f = [q * q * q, u * u * u, v * v * v, 3 * q * q * u, 3 * q * u * u, 3 * u * u * v, 3 * u * v * v, 3 * q * v * v, 3 * q * q * v, 6 * q * u * v], C = [P[0], P[1], P[2], B[210], B[120], B[21], B[12], B[102], B[201], M];
          for (let k = 0; k < 3; k++) { let x = 0; for (let i = 0; i < 10; i++) x += f[i] * C[i][k]; out[o + k] = x; } for (let k = 3; k < S; k++) out[o + k] = q * d[t * S + k] + u * d[(t + 1) * S + k] + v * d[(t + 2) * S + k]; };
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) { put(i / 3, j / 3); put((i + 1) / 3, j / 3); put(i / 3, (j + 1) / 3); if (j < 2 - i) { put((i + 1) / 3, j / 3); put((i + 1) / 3, (j + 1) / 3); put(i / 3, (j + 1) / 3); } }
      }
      return out;
    }
    // a model that comes with its own smooth shading and shared corners (the jet ski)
    function readyMesh(m) {
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = buf(m.v); attr(0, 3, 13, 0); attr(1, 3, 13, 3); attr(2, 4, 13, 6); attr(3, 3, 13, 10); const e = buf(m.i, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null);
      return { vao, n: m.i.length, b, e, kind: m.kind || 0, tint: m.tint };
    }
    const show = m => { gl.bindVertexArray(m.vao); if (m.e) gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); else gl.drawArrays(gl.TRIANGLES, 0, m.n); };
    function makeMesh(m) {
      if (m.ready) return readyMesh(m);
      const n = m.p.length / 3, d = new Float32Array(n * 12), a = m.p, mt = m.m, fn = new Float32Array(n), at = new Map(), soft = m.crease === undefined ? 0.766 : m.crease;
      for (let i = 0; i < n; i += 3) {
        const p = i * 3, ux = a[p + 3] - a[p], uy = a[p + 4] - a[p + 1], uz = a[p + 5] - a[p + 2], vx = a[p + 6] - a[p], vy = a[p + 7] - a[p + 1], vz = a[p + 8] - a[p + 2];
        fn[i] = uy * vz - uz * vy; fn[i + 1] = uz * vx - ux * vz; fn[i + 2] = ux * vy - uy * vx;
      }
      const key = i => Math.round(a[i * 3] * 2000) + ',' + Math.round(a[i * 3 + 1] * 2000) + ',' + Math.round(a[i * 3 + 2] * 2000);
      for (let i = 0; i < n; i++) { const k = key(i), l = at.get(k); if (l) l.push(i - i % 3); else at.set(k, [i - i % 3]); }
      for (let i = 0; i < n; i++) {
        const f = i - i % 3, L = Math.hypot(fn[f], fn[f + 1], fn[f + 2]) || 1; let x = 0, y = 0, z = 0;
        for (const q of at.get(key(i))) { const l = Math.hypot(fn[q], fn[q + 1], fn[q + 2]); if (l > 0 && (fn[f] * fn[q] + fn[f + 1] * fn[q + 1] + fn[f + 2] * fn[q + 2]) / (l * L) >= soft) { x += fn[q]; y += fn[q + 1]; z += fn[q + 2]; } }
        const l = Math.hypot(x, y, z) || 1, o = i * 12; for (let k = 0; k < 3; k++) { d[o + 9 + k] = mt ? mt[i * 3 + k] : [0.42, 0, 0][k]; d[o + k] = a[i * 3 + k]; d[o + 6 + k] = m.c[i * 3 + k]; }
        d[o + 3] = x / l; d[o + 4] = y / l; d[o + 5] = z / l;
      }
      const D = m.round ? rounded(d, n) : d; const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = buf(D); attr(0, 3, 12, 0); attr(1, 3, 12, 3); attr(2, 3, 12, 6); attr(3, 3, 12, 9); gl.bindVertexArray(null);
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < D.length; i += 12) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], D[i + k]); hi[k] = Math.max(hi[k], D[i + k]); }
      return { vao, n: D.length / 12, b, kind: m.kind || 0, tint: m.tint, lo, hi };
    }

    // one unit sphere split at the waist and pulled apart makes every limb
    const S = [], seg = 12, ring = 4, rows = []; for (let j = 0; j <= ring; j++) rows.push([j / ring - 1, 0]); for (const w of [0.25, 0.5, 0.75]) rows.push([0, w]); for (let j = 0; j <= ring; j++) rows.push([j / ring, 1]);
    const sph = (i, q) => { const a = i / seg * 6.28318, b = q[0] * 1.570796; S.push(Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a), q[1]); };
    for (let i = 0; i < seg; i++) for (let j = 0; j + 1 < rows.length; j++) { const a = rows[j], b = rows[j + 1]; sph(i, a); sph(i, b); sph(i + 1, b); sph(i, a); sph(i + 1, b); sph(i + 1, a); }
    const MAXL = 300, inst = new Float32Array(MAXL * 11); let nl = 0;
    const lvao = gl.createVertexArray(); gl.bindVertexArray(lvao); buf(new Float32Array(S)); attr(0, 4, 4, 0);
    const lbuf = buf(inst, gl.DYNAMIC_DRAW); attr(1, 4, 11, 0, 1); attr(2, 4, 11, 4, 1); attr(3, 3, 11, 8, 1); gl.bindVertexArray(null);

    const rimVao = gl.createVertexArray(); { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]], v = []; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], h = p => [p[0] * 0.5, p[1] * 0.5]; v.push(...h(a), ...a, ...b, ...h(a), ...b, ...h(b)); } gl.bindVertexArray(rimVao); buf(new Float32Array(v)); attr(0, 2, 2, 0); gl.bindVertexArray(null); }
    const seaVao = gl.createVertexArray(); let blocks = [], order = [], seaBufs = [];
    function setGrid(n) {
      const g = F.quality.makeGrid(n); seaBufs.forEach(b => gl.deleteBuffer(b));
      gl.bindVertexArray(seaVao); const a = buf(g.xy); attr(0, 2, 2, 0); const m = g.n + 1, gap = new Float32Array(m * m); for (let j = 0; j < m; j++) { const u = g.xy[Math.min(m - 1, j + 1) * m * 2 + 1], d = g.xy[Math.max(0, j - 1) * m * 2 + 1]; gap.fill((u - d) / 2, j * m, j * m + m); }
      const a2 = buf(gap); attr(1, 1, 1, 0); seaBufs = [a, a2, buf(g.index, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER)]; blocks = g.blocks; for (const b of blocks) b.d = 0; gl.bindVertexArray(null);
    }
    let TOP = 8;
    // Draw the blocks of the sheet that are in view, nearest first, so hidden water costs little.
    function seaDraw(ox, oz) {
      let n = 0;
      for (const b of blocks) {
        const x0 = ox + b.x0 * R, x1 = ox + b.x1 * R, z0 = oz + b.z0 * R, z1 = oz + b.z1 * R; let l = 0, r = 0, d = 0, u = 0, k = 0;
        for (let i = 0; i < 8; i++) {                                  // corners of its box; waves stay below TOP
          const x = i & 1 ? x1 : x0, y = i & 2 ? TOP : -1.8, z = i & 4 ? z1 : z0;
          const cx = VP[0] * x + VP[4] * y + VP[8] * z + VP[12], cy = VP[1] * x + VP[5] * y + VP[9] * z + VP[13], w = VP[3] * x + VP[7] * y + VP[11] * z + VP[15];
          if (cx < -w) l++; if (cx > w) r++; if (cy < -w) d++; if (cy > w) u++; if (w < 0) k++;
        }
        if (l === 8 || r === 8 || d === 8 || u === 8 || k === 8) continue;
        const dx = Math.max(x0 - cam[0], cam[0] - x1, 0), dz = Math.max(z0 - cam[2], cam[2] - z1, 0); b.d = dx * dx + dz * dz;
        let i = n++; while (i > 0 && order[i - 1].d > b.d) { order[i] = order[i - 1]; i--; } order[i] = b;
      }
      for (let i = 0; i < n;) {                                        // neighbours in the list go out in one call
        const first = order[i].first; let count = order[i].count; i++;
        while (i < n && order[i].first === first + count) count += order[i++].count;
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, first * 4);
      }
    }
    // Two grids for the breaking part, fine and coarse. Columns sit closest together where the lip is in the air.
    const D0 = F.waveglsl.D0, D1 = F.waveglsl.D1;
    function foldGrid(nx, nb, nl, nf) {
      const v = [], ix = [], xs = [], W = root.Phys.W, dens = d => 0.55 + 1.6 * Math.exp(-(((d + 9) / 15) ** 2)); let tot = 0; const cum = [0], M = 400;
      for (let i = 0; i < M; i++) { tot += dens(-D0 + (D0 + D1) * (i + 0.5) / M); cum.push(tot); }
      for (let i = 0, j = 0; i <= nx; i++) { const u = tot * i / nx; while (j < M - 1 && cum[j + 1] < u) j++; xs.push((-D0 + (D0 + D1) * (j + (u - cum[j]) / (cum[j + 1] - cum[j])) / M) * W.k); }
      const rows = []; for (let i = 0; i < nb; i++) rows.push(i / nb); for (let i = 0; i < nl; i++) rows.push(1 + i / nl); for (let i = 0; i < nl; i++) rows.push(2 + i / nl); for (let i = 0; i <= nf; i++) rows.push(3 + i / nf);
      const n = rows.length; for (const x of xs) for (const r of rows) v.push(x, r);
      for (let i = 0; i < nx; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j; ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = buf(new Float32Array(v)); attr(0, 2, 2, 0); const e = buf(new Uint32Array(ix), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null);
      return { vao, n: ix.length, b, e };
    }
    let grids = null, foldFine = true;
    function setSpot() {                                              // after Phys.setSpot
      build(); scenery(); for (const g of grids || []) { gl.deleteVertexArray(g.vao); gl.deleteBuffer(g.b); gl.deleteBuffer(g.e); }
      grids = [foldGrid(230, 14, 14, 30), foldGrid(84, 6, 6, 12)];
      const P = root.Phys, W = P.W; TOP = 1.15 * (1 + W.lump) * Math.max(...P.SIZE) * (W.H0 + W.H1) + 1;
    }
    function foldDraw() {
      const P = root.Phys, W = P.W, k = W.k; gl.useProgram(fold.p); common(fold.u);
      const id0 = Math.floor((cam[2] - W.C * T + W.L / 2) / W.L), mod = (a, n) => a - n * Math.floor(a / n);
      for (let i = -9; i <= 9; i++) {
        const cz = (id0 + i) * W.L + W.C * T, zp = cz; if (zp <= W.B0 - 42 * k || zp >= 310 * k) continue;
        const id = mod(id0 + i, P.NW), run = Math.min(Math.max(zp - W.B0, 0), 445 * k) / W.C, xc = P.OFF[id];
        for (const sd of [-1, 1]) {
          const V = (W.both || sd < 0 ? W.PEEL : W.PEEL2) * P.FAST[id], edge = run * V, a = Math.max(0, edge - D0 * k), b = Math.max(0, edge + D1 * k), H = P.SIZE[id] * (W.H0 + W.H1) * 1.2;
          const x0 = sd > 0 ? xc + a : xc - b, x1 = sd > 0 ? xc + b : xc - a, z0 = cz - 6 * k - 1.3 * H, z1 = cz + 7 * k + 2.8 * H; let l = 0, r = 0, w0 = 0, u = 0;
          for (let j = 0; j < 8; j++) { const x = j & 1 ? x1 : x0, y = j & 2 ? H * 1.3 : -1.5, z = j & 4 ? z1 : z0, cx = VP[0] * x + VP[4] * y + VP[8] * z + VP[12], cy = VP[1] * x + VP[5] * y + VP[9] * z + VP[13], w = VP[3] * x + VP[7] * y + VP[11] * z + VP[15]; if (cx < -w) l++; if (cx > w) r++; if (cy > w) u++; if (w < 0) w0++; }
          if (l === 8 || r === 8 || u === 8 || w0 === 8) continue;
          const dx = Math.max(x0 - cam[0], cam[0] - x1, 0), dz = Math.max(z0 - cam[2], cam[2] - z1, 0), g = grids[foldFine && Math.hypot(dx, dz) < 75 * k ? 0 : 1];
          gl.uniform4f(fold.u.uFo, xc, cz, sd, edge); gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
        }
      }
    }
    const bare = gl.createVertexArray();
    function puffDraw() {                                            // only where there is foam, only what is in view, and half as many far away or on a slow machine
      const P = root.Phys, W = P.W, k = W.k, far = 190 * Math.sqrt(k), dx = 1.02 * Math.sqrt(k), unit = v => { const l = Math.hypot(...v); return v.map(q => q / l); }, mod = (a, n) => a - n * Math.floor(a / n);
      gl.useProgram(puffs.p); common(puffs.u); gl.uniform3fv(puffs.u.uX, unit(basis.X)); gl.uniform3fv(puffs.u.uY, unit(basis.Y)); gl.bindVertexArray(bare);
      const id0 = Math.floor((cam[2] - W.C * T + W.L / 2) / W.L), L = [], front = (x, z) => VP[3] * x + VP[11] * z + VP[15] + Math.abs(VP[7]) * 20;
      for (let i = -3; i <= 3; i++) {
        const cz = (id0 + i) * W.L + W.C * T, zp = cz, d = Math.abs(cz - cam[2]); if (zp <= W.B0 - 5 * k || zp >= 306 * k || d >= far) continue;
        const id = mod(id0 + i, P.NW), run = Math.max(zp - W.B0, 0) / W.C * P.FAST[id], xc = P.OFF[id], reach = Math.sqrt(far * far - d * d);
        const x0 = Math.max(xc - run * W.PEEL - 2, cam[0] - reach), x1 = Math.min(xc + run * W.PEEL2 + 2, cam[0] + reach); if (x1 <= x0 || Math.max(front(x0, cz - 20), front(x1, cz - 20), front(x0, cz + 20), front(x1, cz + 20)) < 0) continue;
        L.push([d, cz, x0, x1]);
      }
      L.sort((a, b) => b[0] - a[0]);                                  // far waves first
      for (const [d, cz, x0, x1] of L) { const st = (low ? 2 : 1) * (d > 60 * Math.sqrt(k) ? 2 : 1), c0 = Math.floor(x0 / dx / st) * st; gl.uniform4f(puffs.u.uPu, c0, cz, dx, far); gl.uniform1i(puffs.u.uSt, st); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.ceil((x1 - x0) / dx / st + 1) * 20); }
    }
    const dyn = (floats, set) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); const b = buf(new Float32Array(floats), gl.DYNAMIC_DRAW); set(); gl.bindVertexArray(null); return { v, b }; };
    const wk = dyn(4 * 9000, () => attr(0, 4, 4, 0)), pt = dyn(8 * 4000, () => { attr(0, 4, 8, 0); attr(1, 1, 8, 4); attr(2, 3, 8, 5); }), eyeWas = { p: null, t: 0, v: [0, 0, 0] };

    /* ---- per frame ---- */
    const VP = new Float32Array(16), LP = new Float32Array(16); const under = [], list = []; let rawT = 0, rush = 0; let cam, light = sun, T, W = 1, H = 1, basis;
    function begin(c, t, w, h) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      if (w !== W || h !== H || !scene) targets(w, h);
      W = w; H = h; cam = c.pos; light = F.spots.now.sun; T = t; rawT = c.clock === undefined ? t : c.clock; rush = c.rush || 0; nl = 0; list.length = under.length = crowd.length = 0;
      let f = [c.target[0] - cam[0], c.target[1] - cam[1], c.target[2] - cam[2]]; const fl = Math.hypot(...f) || 1; f = f.map(v => v / fl);
      const U = c.up || [0, 1, 0]; let x = [f[1] * U[2] - f[2] * U[1], f[2] * U[0] - f[0] * U[2], f[0] * U[1] - f[1] * U[0]]; const xl = Math.hypot(...x) || 1; x = x.map(v => v / xl);          // screen right
      let y = [x[1] * f[2] - x[2] * f[1], x[2] * f[0] - x[0] * f[2], x[0] * f[1] - x[1] * f[0]];
      const cr = Math.cos(c.roll || 0), sr = Math.sin(c.roll || 0);
      const X = x.map((v, i) => v * cr - y[i] * sr), Y = y.map((v, i) => v * cr + x[i] * sr);      // + leans to the right
      const e = Math.tan(c.fov / 2), a = w / h, n = 0.14, fr = 45000, A = (fr + n) / (n - fr), B = 2 * fr * n / (n - fr);
      const dt = (u) => -(u[0] * cam[0] + u[1] * cam[1] + u[2] * cam[2]);
      const px = 1 / (e * a), py = 1 / e, D = dt(f);
      for (let i = 0; i < 3; i++) { VP[i * 4] = X[i] * px; VP[i * 4 + 1] = Y[i] * py; VP[i * 4 + 2] = -A * f[i]; VP[i * 4 + 3] = f[i]; }
      VP[12] = dt(X) * px; VP[13] = dt(Y) * py; VP[14] = -A * D + B; VP[15] = D;
      basis = { f, X: X.map(v => v * e * a), Y: Y.map(v => v * e), py };
    }
    function common(u) { if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, VP); if (u.uCam) gl.uniform3fv(u.uCam, cam); if (u.uSun) gl.uniform3fv(u.uSun, light); if (u.uSunC) gl.uniform3fv(u.uSunC, F.spots.now.sunC); if (u.uFoamC) gl.uniform3fv(u.uFoamC, foamC); if (u.uT) gl.uniform1f(u.uT, T); if (u.uLow) gl.uniform1f(u.uLow, low); if (u.uLP) gl.uniformMatrix4fv(u.uLP, false, LP); if (u.uShOn) gl.uniform1f(u.uShOn, shOn ? 1 : 0); if (u.uOcN) gl.uniform2i(u.uOcN, ocN, ocP); if (u.uOcC) gl.uniform3fv(u.uOcC, ocC); if (u.uOc) gl.uniformMatrix4fv(u.uOc, false, oc); for (const k in UNIT) if (u[k]) gl.uniform1i(u[k], UNIT[k]); }

    // same axes as the physics: local +z forward, +y up, +x left
    function matrix(o, x, y, z, psi, th, ph, s = 1) {
      const sp = Math.sin(psi), cp = Math.cos(psi), st = Math.sin(th), ct = Math.cos(th), sf = Math.sin(ph), cf = Math.cos(ph);
      const nx = -st * sp, ny = ct, nz = -st * cp;
      o[0] = (cf * cp + sf * nx) * s; o[1] = sf * ny * s; o[2] = (-cf * sp + sf * nz) * s; o[3] = 0;
      o[4] = (cf * nx - sf * cp) * s; o[5] = cf * ny * s; o[6] = (cf * nz + sf * sp) * s; o[7] = 0;
      o[8] = ct * sp * s; o[9] = st * s; o[10] = ct * cp * s; o[11] = 0; o[12] = x; o[13] = y; o[14] = z; o[15] = 1; return o;
    }
    const at = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
    const inv = (m, p) => { const a = p[0] - m[12], b = p[1] - m[13], c = p[2] - m[14]; return [m[0] * a + m[1] * b + m[2] * c, m[4] * a + m[5] * b + m[6] * c, m[8] * a + m[9] * b + m[10] * c]; };
    function draw(m, mat, sub) { const q = Float32Array.from(mat); list.push(m, q); if (sub) under.push(m, q); }
    function put(a, b, r0, r1, c) { if (nl >= MAXL) return; const o = nl++ * 11; inst[o] = a[0]; inst[o + 1] = a[1]; inst[o + 2] = a[2]; inst[o + 3] = r0; inst[o + 4] = b[0]; inst[o + 5] = b[1]; inst[o + 6] = b[2]; inst[o + 7] = r1; inst[o + 8] = c[0]; inst[o + 9] = c[1]; inst[o + 10] = c[2]; }
    // a person: b.j is the skeleton, posed in b's own frame; o.id says who it is (mod/people.js)
    const crowd = [], bodies = {};
    function meet(id) {
      const g = F.people.get(id).take(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); buf(g.v); [[3, gl.SHORT, false, 0], [3, gl.BYTE, true, 8], [4, gl.UNSIGNED_BYTE, false, 12], [4, gl.UNSIGNED_BYTE, true, 16], [4, gl.UNSIGNED_BYTE, true, 20], [4, gl.UNSIGNED_BYTE, true, 24], [2, gl.BYTE, true, 6]].forEach(([n, t, norm, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, 28, at); });
      buf(g.i, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return bodies[id] = { vao, fits: {}, rest: F.people.get(id).rest };
    }
    const lids = id => { const t = (T + id.length * 1.7) % 4.3, k = t < 0.16 ? Math.sin(t / 0.16 * Math.PI) : t > 2.9 && t < 3.05 && id.length % 2 ? Math.sin((t - 2.9) / 0.15 * Math.PI) : 0; return k; };      // everyone blinks now and then
    const wear = (G, id, fit) => G.fits[fit] || (G.fits[fit] = F.people.wears(id, fit)), parts = c => { for (const [a, n] of c.fit) gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, a * 4); };
    function person(b, mat, o) { const G = bodies[o.id] || meet(o.id); crowd.push({ G, fit: wear(G, o.id, o.fit || 'classic'), B: F.people.bones(o.id, b.j, mat, { grip: b.grip, hair: b.hair, blink: lids(o.id) }), wet: o.wet || 0, suit: o.suit || [1, 0.35, 0.24], hide: !!o.hide, sub: !!o.sub }); }
    function body(b, mat, nohead) {
      for (const l of b.limbs) if (!(nohead && l.head)) put(mat ? at(mat, l.a) : l.a, mat ? at(mat, l.b) : l.b, l.r0, l.r1, l.c);
      for (const s of b.balls) { if (nohead && s.head) continue; const p = mat ? at(mat, s.p) : s.p; put(p, p, s.r, s.r, s.c); }
    }
    /* ---- off-screen targets: the scene in high range with smoothed edges, the shadow map, and small copies for the glow ---- */
    const wide = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'), FMT = wide ? gl.RGBA16F : gl.RGBA8, TYPE = wide ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    // detail follows the quality tier: smoother edges and per-pixel water shape further out on faster machines
    const MAXS = gl.getParameter(gl.MAX_SAMPLES) || 0; let SAMPLES = Math.min(4, MAXS), near = 420, low = 0;
    function setDetail(tier) { low = tier === 0 ? 1 : 0; for (const [u, t, n] of [[5, gl.TEXTURE_2D_ARRAY, [1, 2, 4, 8]], [6, gl.TEXTURE_2D, [1, 2, 4, 4]], [10, gl.TEXTURE_2D, [1, 1, 2, 2]]]) { gl.activeTexture(gl.TEXTURE0 + u); sharp(t, n[tier]); } gl.activeTexture(gl.TEXTURE0); const s = Math.min([0, 2, 2, 4][tier], MAXS); near = [200, 300, 420, 420][tier]; foldFine = tier > 0; if (s !== SAMPLES) { SAMPLES = s; W = 0; } }
    let scene = null, glow = [], shOn = false;
    const tex = (w, h) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, FMT, w, h, 0, gl.RGBA, TYPE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
    function targets(w, h) {
      if (scene) { gl.deleteFramebuffer(scene.f); gl.deleteRenderbuffer(scene.c); gl.deleteRenderbuffer(scene.d); for (const g of [scene.out, ...glow]) { gl.deleteTexture(g.t); gl.deleteFramebuffer(g.f); } }
      const f = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, SAMPLES, FMT, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
      gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, SAMPLES, gl.DEPTH24_STENCIL8, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, d);
      scene = { f, c, d, out: tex(w, h) }; glow = []; let a = w, b = h; for (let i = 0; i < 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); glow.push(tex(a, b)); }
      gl.activeTexture(gl.TEXTURE0);
    }
    const shTex = gl.createTexture(), shF = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHN, SHN);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.activeTexture(gl.TEXTURE0);

    const TRI = `out vec2 q; void main(){ q=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); gl_Position=vec4(q*2.0-1.0,0.0,1.0); }`;
    const down = prog(TRI, `in vec2 q; uniform sampler2D uA; uniform vec2 uPx; uniform float uCut; out vec4 o; void main(){
      vec3 c=(texture(uA,q+uPx*vec2(-1,-1)).rgb+texture(uA,q+uPx*vec2(1,-1)).rgb+texture(uA,q+uPx*vec2(-1,1)).rgb+texture(uA,q+uPx*vec2(1,1)).rgb)*0.25;
      c=min(c,vec3(24.0)); o=vec4(c,1.0); }`, 'glow');
    const upp = prog(TRI, `in vec2 q; uniform sampler2D uA; uniform vec2 uPx; out vec4 o; void main(){
      vec3 c=texture(uA,q).rgb*4.0; c+=2.0*(texture(uA,q+uPx*vec2(1,0)).rgb+texture(uA,q-uPx*vec2(1,0)).rgb+texture(uA,q+uPx*vec2(0,1)).rgb+texture(uA,q-uPx*vec2(0,1)).rgb);
      c+=texture(uA,q+uPx).rgb+texture(uA,q-uPx).rgb+texture(uA,q+uPx*vec2(1,-1)).rgb+texture(uA,q+uPx*vec2(-1,1)).rgb; o=vec4(c/16.0,1.0); }`, 'glow up');
    const post = prog(TRI, `in vec2 q; uniform sampler2D uA,uG; uniform float uRush,uT; uniform vec2 uAs,uPx; uniform vec4 uTone; out vec4 o;
      // The film: dark tones fall away gently, the middle stays straight, bright light rolls off to clean white. Half of the roll-off keeps the hue, so a low sun goes gold and not yellow-green
      vec3 curve(vec3 x){ vec3 k=smoothstep(0.0,0.22,x); return mix(mix(0.22*pow(x/0.22,vec3(1.30)),x,k),1.0-0.468*exp(-2.137*(x-0.532)),step(0.532,x)); }
      vec3 film(vec3 x){ x=max(mix(vec3(dot(x,vec3(0.2126,0.7152,0.0722))),x*mat3(0.970,0.020,0.010, 0.020,0.940,0.040, 0.005,0.030,0.965),uTone.w)*uTone.rgb,0.0)+1e-5; float m=max(x.r,max(x.g,x.b)); return mix(curve(x),x/m*curve(vec3(m)),0.35); }
      void main(){
      vec2 m=q-0.5; float r=length(m*uAs); vec3 c=texture(uA,q).rgb;
      { vec3 b=(texture(uA,q+vec2(uPx.x,0)).rgb+texture(uA,q-vec2(uPx.x,0)).rgb+texture(uA,q+vec2(0,uPx.y)).rgb+texture(uA,q-vec2(0,uPx.y)).rgb)*0.25; vec3 e=c-b; c+=clamp(e*0.22,-0.12*c,0.07*c+0.01); }                     // a little crispness back
      if(uRush>0.01){ float k=uRush*smoothstep(0.50,1.05,r)*0.020; if(k>0.0004){ float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5; for(int i=1;i<9;i++) c+=texture(uA,q-m*k*(float(i)+j)/8.0).rgb; c/=9.0; } }       // speed smears the edges of the picture
      { vec3 g=texture(uG,q).rgb; c=mix(c,g,0.030)+max(g-2.2,0.0)*0.045; }                                 // the lens: a trace everywhere, a little more right round the sun
      c=pow(film(c),vec3(0.4545));
      float l=dot(c,vec3(0.3,0.59,0.11)); c+=vec3(-0.004,0.0,0.007)*(1.0-smoothstep(0.0,0.45,l));
      c*=1.0-0.10*smoothstep(0.45,1.10,r);
      c+=(fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.0,vec2(12.9898,78.233)))*43758.5453)-0.5)/170.0; o=vec4(c,1.0); }`, 'post');
    for (const q of [down, upp, post]) keep.add(q.p);
    const quad3 = (p, src, dst, set) => { gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : W, dst ? dst.h : H); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(p.u.uA, 2); if (p.u.uPx) gl.uniform2f(p.u.uPx, 1 / src.w, 1 / src.h); if (set) set(p.u); gl.drawArrays(gl.TRIANGLES, 0, 3); };

    // The egg shapes for `near` things: every person from ankle to neck, then the boards, skis, sleds and the boat, nearest first
    const oc = new Float32Array(96); const ocC = [0, 0, 0], at0 = []; let ocN = 0, ocP = 0;
    function egg(c, ax, h) { if (ocN > 5) return; at0.push([c[0], c[2], 7 + 1.5 * Math.max(...h)]); const o = ocN++ * 16; for (let r = 0; r < 3; r++) { for (let k = 0; k < 3; k++) oc[o + k * 4 + r] = ax[r][k] / h[r]; oc[o + 12 + r] = -(ax[r][0] * c[0] + ax[r][1] * c[1] + ax[r][2] * c[2]) / h[r]; oc[o + r * 4 + 3] = 0; } oc[o + 15] = 1; }
    function eggs() {
      ocN = at0.length = 0; const far = q => Math.hypot(q[12] - cam[0], q[14] - cam[2]);
      for (const c of crowd) { if (ocN > 2) break; const M = i => c.B.subarray(i * 16, i * 16 + 16), r = c.G.rest, a = at(M(3), r.nk), l = at(M(12), r.an || [r.kn[0], 0.09, 0]), rr = at(M(15), r.an ? [-r.an[0], r.an[1], r.an[2]] : [-r.kn[0], 0.09, 0]), b = l.map((v, i) => (v + rr[i]) / 2), d = a.map((v, i) => v - b[i]), L = Math.hypot(...d) || 1, y = d.map(v => v / L);
        let x = [y[1], -y[0], 0]; if (Math.hypot(...x) < 0.01) x = [1, 0, 0]; { const q = Math.hypot(...x); x = x.map(v => v / q); } const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; if (Math.hypot(a[0] - cam[0], a[2] - cam[2]) < 60) egg(a.map((v, i) => (v + b[i]) / 2), [x, y, z], [0.27, L / 2 + 0.12, 0.27]); }
      ocP = ocN; const L = []; for (let i = 0; i < list.length; i += 2) if (list[i].kind && list[i].kind !== 4 && list[i].lo && far(list[i + 1]) < 60) L.push(i); L.sort((a, b) => far(list[a + 1]) - far(list[b + 1]));
      for (const i of L) { const m = list[i], q = list[i + 1], s = [0, 4, 8].map(k => Math.hypot(q[k], q[k + 1], q[k + 2]) || 1); egg(at(q, m.lo.map((v, k) => (v + m.hi[k]) / 2)), [0, 4, 8].map((k, j) => [q[k] / s[j], q[k + 1] / s[j], q[k + 2] / s[j]]), m.lo.map((v, k) => Math.max(0.05, (m.hi[k] - v) / 2 * s[k]))); }
      const n = at0.length || 1; ocC[0] = at0.reduce((a, e) => a + e[0], 0) / n; ocC[1] = at0.reduce((a, e) => a + e[1], 0) / n; ocC[2] = at0.reduce((a, e) => Math.max(a, Math.hypot(e[0] - ocC[0], e[1] - ocC[1]) + e[2]), 0);
    }

    // The sun's view of a box around f = {x, y, z, r}
    function castShadows(f) {
      shOn = !!f; if (!f) return; const l = light, xl = Math.hypot(l[2], l[0]) || 1, X = [l[2] / xl, 0, -l[0] / xl], Y = [l[1] * X[2] - l[2] * X[1], l[2] * X[0] - l[0] * X[2], l[0] * X[1] - l[1] * X[0]], R = f.r, D = 60, t = 2 * R / SHN;
      const dot = v => v[0] * f.x + v[1] * f.y + v[2] * f.z, cx = Math.round(dot(X) / t) * t, cy = Math.round(dot(Y) / t) * t, cz = dot(l);          // moves in whole texels, so edges do not crawl
      for (let i = 0; i < 3; i++) { LP[i * 4] = X[i] / R; LP[i * 4 + 1] = Y[i] / R; LP[i * 4 + 2] = -l[i] / D; LP[i * 4 + 3] = 0; } LP[12] = -cx / R; LP[13] = -cy / R; LP[14] = cz / D; LP[15] = 1;
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, SHN, SHN); gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      gl.useProgram(meshS.p); gl.uniformMatrix4fv(meshS.u.uLP, false, LP);
      for (let i = 0; i < list.length; i += 2) { const q = list[i + 1]; if (list[i].noShadow || Math.hypot(q[12] - f.x, q[14] - f.z) > R + 6) continue; gl.uniformMatrix4fv(meshS.u.uM, false, q); show(list[i]); }
      if (crowd.length) { gl.useProgram(skinS.p); gl.uniformMatrix4fv(skinS.u.uLP, false, LP); for (const c of crowd) { if (Math.hypot(c.B[12] - f.x, c.B[14] - f.z) > R + 60) continue; gl.bindVertexArray(c.G.vao); gl.uniformMatrix4fv(skinS.u.uB, false, c.B); parts(c); } }
      if (nl) { gl.useProgram(limbS.p); gl.uniformMatrix4fv(limbS.u.uLP, false, LP); gl.bindVertexArray(lvao); gl.drawArraysInstanced(gl.TRIANGLES, 0, S.length / 4, nl); }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.activeTexture(gl.TEXTURE0);
    }
    function meshes(items, ghost) {
      gl.useProgram(mesh.p); common(mesh.u); gl.uniform1f(mesh.u.uGhost, ghost);
      for (let i = 0; i < items.length; i += 2) { if (mesh.u.uKind) gl.uniform1i(mesh.u.uKind, items[i].kind || 0); if (mesh.u.uTint) gl.uniform3fv(mesh.u.uTint, items[i].tint || [1, 1, 1]); gl.uniformMatrix4fv(mesh.u.uM, false, items[i + 1]); show(items[i]); }
      if (crowd.length) { gl.useProgram(skin.p); common(skin.u); gl.uniform1f(skin.u.uGhost, ghost); if (!ghost) { gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.colorMask(true, true, true, false); }      /* soft hair ends */ for (const c of crowd) { if (ghost && !c.sub) continue; const u = skin.u, r = c.G.rest; gl.bindVertexArray(c.G.vao); gl.uniformMatrix4fv(u.uB, false, c.B); gl.uniform1f(u.uWet, c.wet); gl.uniform3fv(u.uSuit, c.suit); gl.uniform3fv(u.uEl, r.el); gl.uniform3fv(u.uKn, r.kn); gl.uniform3fv(u.uNk, r.nk); gl.uniform1f(u.uHide, c.hide ? 1 : 0); parts(c); } if (!ghost) { gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.colorMask(true, true, true, true); } }
      if (nl) { gl.useProgram(limb.p); common(limb.u); gl.uniform1f(limb.u.uGhost, ghost); gl.bindVertexArray(lvao); gl.drawArraysInstanced(gl.TRIANGLES, 0, S.length / 4, nl); }
    }
    function finish(o) {
      if (nl) { gl.bindBuffer(gl.ARRAY_BUFFER, lbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, nl * 11); }
      castShadows(o.focus); eggs();
      gl.bindFramebuffer(gl.FRAMEBUFFER, scene.f); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      meshes(list, 0);
      { gl.useProgram(land.p); common(land.u); const g = landG.g; gl.uniform3fv(land.u.uAt, landAt()); gl.uniform4f(land.u.uMap, g.W, g.D, g.z0, 0); gl.bindVertexArray(landG.vao); gl.drawElements(gl.TRIANGLES, landG.n, gl.UNSIGNED_INT, 0);
        if (landG.town) { const a = landAt(); gl.useProgram(mesh.p); common(mesh.u); gl.uniform1f(mesh.u.uGhost, 0); gl.uniform1i(mesh.u.uKind, 0); gl.uniformMatrix4fv(mesh.u.uM, false, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, a[0], a[1], a[2], 1]); gl.bindVertexArray(landG.town.vao); gl.drawArrays(gl.TRIANGLES, 0, landG.town.n); } }
      { gl.useProgram(shore.p); common(shore.u); gl.bindVertexArray(beach.vao); gl.drawElements(gl.TRIANGLES, beach.n, gl.UNSIGNED_INT, 0);
        if (beach.palms) { gl.useProgram(mesh.p); common(mesh.u); gl.uniform1f(mesh.u.uGhost, 0); if (mesh.u.uKind) gl.uniform1i(mesh.u.uKind, 0); if (mesh.u.uTint) gl.uniform3fv(mesh.u.uTint, [1, 1, 1]); gl.uniformMatrix4fv(mesh.u.uM, false, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); gl.bindVertexArray(beach.palms.vao); gl.drawArrays(gl.TRIANGLES, 0, beach.palms.n); } }
      const ox = cam[0] + basis.f[0] * 6, oz = cam[2] + basis.f[2] * 6;
      gl.depthFunc(gl.LEQUAL); gl.useProgram(sea.p); common(sea.u); gl.uniform1f(sea.u.uNear, near); gl.uniform2f(sea.u.uO, ox, oz);
      gl.bindVertexArray(seaVao); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.uniform1f(sea.u.uFar, 0); foldDraw(); gl.useProgram(sea.p); gl.bindVertexArray(seaVao);
      seaDraw(ox, oz);
      gl.uniform1f(sea.u.uFar, 1); gl.bindVertexArray(rimVao); gl.drawArrays(gl.TRIANGLES, 0, 24);                 // flat water from the edge of the sheet to the horizon
      // the sky goes last, at the far plane: the islands and clouds are only worked out where nothing covers them
      gl.disable(gl.STENCIL_TEST); gl.depthMask(false); gl.useProgram(sky.p); common(sky.u); gl.uniform3fv(sky.u.uF, basis.f); gl.uniform3fv(sky.u.uX, basis.X); gl.uniform3fv(sky.u.uY, basis.Y);
      gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.STENCIL_TEST); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      // whatever the sea has just covered, drawn again faintly: the foil and legs seen through the surface
      gl.enable(gl.BLEND); gl.stencilFunc(gl.EQUAL, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthFunc(gl.GREATER); gl.depthMask(false);
      meshes(under, 1);
      gl.disable(gl.STENCIL_TEST); gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      if (o.wake && o.wake.count) { gl.useProgram(wake.p); common(wake.u); gl.bindVertexArray(wk.v); gl.bindBuffer(gl.ARRAY_BUFFER, wk.b); const n = Math.min(o.wake.count, 9000); gl.bufferSubData(gl.ARRAY_BUFFER, 0, o.wake.verts, 0, n * 4); gl.drawArrays(gl.TRIANGLES, 0, n); }
      puffDraw();
      if (o.dots && o.dots.count) { gl.useProgram(dots.p); common(dots.u); gl.uniform1f(dots.u.uPx, H * basis.py * 0.5 * 2); gl.uniform1f(dots.u.uH, H); { const e = eyeWas, d = T - e.t; if (d > 0.001) { const v = e.p && d < 0.1 ? cam.map((c, i) => (c - e.p[i]) / d) : [0, 0, 0]; e.v = Math.hypot(...v) < 45 ? v : [0, 0, 0]; e.p = [...cam]; e.t = T; } gl.uniform3fv(dots.u.uEyeV, e.v); } gl.bindVertexArray(pt.v); gl.bindBuffer(gl.ARRAY_BUFFER, pt.b); const n = Math.min(o.dots.count, 4000); gl.bufferSubData(gl.ARRAY_BUFFER, 0, o.dots.data, 0, n * 8); gl.drawArrays(gl.POINTS, 0, n); }
      gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.out.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      let src = scene.out; for (let i = 0; i < glow.length; i++) { quad3(down, src, glow[i], u => gl.uniform1f(u.uCut, 0)); src = glow[i]; }
      gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, 0.55); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); for (let i = glow.length - 1; i > 0; i--) quad3(upp, glow[i], glow[i - 1]); gl.disable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      quad3(post, scene.out, null, u => { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, glow[0].t); gl.uniform1i(u.uG, 3); gl.uniform1f(u.uRush, rush); gl.uniform1f(u.uT, rawT % 10); gl.uniform2f(u.uAs, W / H, 1); gl.uniform4fv(u.uTone, F.spots.now.tone); });
      gl.activeTexture(gl.TEXTURE0); gl.depthMask(true);
    }
    const dropMesh = m => { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.b); if (m.e) gl.deleteBuffer(m.e); };
    setSpot();
    // Where a point in the world lands on the page: [x, y] from 0 to 1, or null if it is behind the camera
    function project(p) { const w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15]; return w < 0.5 ? null : [0.5 + 0.5 * (VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12]) / w, 0.5 - 0.5 * (VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13]) / w, w]; }
    return { project, setSpot, setDetail, gl, sun, makeMesh, dropMesh, setGrid, begin, draw, body, person, put, matrix, inv, at, finish };
  }
})(window);
