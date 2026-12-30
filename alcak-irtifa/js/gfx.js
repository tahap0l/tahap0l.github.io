'use strict';
/* Görüntü çekirdeği: çizici, ortak ışıklandırma (iki kademeli yumuşak gölge, gökten ortam ışığı, sokak karanlığı, hava perspektifi),
   son işlem hattı (ortam kapanması, parlama, ışık huzmesi, göz uyumu, film tonu), parçacıklar, ışık noktaları, izli mermiler */

const Gfx = (() => {
  let renderer = null, scene = null, camera = null;
  let fsScene = null, fsCam = null, fsQuad = null;
  let sun = null, sunFar = null;
  let post = null, qName = 'high', q = null, scale = 1;
  let preset = SKY.day;
  let time = 0, wall = 0, shadowTick = 0;
  let fire = null, smoke = null;
  let farX = 1e9, farZ = 0, farT = 0; let focusX = 0, focusZ = 0, focusY = 0, nearHalf = 70;
  let ambRT = null, mAmb = null, hTex = null, ambInfo = null;
  let cityRT = null, cityReady = false;
  let reflRT = null, reflCam = null, reflOn = false, reflY = WATER_Y;
  let exposureNow = 1, lumA = null, lumB = null, lumFirst = true;
  let inner = null;                                         // iç kamera sahnesi: { scene, camera, on }
  const sunDir = Sky.sunDir;
  const bufSize = new THREE.Vector2(1, 1);
  const flashes = [];
  const dotMats = [];
  const Y_UP = new THREE.Vector3(0, 1, 0);
  const _sz = new THREE.Vector2();
  const GRADE = [0, 0], SHA = [1, 1, 1], HIG = [1, 1, 1];
  const SHADOW_FAR = 560, FLASH_RANGE = 700, AMB_N = 12, AMB_TOP = 340;

  /* pr: en yüksek piksel oranı · px: en çok piksel (milyon) · msaa: çoklu örnekleme · fxaa: son geçişte kenar yumuşatma · shadow/near: uzak ve yakın gölge haritası
     every: uzak gölge kaç karede bir · levels: parlama kademesi · ao: ortam kapanması örneği · refl: su/ıslak yol yansımasının çözünürlük oranı · taps: yumuşak gölge örneği */
  const QUALITY = {
    ultra:  { pr: 2,    px: 4.6, msaa: 4, fxaa: false, shadow: 4096, near: 4096, every: 2, levels: 6, ao: 20, refl: 0.67, taps: 16, pcss: 1, rays: 40, local: true, blur: true, aniso: 12, mir: 2 },
    high:   { pr: 1.5,  px: 3.2, msaa: 4, fxaa: false, shadow: 2048, near: 2048, every: 2, levels: 6, ao: 12, refl: 0.45, taps: 10, pcss: 1, rays: 28, local: true, blur: false, aniso: 8, mir: 3 },
    medium: { pr: 1.25, px: 2.4, msaa: 0, fxaa: true,  shadow: 2048, near: 1024, every: 6, levels: 5, ao: 0,  refl: 0,   taps: 0,  pcss: 0, rays: 0,  local: false, blur: false, aniso: 6, f11: true, shop: true },
    low:    { pr: 0.85, px: 1.3, msaa: 0, fxaa: true,  shadow: 1024, near: 1024, every: 9, levels: 4, ao: 0,  refl: 0,   taps: 0,  pcss: 0, rays: 0,  local: false, blur: false, aniso: 2, f11: true }
  };

  /* Telefon: ekran küçük, işlemci zayıf. Görüntü keskin tutulur, gölge haritaları ve parlama kademeleri kısılır */
  const SMALL = { medium: { pr: 1.65, px: 1.1, shadow: 1024, near: 1024, every: 10, levels: 4 }, low: { pr: 1.15, px: 0.8, shadow: 1024, near: 768, every: 14, levels: 4 } };

  /* Bütün malzemelerin paylaştığı değerler */
  const v4 = () => new THREE.Vector4(0, 0, 0, 1);
  const shared = {
    uSkyEnv: { value: null }, uCityEnv: { value: null }, uIrr: { value: null }, uEnvLod: { value: 7 },
    uAmb: { value: null }, uAmbP: { value: new THREE.Vector4(0, 0, 1, 1) }, uAmbOn: { value: 0 },
    uFlashOn: { value: 0 }, uFlashA: { value: [v4(), v4()] }, uFlashC: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uSunDir: { value: sunDir }, uSunCol: { value: Sky.st.sun }, uBounce: { value: new THREE.Color() },
    uFogP: { value: new THREE.Vector4(1e-4, 0.0022, 0.5, 0) },
    uShP: { value: new THREE.Vector4(0, 0.001, 0, 0.004) }, uShQ: { value: new THREE.Vector2(1, 1) },
    uHeadP: { value: new THREE.Vector4(0, 0, 0, 0) }, uHeadD: { value: new THREE.Vector3(0, 0, -1) }, uHeadC: { value: new THREE.Color(1, 0.95, 0.85) }, uCabP: { value: new THREE.Vector4(0, 0, 0, 0) }, uCabC: { value: new THREE.Color(0.5, 0.8, 1) },
    uNight: { value: 0 }, uWet: { value: 0 }, uTimeG: { value: 0 }, uUnder: { value: new THREE.Vector4(0, 0, 0, 0) }, uAmbK: { value: new THREE.Vector2(1, 1) }, uLampG: { value: 0 },
    uCloudT: { value: null }, uCloudP: { value: new THREE.Vector4(1 / 5200, 0, 0, 0) },
    uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uReflY: { value: 0 },
    uSee: { value: new THREE.Vector4(0, 0, 0, 0) }                          // insan boyundaki kahraman: kamerayla arasına giren ağaç ve direk elenir (w: 1 açık)
  };

  /* ---------------- three.js parçalarının yenilenmesi ---------------- */
  const DECL = `
    #define AI_STD
    uniform samplerCube uSkyEnv, uCityEnv, uIrr; uniform float uEnvLod;
    uniform highp sampler3D uAmb; uniform vec4 uAmbP; uniform float uAmbOn;
    uniform float uFlashOn; uniform vec4 uFlashA[2]; uniform vec3 uFlashC[2];
    uniform vec3 uSunDir, uSunCol, uBounce; uniform vec4 uFogP, uShP, uUnder; uniform vec2 uShQ;
    uniform vec4 uHeadP; uniform vec3 uHeadD, uHeadC;
    uniform float uNight, uWet, uTimeG, uLampG; uniform vec2 uAmbK;
    uniform sampler2D uCloudT; uniform vec4 uCloudP;
    float aiOcc = 1.0, aiSun = 1.0;
    float aiH1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec2 aiAmbient(vec3 p) {
      if (uAmbOn < 0.5) return vec2(1.0, 0.6);
      vec3 s = vec3((p.x - uAmbP.x) * uAmbP.z, (p.z - uAmbP.y) * uAmbP.w, sqrt(clamp(p.y / ${AMB_TOP}.0, 0.0, 1.0)) * ${((AMB_N - 1) / AMB_N).toFixed(5)} + ${(0.5 / AMB_N).toFixed(5)});
      vec2 a = texture(uAmb, s).rg, e = abs(s.xy - 0.5);
      return mix(a, vec2(1.0, 0.8), smoothstep(0.46, 0.5, max(e.x, e.y)));
    }`;

  /* three, iki yüzü de görünen saydam malzemeleri iki kez çizer ve her çizimde gölgelendiriciyi yeniden seçer; buradaki yüzeylerde tek çizim yeter */
  if (typeof THREE !== 'undefined') Object.defineProperty(THREE.Material.prototype, 'forceSinglePass', { get() { return true; }, set() { /* tek geçiş */ }, configurable: true });

  function patchChunks() {
    const C = THREE.ShaderChunk;
    C.worldpos_vertex = `
      vec4 worldPosition = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
        worldPosition = instanceMatrix * worldPosition;
      #endif
      worldPosition = modelMatrix * worldPosition;`;
    C.fog_pars_vertex = 'varying vec3 vWPos;\n#ifdef USE_FOG\n varying float vFogDepth;\n#endif';
    C.fog_vertex = 'vWPos = worldPosition.xyz;\n#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n#endif';
    C.fog_pars_fragment = 'varying vec3 vWPos;\n#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; uniform float fogNear; uniform float fogFar;\n#endif';
    C.fog_fragment = '';
    /* Hava perspektifi: uzaktaki cisim, arkasındaki gökyüzünün rengine karışır; sis alçakta yoğundur */
    C.opaque_fragment += `
      gl_FragColor.rgb = min( max( gl_FragColor.rgb, vec3( 0.0 ) ), vec3( 3.0e4 ) );      // yuvarlama hatasından doğan geçersiz renk yansımaya ve ışımaya bulaşmasın
      #ifdef USE_FOG
      #ifdef AI_STD
      {
        vec3 fv = vWPos - cameraPosition; float fd = length( fv ); fv /= max( fd, 0.001 );
        float ty = fv.y * uFogP.y, od = uFogP.x * exp( - max( cameraPosition.y, 0.0 ) * uFogP.y ) * ( abs( ty ) > 1e-6 ? ( 1.0 - exp( - fd * ty ) ) / ty : fd );
        float ff = 1.0 - exp( - od );
        vec3 fc = textureLod( uSkyEnv, vec3( fv.x, max( fv.y, 0.0 ) * 0.7 + 0.05, fv.z ), 3.2 ).rgb;
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fc, ff );
        if ( uUnder.w > 0.0 ) {
          /* su altı: ışık derinlikle söner, dalga kırılması zeminde oynaşır, uzaklık mavi-yeşile karışır */
          float dp = max( 0.0, ${WATER_Y}.0 - vWPos.y ); vec2 cq = vWPos.xz * 0.42 + vec2( 0.0, vWPos.y * 0.2 ); float ct = uTimeG * 0.9; float c1 = sin( cq.x + sin( cq.y * 1.25 + ct ) * 1.1 ) + sin( cq.y * 1.1 + sin( cq.x * 0.9 - ct * 1.2 ) * 1.2 ), ca = pow( max( 0.0, 1.0 - abs( c1 ) * 0.62 ), 5.0 ) * exp( - dp * 0.045 ) * step( 0.4, dp );
          vec3 uw = gl_FragColor.rgb * exp( - vec3( 0.16, 0.035, 0.022 ) * min( dp * 0.6 + fd * 0.45, 60.0 ) ) * ( 0.75 + ca * 2.4 * ( 1.0 - uNight * 0.85 ) );
          gl_FragColor.rgb = mix( uw, uUnder.rgb * ( 0.35 + 0.95 * clamp( fv.y * 0.9 + 0.5, 0.0, 1.2 ) ) * exp( - max( 0.0, ${WATER_Y}.0 - cameraPosition.y ) * 0.02 ), 1.0 - exp( - fd * uUnder.w ) );
        }
      }
      #else
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, 1.0 - exp( - vFogDepth * 1.0e-4 ) );
      #endif
      #endif`;
    /* Gölge: yakın harita yumuşak (güneşin açısal boyutuna göre yayılan yarı gölge), uzak harita çift doğrusal */
    C.shadowmap_pars_fragment += `
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      float shBil( sampler2D m, vec2 size, vec3 c ) {
        vec2 t = 1.0 / size, s = c.xy * size - 0.5, f = fract( s ); s = ( floor( s ) + 0.5 ) * t;
        return mix( mix( texture2DCompare( m, s, c.z ), texture2DCompare( m, s + vec2( t.x, 0.0 ), c.z ), f.x ),
                    mix( texture2DCompare( m, s + vec2( 0.0, t.y ), c.z ), texture2DCompare( m, s + t, c.z ), f.x ), f.y );
      }
      #ifdef AI_STD
      float shSoft( sampler2D m, vec2 size, vec3 c, vec2 gp ) {
        float phi = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853, r = uShP.y;
        if ( uShP.z > 0.5 ) {
          float bs = 0.0, bc = 0.0;
          for ( int i = 0; i < 8; i ++ ) { float a = float( i ) * 2.3999632 + phi, k = pow( float( i ) / 7.0, 1.6 ) * uShP.w; vec2 o = vec2( cos( a ), sin( a ) ) * k; float d = unpackRGBAToDepth( texture2D( m, c.xy + o ) ) - dot( o, gp ); if ( d < c.z ) { bs += d; bc += 1.0; } }
          if ( bc < 0.5 ) return 1.0;
          r = clamp( ( c.z - bs / bc ) * uShQ.x, uShP.y, uShP.w );
        }
        float s = 0.0;
        for ( float i = 0.0; i < uShP.x; i += 1.0 ) { float a = i * 2.3999632 + phi, k = sqrt( ( i + 0.5 ) / uShP.x ) * r; vec2 o = vec2( cos( a ), sin( a ) ) * k; s += texture2DCompare( m, c.xy + o, c.z + dot( o, gp ) ); }
        return s / uShP.x;
      }
      #endif
      float sunShadow() {
        vec3 a = vDirectionalShadowCoord[ 0 ].xyz; vec2 e = abs( a.xy - 0.5 );
        #ifdef AI_STD
        /* yüzeyin ışığa göre eğimi: geniş yarı gölgede yüzey kendini gölgelemesin */
        vec3 qx = dFdx( a ), qy = dFdy( a ); float qd = qx.x * qy.y - qx.y * qy.x; vec2 gp = abs( qd ) > 1e-14 ? vec2( qy.y * qx.z - qx.y * qy.z, qx.x * qy.z - qy.x * qx.z ) / qd : vec2( 0.0 ); float ql = 0.045 / uShQ.x; gp = clamp( gp, vec2( - ql ), vec2( ql ) );
        #endif
        float ed = max( e.x, e.y ), s = 1.0;
        #if NUM_DIR_LIGHT_SHADOWS > 1
          float kf = smoothstep( 0.43, 0.495, ed );
        #else
          float kf = step( 0.5, ed );
        #endif
        if ( kf < 1.0 && a.z < 1.0 ) {
          a.z += directionalLightShadows[ 0 ].shadowBias;
          #ifdef AI_STD
          if ( uShP.x > 0.5 ) s = shSoft( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, a, gp ); else
          #endif
          s = shBil( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, a );
        }
        #if NUM_DIR_LIGHT_SHADOWS > 1
        if ( kf > 0.0 ) {
          vec3 b = vDirectionalShadowCoord[ 1 ].xyz; vec2 g = abs( b.xy - 0.5 ); float bd = max( g.x, g.y ), t = 1.0;
          if ( bd < 0.5 && b.z < 1.0 ) { b.z += directionalLightShadows[ 1 ].shadowBias; t = mix( shBil( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, b ), 1.0, smoothstep( 0.44, 0.5, bd ) ); }
          s = mix( s, t, kf );
        }
        #endif
        #ifdef AI_STD
        if ( uShP.x > 0.5 ) { vec2 qd2 = mod( floor( gl_FragCoord.xy ), 2.0 ) - 0.5; s -= dFdx( s ) * qd2.x; s -= dFdy( s ) * qd2.y; s = clamp( s, 0.0, 1.0 ); }   // 2×2 komşu ortalaması: yarı gölge taneleri yumuşar
        #endif
        return s;
      }
      #endif`;
    /* Yönlü ışık döngüsü yerine tek güneş; ortam ışığı küpten; sokak derinliğine göre karartma */
    let L = C.lights_fragment_begin;
    const a0 = L.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), a1 = L.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
    const b0 = L.indexOf('#if defined( RE_IndirectDiffuse )'), b1 = L.indexOf('#if defined( RE_IndirectSpecular )');
    if (a0 < 0 || a1 < a0 || b0 < a1 || b1 < b0) throw new Error('three.js ışık parçası beklenen gibi değil');
    L = L.slice(0, a0) + `
      #if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
        DirectionalLight directionalLight = directionalLights[ 0 ];
        getDirectionalLightInfo( directionalLight, directLight );
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          if ( receiveShadow ) directLight.color *= sunShadow();
        #endif
        #ifdef AI_STD
          directLight.color *= aiSun;
          if ( uCloudP.w > 0.0 ) { vec2 cu = ( vWPos.xz + uSunDir.xz / max( uSunDir.y, 0.12 ) * ( 1700.0 - vWPos.y ) ) * uCloudP.x + uCloudP.yz; directLight.color *= 1.0 - uCloudP.w * texture2D( uCloudT, cu ).r; }
        #endif
        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      #endif
      ` + L.slice(a1, b0) + `
      #if defined( RE_IndirectDiffuse )
        vec3 iblIrradiance = vec3( 0.0 );
        #ifdef AI_STD
          vec3 aiN = inverseTransformDirection( geometryNormal, viewMatrix );
          vec2 aiA = aiAmbient( vWPos + aiN * 7.0 ) * aiOcc;
          vec3 irradiance = texture( uIrr, aiN ).rgb * ( aiA.x * uAmbK.x ) + uBounce * ( aiA.y * ( 1.0 - aiA.x * 0.6 ) * 2.4 * uAmbK.y );
        #else
          vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
          #if ( NUM_HEMI_LIGHTS > 0 )
            #pragma unroll_loop_start
            for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) { irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal ); }
            #pragma unroll_loop_end
          #endif
        #endif
      #endif
      ` + L.slice(b1);
    C.lights_fragment_begin = L;
  }

  /* Gök/şehir yansıması */
  const ENV_CODE = `
    #if defined( RE_IndirectSpecular )
    {
      vec3 sR = reflect( - geometryViewDir, geometryNormal );
      sR = normalize( mix( sR, geometryNormal, material.roughness * material.roughness ) );
      sR = inverseTransformDirection( sR, viewMatrix );
      float sL = sqrt( material.roughness ) * ( uEnvLod - 1.2 );
      #ifdef AI_LITE
      if ( material.roughness > 0.6 ) radiance += uBounce * 0.8; else {
      #else
      {
      #endif
      vec3 sE = textureLod( uSkyEnv, sR, sL ).rgb;
      #ifdef AI_CITYENV
        float cK = 1.0 - smoothstep( 40.0, 190.0, vWPos.y + sR.y * 120.0 );
        if ( cK > 0.0 ) sE = mix( sE, textureLod( uCityEnv, sR, sL ).rgb, cK );
        radiance += sE * mix( 0.45 + 0.55 * aiA.x, 1.0, metalnessFactor * 0.5 );
      #else
        float sO = clamp( aiA.x * 1.15 + sR.y * 0.35, 0.0, 1.0 );
        radiance += mix( uBounce * 0.8, sE, sO );
      #endif
      }
    }
    #endif`;
  const FLASH_CODE = `
    if ( uLampG > 0.0 && vWPos.y < 9.0 && max( abs( vWPos.x ), abs( vWPos.z ) ) < 1452.0 ) {
      vec2 lc = vWPos.xz + 1440.0, ld = lc - floor( lc / 120.0 + 0.5 ) * 120.0, la = fract( lc / 120.0 ) * 120.0 - 60.0; la -= 32.0 * clamp( floor( la / 32.0 + 0.5 ), -1.0, 1.0 );
      vec3 ln = inverseTransformDirection( geometryNormal, viewMatrix ); float lh = 9.05 - vWPos.y, le = 0.0;
      for ( int li = 0; li < 4; li ++ ) {
        float sd = li == 0 || li == 2 ? -8.8 : 8.8; vec2 lq = li < 2 ? vec2( sd - ld.x, - la.y ) : vec2( - la.x, sd - ld.y ); float hz = dot( lq, lq );
        if ( hz < 400.0 ) { float l2 = hz + lh * lh, il = inversesqrt( l2 ); le += ( max( dot( ln, vec3( lq.x, lh, lq.y ) ) * il, 0.0 ) * 0.92 + 0.08 ) * ( 0.25 + 0.75 * lh * il ) * (1.0 - smoothstep(60.0, 400.0, hz)) / ( l2 + 14.0 ); }
      }
      { vec2 jd = max( abs( ld ) - 7.0, 0.0 ); le += ( max( ln.y, 0.0 ) * 0.8 + 0.2 ) * 0.0044 * ( 0.4 + 0.6 * smoothstep( 0.0, 6.0, lh ) ) * (1.0 - smoothstep(0.0, 330.0, dot( jd, jd ))); }      // kavşak: direk başlarındaki dört lamba
      reflectedLight.directDiffuse += material.diffuseColor * vec3( 1.0, 0.77, 0.52 ) * ( uLampG * 66.0 * le );
    }
    if ( uFlashOn > 0.5 ) {
      for ( int fi = 0; fi < 2; fi ++ ) {
        vec3 fl = uFlashA[ fi ].xyz + vViewPosition;
        float fd2 = dot( fl, fl ), fw = max( 1.0 - fd2 * uFlashA[ fi ].w, 0.0 );
        float fn = max( dot( geometryNormal, fl ) * inversesqrt( fd2 + 0.01 ), 0.0 );
        reflectedLight.directDiffuse += material.diffuseColor * uFlashC[ fi ] * ( fn * fw * fw / ( fd2 + 40.0 ) );
      }
    }
    if ( uHeadP.w > 0.0 ) {                                       // aracın farları: yere doğru basık, yanlara geniş iki huzme
      vec3 hl = - vViewPosition - uHeadP.xyz; float hd = length( hl ); hl /= max( hd, 0.01 );
      float hc = dot( hl, uHeadD ), hk = smoothstep( 0.80, 0.985, hc ) * 0.55 + smoothstep( 0.955, 0.998, hc ) * 1.6;
      float hg = dot( normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ), - hl ), hf = smoothstep( -0.02, 0.05, hg );          // yüzeyin gerçek eğimi: sığ açıda pürüzlerin ortalaması alınır
      float hn = hf * ( 0.13 + 0.8 * mix( max( hg, 0.0 ) + 0.07, max( dot( geometryNormal, - hl ), 0.0 ), 0.18 + 0.82 * smoothstep( 0.03, 0.28, hg ) ) );
      float he = uHeadP.w * hk * hn * (1.0 - smoothstep(40.0, 210.0, hd)) / ( 1.0 + hd * hd * 0.0007 ); vec3 hv = uHeadC * ( he * 1.25 / ( 1.0 + he * 0.5 ) );
      reflectedLight.directDiffuse += material.diffuseColor * hv;
      #if defined( RE_IndirectSpecular )
        vec3 hh = normalize( geometryViewDir - hl ); reflectedLight.directSpecular += hv * hf * material.specularColor * pow( max( dot( geometryNormal, hh ), 0.0 ), mix( 260.0, 8.0, material.roughness ) ) * mix( 9.0, 0.6, material.roughness );
      #endif
    }`;

  const allMats = new Set(), nearOnly = new Set(), proxies = new Set(), depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: 0.6, polygonOffsetUnits: 2 }); let farMode = false, lite = false, mid = false, plain = false, aniso = 12;
  /* opt: { env: gök yansıması, city: yakın çevre (şehir) yansıması, glow: köşe ışıması katsayısı, lambert: mat yüzeyler için ucuz ışıklandırma, local: araç gövdesi, şehrin çekilmiş görüntüsünü yansıtır, key, hook(sh) } */
  const SEE_CODE = `
    if (uSee.w > 0.5) { vec3 sa = uSee.xyz - cameraPosition, sb = vWPos - cameraPosition; float st = clamp(dot(sb, sa) / dot(sa, sa), 0.0, 1.0), sd = length(sb - sa * st); if (st < 0.9 && (1.0 - smoothstep(0.6, 1.15, sd)) > 0.02 + 0.98 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }
  `;
  function std(params, opt) {
    const o = opt || {}, lambert = !!o.lambert; if (lambert) { delete params.roughness; delete params.metalness; }
    const mat = lambert ? new THREE.MeshLambertMaterial(params) : new THREE.MeshStandardMaterial(params);
    const env = !!o.env && !lambert, glow = o.glow !== undefined, uni = glow ? { value: o.glow } : null;
    if (glow) mat.userData.glowK = uni;
    mat.onBeforeCompile = (sh) => {
      for (const k in shared) sh.uniforms[k] = shared[k];
      let decl = (lite ? '#define AI_LITE\n' : '') + (lite && !mid ? '' : '#define AI_SHOP\n') + DECL + (o.city ? '\n#define AI_CITYENV' : ''), f = sh.fragmentShader;
      if (env) {
        f = f.replace('#include <lights_fragment_maps>', o.local ? ENV_CODE.replace('textureLod( uSkyEnv, sR', 'textureLod( uCityEnv, sR').replace('radiance += mix( uBounce * 0.8, sE, sO )', 'radiance += sE') : ENV_CODE);
      }
      f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + FLASH_CODE); if (o.see) { decl += '\nuniform vec4 uSee;'; f = f.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + SEE_CODE); }
      if (glow) {
        sh.uniforms.uGlowK = uni; decl += '\nvarying float vGlow;\nuniform float uGlowK;';
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
        f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vGlow * uGlowK);');
      }
      sh.fragmentShader = f.replace('#include <common>', '#include <common>\n' + decl);
      if (o.hook) o.hook(sh);
    };
    allMats.add(mat); mat.addEventListener('dispose', () => allMats.delete(mat));
    mat.customProgramCacheKey = () => (lite ? mid ? 'am' : 'al' : 'ai') + (lambert ? 'L' : 'S') + (env ? 'E' : '') + (o.city ? 'C' : '') + (o.local ? 'Y' : '') + (glow ? 'G' : '') + (o.see ? 'V' : '') + (o.key || '');
    return mat;
  }
  function glowMaterial(params, k, env) { return std(params, { glow: k === undefined ? 1 : k, env: !!env }); }

  /* ---------------- Parçacıklar (hareket köşe gölgelendiricisinde hesaplanır) ---------------- */
  const P_VERT = `
    attribute vec3 aVel; attribute vec4 aData; attribute vec4 aColor; attribute vec2 aPhys;
    uniform float uTime, uScale, uFogNear, uFogFar; uniform vec2 uPlane;
    varying vec4 vColor, vRot, vStr; varying float vT; varying float vFog; varying vec3 vG;
    void main() {
      vStr = vec4(0.0); float age = uTime - aData.x;
      float t = age / aData.y;
      vColor = aColor; vT = t; vFog = 0.0; vG = vec3(0.0); float sd = fract(sin(aData.x * 12.9898 + float(gl_VertexID) * 78.233) * 43758.5453);
      { float ra = sd * 6.2831853 + (fract(sd * 17.0) - 0.5) * 1.2 * age; vRot = vec4(cos(ra), sin(ra), step(0.5, fract(sd * 7.0)) * 0.5, step(0.5, fract(sd * 31.0)) * 0.5); }
      if (age < 0.0 || t >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
      float k = aPhys.x > 0.001 ? (1.0 - exp(-aPhys.x * age)) / aPhys.x : age;
      vec3 p = position + aVel * k + vec3(0.0, aPhys.y * age * age * 0.5, 0.0);
      vec4 mv = viewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float sz = mix(aData.z, aData.w, sqrt(t));
      gl_PointSize = min(sz * uScale / max(-mv.z, 1.0), 900.0);
      vG = vec3(p.y - (p.y > -0.4 ? uPlane.x : uPlane.y), viewMatrix[1][1] * sz, smoothstep(0.5, 1.4, sz)); vColor.a *= smoothstep(0.35, 0.8 + sz * 0.45, -mv.z);
      vFog = smoothstep(uFogNear, uFogFar, -mv.z);
      /* küçülerek uçan parçacık (kıvılcım, damla): uçuş yönünde uzayan ince çizgi */
      if (aData.w < aData.z * 0.24 && dot(aVel, aVel) > 16.0) {
        vec3 vn = aVel * exp(-aPhys.x * age) + vec3(0.0, aPhys.y * age, 0.0); vec4 mt = mv - vec4((viewMatrix * vec4(vn, 0.0)).xyz * min(0.03, age), 0.0);
        float za = max(-mv.z, 0.3), zb = max(-mt.z, 0.3); vec2 dl = mv.xy * (uScale / za) - mt.xy * (uScale / zb); float ln = length(dl), wd = max(1.0 + 0.5 * step(uScale, 700.0), mix(aData.z, aData.w, t) * 0.032 * uScale / za), S = min(ln + wd * 2.0, 900.0);
        gl_Position = projectionMatrix * ((mv + mt) * 0.5); gl_PointSize = S; vStr = vec4(dl / max(ln, 0.01), 0.5 * min(ln, 840.0) / S, wd / S); vG = vec3(10.0, 0.0, 0.0);
      }
    }`;
  const P_FRAG = `
    uniform vec3 uFogColor, uLight, uSunV; uniform sampler2D tPuff;
    varying vec4 vColor, vRot, vStr; varying float vT; varying float vFog; varying vec3 vG;
    void main() {
      vec2 c = gl_PointCoord - 0.5;
      float r2 = dot(c, c) * 4.0;
      if (r2 > 1.0) discard;
      float a = 1.0 - r2; a *= a;
      /* puf dokusu: her parçacık başka açıda döner, yaşlandıkça delik deşik olup dağılır; zemine ve suya yumuşak girer */
      vec4 pf = texture2D(tPuff, (vec2(c.x * vRot.x - c.y * vRot.y, c.x * vRot.y + c.y * vRot.x) + 0.5) * 0.5 + vRot.zw);
      a = mix(a, pf.a * smoothstep(vT * 0.9 - 0.3, vT * 0.9 + 0.22, pf.b), vG.z) * smoothstep(-0.02, min(0.9, 0.12 + abs(vG.y) * 0.22), vG.x + vG.y * (0.5 - gl_PointCoord.y));
      { vec2 e = vec2(c.x, -c.y); float al = dot(e, vStr.xy), ac = dot(e, vec2(-vStr.y, vStr.x)); vec2 q = vec2(max(abs(al) - vStr.z, 0.0), ac) / max(vStr.w, 1e-4); float st = max(0.0, 1.0 - dot(q, q)); st *= st * mix(0.25, 1.3, clamp(al / max(vStr.z, 1e-4) * 0.5 + 0.5, 0.0, 1.0)); a = mix(a, st, step(1e-4, vStr.w)); }
      #ifdef ADDITIVE
        float fade = 1.0 - vT; fade *= fade;
        vec3 col = vColor.rgb * mix(vec3(1.0), vec3(1.0, 0.42, 0.16), smoothstep(0.0, 0.7, vT));
        gl_FragColor = vec4(col * (a * fade * vColor.a * (1.0 - vFog)), 1.0);
      #else
        float fade = smoothstep(0.0, 0.12, vT) * (1.0 - smoothstep(0.45, 1.0, vT));
        vec2 g2 = pf.rg * 2.0 - 1.0; vec3 pn = vec3(g2.x * vRot.x + g2.y * vRot.y, g2.x * vRot.y - g2.y * vRot.x, 0.0); pn.z = sqrt(max(0.04, 1.0 - dot(pn.xy, pn.xy)));
        vec3 col = mix(vColor.rgb * uLight * mix(1.0, 0.58 + 0.66 * smoothstep(-0.75, 0.9, dot(pn, uSunV)), vG.z), uFogColor, vFog);
        gl_FragColor = vec4(col, a * fade * vColor.a);
      #endif
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  /* Duman dokusu, 2×2 ayrı puf: RG = yüzey eğimi, B = dağılma sırası, A = yoğunluk */
  let puffT = null;
  function puffTexture() {
    if (puffT) return puffT; const N = 128, W = N * 2, D = new Uint8Array(W * W * 4); let sd = 77123; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const G = [6, 13, 27, 55].map(n => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return { n, a }; });
    const vn = (g, x, y) => { const n = g.n; x = ((x % 1) + 1) % 1 * n; y = ((y % 1) + 1) % 1 * n; const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const i1 = (i + 1) % n, j1 = (j + 1) % n, I = i % n, J = j % n; return lerp(lerp(g.a[J * n + I], g.a[J * n + i1], u), lerp(g.a[j1 * n + I], g.a[j1 * n + i1], u), v); };
    const fbm = (x, y) => vn(G[0], x, y) * 0.46 + vn(G[1], x, y) * 0.28 + vn(G[2], x, y) * 0.16 + vn(G[3], x, y) * 0.1;
    for (let c = 0; c < 4; c++) {
      const h = new Float32Array(N * N), F = new Float32Array(N * N), B = []; for (let i = 0; i < 38; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * 0.66, s = lerp(0.36, 0.14, r / 0.66) * (0.75 + rnd() * 0.5); B.push([Math.cos(a) * r, Math.sin(a) * r, s, (0.7 - r) * 0.45 * rnd()]); }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1; const f = fbm(x * 0.5 + c * 0.37, y * 0.5 + c * 0.61); F[j * N + i] = f; let m = 0; const wx = x + (f - 0.5) * 0.3, wy = y + (vn(G[1], x * 0.5 + 0.3, y * 0.5) - 0.5) * 0.3; for (const b of B) { const dx = wx - b[0], dy = wy - b[1], q = b[2] * b[2] - dx * dx - dy * dy; if (q > 0) { const z = Math.sqrt(q) + b[3]; if (z > m) m = z; } } h[j * N + i] = m; }
      for (let p = 0; p < 2; p++) { const o = h.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; h[k] = (o[k] * 4 + o[k - 1] + o[k + 1] + o[k - N] + o[k + N]) / 8; } }
      const ox = (c & 1) * N, oy = (c >> 1) * N;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1, r = Math.hypot(x, y), H = h[k], gx = (h[j * N + Math.min(N - 1, i + 1)] - h[j * N + Math.max(0, i - 1)]) * N * 0.25, gy = (h[Math.min(N - 1, j + 1) * N + i] - h[Math.max(0, j - 1) * N + i]) * N * 0.25, l = Math.sqrt(gx * gx + gy * gy + 1), al = smoothstep(0.02, 0.34, H) * (1 - smoothstep(0.72, 0.98, r)) * clamp(0.55 + (F[k] - 0.4) * 2.1, 0.25, 1), o = ((oy + j) * W + ox + i) * 4; D[o] = 127.5 - gx / l * 127; D[o + 1] = 127.5 - gy / l * 127; D[o + 2] = clamp(F[k] * 0.75 + H * 0.55, 0, 1) * 255; D[o + 3] = al * 255; }
    }
    puffT = new THREE.DataTexture(D, W, W, THREE.RGBAFormat); puffT.magFilter = THREE.LinearFilter; puffT.minFilter = THREE.LinearMipmapLinearFilter; puffT.generateMipmaps = true; puffT.needsUpdate = true; return puffT;
  }
  const uSunV = { value: new THREE.Vector3(0, 1, 0) }, uPlane = { value: new THREE.Vector2(0, WATER_Y) };

  class Particles {
    constructor(max, additive) {
      this.max = max; this.cur = 0; this.dirty = false;
      const g = new THREE.BufferGeometry();
      this.aPos = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
      this.aVel = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
      this.aData = new THREE.BufferAttribute(new Float32Array(max * 4), 4);
      this.aColor = new THREE.BufferAttribute(new Float32Array(max * 4), 4);
      this.aPhys = new THREE.BufferAttribute(new Float32Array(max * 2), 2);
      for (let i = 0; i < max; i++) { this.aData.array[i * 4] = -1e6; this.aData.array[i * 4 + 1] = 1; }
      this.attrs = [this.aPos, this.aVel, this.aData, this.aColor, this.aPhys];
      for (const a of this.attrs) a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', this.aPos); g.setAttribute('aVel', this.aVel); g.setAttribute('aData', this.aData);
      g.setAttribute('aColor', this.aColor); g.setAttribute('aPhys', this.aPhys);
      this.mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 }, uScale: { value: 600 }, uFogNear: { value: 500 }, uFogFar: { value: 6000 },
          uFogColor: { value: new THREE.Color() }, uLight: { value: new THREE.Color(1, 1, 1) }, tPuff: { value: puffTexture() }, uSunV, uPlane
        },
        vertexShader: P_VERT, fragmentShader: P_FRAG, defines: additive ? { ADDITIVE: 1 } : {},
        transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
      });
      this.points = new THREE.Points(g, this.mat);
      this.points.frustumCulled = false;
      this.points.renderOrder = additive ? 20 : 10;
    }
    /* konum, hız, ömür (sn), başlangıç/bitiş boyutu (m), renk + alfa, sürtünme, yerçekimi ivmesi */
    emit(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, drag, grav) {
      const i = this.cur; this.cur = (i + 1) % this.max;
      const p = this.aPos.array, v = this.aVel.array, d = this.aData.array, c = this.aColor.array, ph = this.aPhys.array;
      p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
      v[i * 3] = vx; v[i * 3 + 1] = vy; v[i * 3 + 2] = vz;
      d[i * 4] = time; d[i * 4 + 1] = life; d[i * 4 + 2] = s0; d[i * 4 + 3] = s1;
      c[i * 4] = r; c[i * 4 + 1] = g; c[i * 4 + 2] = b; c[i * 4 + 3] = a;
      ph[i * 2] = drag || 0; ph[i * 2 + 1] = grav || 0;
      this.dirty = true;
    }
    sync(scale) {
      if (this.dirty) { for (const a of this.attrs) a.needsUpdate = true; this.dirty = false; }
      this.mat.uniforms.uTime.value = time;
      this.mat.uniforms.uScale.value = scale;
    }
    clear() {
      for (let i = 0; i < this.max; i++) this.aData.array[i * 4] = -1e6;
      this.dirty = true;
    }
  }

  /* ---------------- Sabit ışık noktaları (sokak lambaları, uyarı ışıkları) ---------------- */
  const D_VERT = `
    attribute vec3 aColor; attribute float aSize; attribute vec2 aBlink;
    uniform float uTime, uScale, uGain, uSize, uFogNear, uFogFar;
    varying vec3 vColor; varying float vNr;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      float px = aSize * uSize * uScale / max(-mv.z, 1.0); vNr = smoothstep(4.0, 24.0, px) * smoothstep(1.0, 1.7, aSize);
      float on = aBlink.x > 0.0 ? step(0.5, fract(uTime / aBlink.x + aBlink.y)) : 1.0;
      float fog = 1.0 - smoothstep(uFogNear, uFogFar, -mv.z) * 0.9;
      float k = clamp(px / 1.6, 0.0, 1.0);
      gl_PointSize = clamp(px, 1.6, 220.0);
      vColor = aColor * (uGain * on * fog * mix(0.3, 1.0, k));
    }`;
  const D_FRAG = `
    varying vec3 vColor; varying float vNr;
    void main() {
      vec2 c = gl_PointCoord - 0.5;
      float r2 = dot(c, c) * 4.0;
      if (r2 > 1.0) discard;
      float a = 1.0 - r2, h = 1.0 - sqrt(r2); a = mix(a * a * a, exp(-r2 * 70.0) + 0.17 * h * h * h, vNr);
      gl_FragColor = vec4(vColor * a, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  /* list: [{x,y,z, c:[r,g,b], s: boyut (m), period, phase}] */
  function makeDots(list, gain) {
    const n = list.length;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), siz = new Float32Array(n), bl = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const d = list[i];
      pos[i * 3] = d.x; pos[i * 3 + 1] = d.y; pos[i * 3 + 2] = d.z;
      col[i * 3] = d.c[0]; col[i * 3 + 1] = d.c[1]; col[i * 3 + 2] = d.c[2];
      siz[i] = d.s; bl[i * 2] = d.period || 0; bl[i * 2 + 1] = d.phase || 0;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(siz, 1));
    g.setAttribute('aBlink', new THREE.BufferAttribute(bl, 2));
    g.computeBoundingSphere();
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 600 }, uGain: { value: gain }, uSize: { value: 1 }, uFogNear: { value: 500 }, uFogFar: { value: 6000 } },
      vertexShader: D_VERT, fragmentShader: D_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    dotMats.push(mat);
    const pts = new THREE.Points(g, mat);
    pts.renderOrder = 15;
    pts.userData.dispose = () => { g.dispose(); mat.dispose(); const i = dotMats.indexOf(mat); if (i >= 0) dotMats.splice(i, 1); };
    return pts;
  }

  /* ---------------- İzli mermiler: tek çizimde çok sayıda ışıklı çubuk ---------------- */
  class Bolts {
    constructor(max) {
      this.max = max; this.n = 0;
      /* eksenine dik olarak hep kameraya dönen, kenarları yumuşak ışık şeridi */
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: `
        varying vec3 vC; varying vec2 vP; varying float vF;
        void main() {
          vec3 d = instanceMatrix[2].xyz, c = instanceMatrix[3].xyz + d * position.z, e = cameraPosition - c; float w = clamp(length(instanceMatrix[0].xyz) * 1.25, length(e) * 0.0011, max(0.02, length(e) * 0.0095) + instanceMatrix[0].w); vec3 s = cross(d, e); s /= max(length(s), 1e-5);
          vF = instanceMatrix[0].w > 0.5 ? clamp(1.4 / max(length(d), 0.1), 0.0004, 0.1) : 0.1; vC = instanceColor; vP = vec2(position.x * 2.0, position.z * 2.0); gl_Position = projectionMatrix * viewMatrix * vec4(c + s * position.x * 2.0 * w, 1.0);
        }`, fragmentShader: `
        varying vec3 vC; varying vec2 vP; varying float vF;
        void main() { float x = abs(vP.x), k = (1.0 - smoothstep(0.08, 0.62, x)) + pow(max(0.0, 1.0 - x), 2.4) * 0.45; gl_FragColor = vec4(vC * k * smoothstep(1.0, 1.0 - vF, abs(vP.y)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
      this.mesh = new THREE.InstancedMesh(geo, mat, max);
      this.mesh.frustumCulled = false;
      this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.mesh.count = 0;
      this.mesh.renderOrder = 18;
    }
    begin() { this.n = 0; }
    /* fat: kalın ışın; yakında inceltilmez (mermi izleri inceltilir) */
    add(px, py, pz, dx, dy, dz, len, w, r, g, b, fat) {
      if (this.n >= this.max) return;
      const i = this.n++;
      let ax = dz, az = -dx;
      let l = Math.hypot(ax, az);
      if (l < 1e-4) { ax = 1; az = 0; l = 1; }
      ax /= l; az /= l;
      const bx = dy * az, by = dz * ax - dx * az, bz = -dy * ax;
      const m = this.mesh.instanceMatrix.array, o = i * 16;
      m[o] = ax * w; m[o + 1] = 0; m[o + 2] = az * w; m[o + 3] = fat || 0;
      m[o + 4] = bx * w; m[o + 5] = by * w; m[o + 6] = bz * w; m[o + 7] = 0;
      m[o + 8] = dx * len; m[o + 9] = dy * len; m[o + 10] = dz * len; m[o + 11] = 0;
      m[o + 12] = px; m[o + 13] = py; m[o + 14] = pz; m[o + 15] = 1;
      const c = this.mesh.instanceColor.array;
      c[i * 3] = r; c[i * 3 + 1] = g; c[i * 3 + 2] = b;
    }
    end() {
      this.mesh.count = this.n;
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  /* ---------------- Son işlem ---------------- */
  const FS_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const FS_BRIGHT = `
    uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold, uKnee; varying vec2 vUv;
    vec3 s(vec2 o) { return min(texture2D(tSrc, vUv + o * uTexel).rgb, vec3(60.0)); }
    float w(vec3 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b))); }
    void main() {
      vec3 a = s(vec2(-1.0)), b = s(vec2(1.0, -1.0)), c = s(vec2(-1.0, 1.0)), d = s(vec2(1.0)); float wa = w(a), wb = w(b), wc = w(c), wd = w(d);
      vec3 r = max((a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd), vec3(0.0));
      float br = max(r.r, max(r.g, r.b)), sf = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee); sf = sf * sf / (4.0 * uKnee + 0.0001);
      gl_FragColor = vec4(r * max(max(sf, br - uThreshold) / max(br, 0.0001), 0.05), 1.0);
    }`;
  const FS_DOWN = `
    uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
    vec3 s(vec2 o) { return texture2D(tSrc, vUv + o * uTexel).rgb; }
    void main() { gl_FragColor = vec4((s(vec2(-1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0))) * 0.25, 1.0); }`;
  const FS_UP = `
    uniform sampler2D tSrc, tBase; uniform vec2 uTexel; uniform float uK; varying vec2 vUv;
    void main() {
      vec2 d = uTexel; vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
      s += (texture2D(tSrc, vUv + vec2(-d.x, 0.0)).rgb + texture2D(tSrc, vUv + vec2(d.x, 0.0)).rgb + texture2D(tSrc, vUv + vec2(0.0, -d.y)).rgb + texture2D(tSrc, vUv + vec2(0.0, d.y)).rgb) * 2.0;
      s += texture2D(tSrc, vUv + vec2(-d.x, -d.y)).rgb + texture2D(tSrc, vUv + vec2(d.x, -d.y)).rgb + texture2D(tSrc, vUv + vec2(-d.x, d.y)).rgb + texture2D(tSrc, vUv + vec2(d.x, d.y)).rgb;
      gl_FragColor = vec4(texture2D(tBase, vUv).rgb + s / 16.0 * uK, 1.0);
    }`;
  const DEPTH = 'uniform sampler2D tDepth; uniform vec4 uNF; float linZ(vec2 uv) { float d = texture2D(tDepth, uv).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }';
  /* Ortam kapanması: köşeler, saçak altları, araç altı */
  const FS_AO = `
    varying vec2 vUv; ${DEPTH} uniform vec2 uTexel, uTan; uniform float uN, uR;
    vec3 vp(vec2 uv) { float z = linZ(uv); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
    void main() {
      vec3 p = vp(vUv); float z = -p.z;
      if (z > 420.0) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
      vec3 l = vp(vUv - vec2(uTexel.x, 0.0)), r = vp(vUv + vec2(uTexel.x, 0.0)), b = vp(vUv - vec2(0.0, uTexel.y)), t = vp(vUv + vec2(0.0, uTexel.y));
      vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(b.z - p.z) < abs(t.z - p.z) ? p - b : t - p, n = normalize(cross(dx, dy));
      float R = uR * (1.0 + z * 0.012), px = clamp(R / (z * uTan.y * 2.0), uTexel.y * 4.0, 0.16), asp = uTan.y / uTan.x;
      float ph = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853, s = 0.0;
      for (float i = 0.0; i < uN; i += 1.0) {
        float a = i * 2.3999632 + ph, k = (i + 0.5) / uN; vec2 o = vec2(cos(a) * asp, sin(a)) * k * px;
        vec3 v = vp(vUv + o) - p; float d2 = dot(v, v), vn = dot(v, n) - 0.012 * z * 0.12 - 0.015;
        float f = max(R * R - d2, 0.0) / (R * R); s += f * f * max(vn, 0.0) / (sqrt(d2) + 0.06);
      }
      float ao = clamp(1.0 - s * 2.6 / uN, 0.0, 1.0);
      gl_FragColor = vec4(mix(ao, 1.0, smoothstep(220.0, 420.0, z)), z / 1000.0, 0.0, 1.0);
    }`;
  const FS_AOB = `
    varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel;
    void main() {
      vec2 c = texture2D(tSrc, vUv).rg; float s = c.r, w = 1.0;
      for (int i = -4; i <= 4; i++) { if (i == 0) continue; vec2 q = texture2D(tSrc, vUv + uTexel * float(i)).rg; float k = exp(-float(i * i) * 0.09) * max(0.0, 1.0 - abs(q.g - c.g) / (c.g * 0.05 + 0.0004)); s += q.r * k; w += k; }
      gl_FragColor = vec4(s / w, c.g, 0.0, 1.0);
    }`;
  /* Güneşten yayılan ışık huzmeleri */
  const FS_RAY = `
    varying vec2 vUv; uniform sampler2D tSrc, tDepth; uniform vec2 uSunP; uniform float uN, uK;
    void main() {
      vec2 d = (uSunP - vUv) * (0.92 / uN), p = vUv + d * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))); vec3 s = vec3(0.0); float w = 1.0;
      for (float i = 0.0; i < uN; i += 1.0) { float sky = step(0.99999, texture2D(tDepth, p).r); vec2 e = (p - uSunP) * vec2(1.7, 1.0); s += min(texture2D(tSrc, p).rgb, vec3(14.0)) * sky * w * exp(-dot(e, e) * 9.0); w *= 0.965; p += d; }
      gl_FragColor = vec4(s / uN * uK, 1.0);
    }`;
  /* Mercek bulanıklığı: odaktan uzaklaştıkça büyüyen ışık daireleri; öndeki keskin nesnenin rengi arkaya sızmaz */
  const FS_DOF = `
    varying vec2 vUv; uniform sampler2D tSrc, tDepth; uniform vec2 uNF, uTexel; uniform float uFoc, uAp, uMax;
    float lin(float d) { return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - (d * 2.0 - 1.0) * (uNF.y - uNF.x)); }
    float coc(float z) { return min(abs(uAp * (1.0 - uFoc / z)), 1.0) * uMax; }
    void main() {
      float zc = lin(texture2D(tDepth, vUv).r), c0 = coc(zc), w = 1.0, sk = min(1.15, uMax * uMax / 310.0), r = min(1.2, uMax * 0.09), a = 6.2831853 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))); vec3 s = min(texture2D(tSrc, vUv).rgb, vec3(7.0));
      for (int i = 0; i < 190; i++) {
        if (r > uMax) break; vec2 u = vUv + vec2(cos(a), sin(a)) * r * uTexel; float z = lin(texture2D(tDepth, u).r), c = coc(z); if (z > zc) c = min(c, c0 * 2.0);
        s += mix(s / w, min(texture2D(tSrc, u).rgb, vec3(7.0)), smoothstep(r - 1.0, r + 1.0, c)); w += 1.0; a += 2.3999632; r += sk / r;
      }
      gl_FragColor = vec4(s / w, 1.0);
    }`;
  /* Hangar ve sonuç ekranı için hızlı bulanıklık: yarım çözünürlükte toplanır, net yerler tam çözünürlükten gelir */
  const FS_DOFH = `
    varying vec2 vUv; uniform sampler2D tSrc, tDepth; uniform vec2 uNF, uTexel; uniform float uFoc, uAp, uMax;
    float lin(float d) { return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - (d * 2.0 - 1.0) * (uNF.y - uNF.x)); }
    float coc(float z) { return min(abs(uAp * (1.0 - uFoc / z)), 1.0) * uMax; }
    void main() {
      float zc = lin(texture2D(tDepth, vUv).r), c0 = coc(zc), w = 1.0, wa = 1.0, a = 6.2831853 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))), far = 0.0; vec3 s = min(texture2D(tSrc, vUv).rgb, vec3(7.0));
      for (int i = 0; i < 44; i++) {
        float r = sqrt((float(i) + 0.7) / 44.0) * uMax; vec2 u = vUv + vec2(cos(a), sin(a)) * r * uTexel; float z = lin(texture2D(tDepth, u).r), c = coc(z); if (z > zc) c = min(c, c0 * 2.0); else far = max(far, smoothstep(r - 1.5, r + 1.5, c) * step(z + 0.5, zc));
        float k = smoothstep(r - 1.5, r + 1.5, c); s += mix(s / w, min(texture2D(tSrc, u).rgb, vec3(7.0)), k); w += 1.0; a += 2.3999632;
      }
      gl_FragColor = vec4(s / w, far * wa);
    }`;
  const FS_DOFM = `
    varying vec2 vUv; uniform sampler2D tSrc, tBl, tDepth; uniform vec2 uNF, uTexel; uniform float uFoc, uAp, uMax;
    float lin(float d) { return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - (d * 2.0 - 1.0) * (uNF.y - uNF.x)); }
    void main() {
      float c = min(abs(uAp * (1.0 - uFoc / lin(texture2D(tDepth, vUv).r))), 1.0) * uMax; vec4 b = texture2D(tBl, vUv); vec3 b2 = (texture2D(tBl, vUv + uTexel * vec2(1.0, 0.6)).rgb + texture2D(tBl, vUv + uTexel * vec2(-0.6, 1.0)).rgb + texture2D(tBl, vUv + uTexel * vec2(-1.0, -0.6)).rgb + texture2D(tBl, vUv + uTexel * vec2(0.6, -1.0)).rgb + b.rgb) / 5.0;
      gl_FragColor = vec4(mix(texture2D(tSrc, vUv).rgb, b2, max(smoothstep(0.6, 2.4, c), b.a)), 1.0);
    }`;
  /* Tek noktanın derinliği (fotoğraf modunda tıklanan yere odaklanmak için) */
  const FS_PICK = `
    uniform sampler2D tDepth; uniform vec2 uNF, uAt;
    void main() { float d = texture2D(tDepth, uAt).r, z = min(2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - (d * 2.0 - 1.0) * (uNF.y - uNF.x)), 4000.0) / 4096.0; vec3 e = fract(z * vec3(1.0, 255.0, 65025.0)); gl_FragColor = vec4(e.x - e.y / 255.0, e.y - e.z / 255.0, e.z, 1.0); }`;
  /* Göz uyumu: karenin ortalama parlaklığı */
  const FS_LUM = `
    varying vec2 vUv; uniform sampler2D tSrc, tPrev; uniform float uDt, uFirst;
    void main() {
      float s = 0.0, w = 0.0;
      for (int y = 0; y < 9; y++) for (int x = 0; x < 13; x++) { vec2 u = (vec2(float(x), float(y)) + 0.5) / vec2(13.0, 9.0); float k = 1.2 - length(u - vec2(0.5, 0.45)); vec3 c = min(texture2D(tSrc, u).rgb, vec3(4.0)); s += log(dot(c, vec3(0.2126, 0.7152, 0.0722)) + 0.004) * k; w += k; }
      float t = exp(s / w), p = texture2D(tPrev, vec2(0.5)).r; float r = uFirst > 0.5 ? t : p + (t - p) * (1.0 - exp(-uDt * (t > p ? 2.6 : 1.3)));
      gl_FragColor = vec4(r, r, r, 1.0);
    }`;
  const FS_FINAL = `
    uniform sampler2D tScene, tBloom, tAO, tRay, tLum, tDirt, tDepth; uniform vec2 uTexel; uniform float uBloom, uExposure, uVignette, uSeed, uSat, uCon, uKey, uInner, uNearO; uniform vec4 uLens; uniform vec4 uVeil, uGrade; uniform vec3 uTint, uLift, uSha, uHig; uniform vec4 uVel, uOwn, uNF;
    varying vec2 vUv;
    vec3 agx(vec3 v) {
      const mat3 M = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
      v = clamp((log2(max(M * v, vec3(1e-10))) + 12.47393) / 16.499999, 0.0, 1.0);
      vec3 a = v * v, b = a * a; return 15.5 * b * a - 40.14 * b * v + 31.96 * b - 6.868 * a * v + 0.4298 * a + 0.1191 * v - 0.00232;
    }
    vec3 look(vec3 v) {
      v = pow(max(v, vec3(0.0)), vec3(uCon)); float l = dot(v, vec3(0.2126, 0.7152, 0.0722)); v = l + uSat * (v - l);
      float t = smoothstep(0.02, 0.62, l); v *= mix(uSha, mix(uHig, vec3(1.0), smoothstep(0.7, 0.98, l)), t); v = mix(v, v * v * (3.0 - 2.0 * v), uGrade.x);       // gölgeler serin, ışıklar sıcak; ortada hafif S eğrisi
      const mat3 I = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
      return clamp(I * v, 0.0, 1.0);
    }
    vec3 src(vec2 uv) { return max(texture2D(tScene, uv).rgb, vec3(0.0)); }
    float own(vec2 p) { vec2 e = (p - uOwn.xy) * uOwn.zw; e *= e; return dot(e, e); }                             // öndeki makinenin çevresi: köşeleri yuvarlak kutu
    vec3 tm(vec2 uv) { vec3 c = src(uv); return c / (1.0 + max(c.r, max(c.g, c.b))); }
    float lum(vec3 c) { return sqrt(dot(c, vec3(0.299, 0.587, 0.114))); }
    vec3 pick(vec2 uv) {
      #ifdef FAST_HD
        vec3 center=src(uv);
        vec3 contrast=fwidth(center);
        if (max(contrast.r,max(contrast.g,contrast.b))>0.18) {
          vec2 d=uTexel*0.42;
          center=mix(center,0.5*(src(uv+d)+src(uv-d)),0.33);
        }
        return center;
      #elif defined(FXAA)
        vec3 c = tm(uv), cNW = tm(uv - uTexel), cNE = tm(uv + vec2(1.0, -1.0) * uTexel), cSW = tm(uv + vec2(-1.0, 1.0) * uTexel), cSE = tm(uv + uTexel);
        float lM = lum(c), lNW = lum(cNW), lNE = lum(cNE), lSW = lum(cSW), lSE = lum(cSE), lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
        if (lMax - lMin > max(0.03, lMax * 0.1)) {
          vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE)); float red = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
          dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), vec2(-8.0), vec2(8.0)) * uTexel;
          vec3 a = 0.5 * (tm(uv - dir / 6.0) + tm(uv + dir / 6.0)), b = a * 0.5 + 0.25 * (tm(uv - dir * 0.5) + tm(uv + dir * 0.5)); float lB = lum(b); c = (lB < lMin || lB > lMax) ? a : b;
        } else c = clamp(c + (c - 0.25 * (cNW + cNE + cSW + cSE)) * uGrade.y, 0.0, 0.996);       // düz yerlerde doku keskinliği
        return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.004);
      #else
        vec3 c = tm(uv), a = tm(uv + vec2(uTexel.x, 0.0)), b = tm(uv - vec2(uTexel.x, 0.0)), d = tm(uv + vec2(0.0, uTexel.y)), e = tm(uv - vec2(0.0, uTexel.y)), lo = min(min(a, b), min(d, e)), hi = max(max(a, b), max(d, e));
        c = clamp(c + (c - 0.25 * (a + b + d + e)) * uGrade.y, min(lo, c) * 0.92, min(max(hi, c) * 1.06, vec3(0.996))); return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.004);
      #endif
    }
    void main() {
      vec2 q = vUv - 0.5, uv = vUv; float r2 = dot(q, q);
      if (uLens.w > 0.002) {                                   // kara delik: çevresindeki görüntü ona doğru sıkışır ve burulur; gölgesi ile halkası yerinde kalır
        vec2 a = vec2(uTexel.y / uTexel.x, 1.0), d = (vUv - uLens.xy) * a; float l = max(length(d), 1e-4), R = uLens.z, w = uLens.w * smoothstep(R, R * 1.7, l) * smoothstep(R * 9.0, R * 2.5, l); if (uInner > 0.5) w *= 1.0 - texture2D(tScene, vUv).a;
        float g = 1.1 * w * R * R / (l * l), co = cos(g), si = sin(g); d = vec2(co * d.x - si * d.y, si * d.x + co * d.y) * (1.0 + 2.1 * w * R * R / (l * l)); uv = uLens.xy + d / a;
      }
      vec3 c = pick(uv);
      #ifdef BLUR
        if (uVel.w > 0.0) {                                    // hız bulanıklığı: her nokta uzaklığı kadar akar; gökyüzü, uzak binalar ve öndeki makine net kalır
          vec2 dv = uVel.xy + (uv * 2.0 - 1.0) * uVel.z; float kx = min(0.4, 0.075 / (length(dv) + 1e-5)), j = fract(52.9829 * fract(dot(gl_FragCoord.xy + uSeed, vec2(0.0671, 0.00584)))); dv *= kx; vec3 s = c * 0.16; float w = 0.16;
          for (int i = 0; i < 12; i++) {
            float x = (float(i) + j) / 12.0, t = x * x; vec2 p = uv - dv * t; float z = uNF.x * uNF.y / (uNF.y - texture2D(tDepth, p).r * (uNF.y - uNF.x));
            float k = uVel.w / (z * kx) * smoothstep(0.9, 1.7, own(p)) * smoothstep(uNearO * 0.85, uNearO * 1.15, z), g = x * smoothstep(t * 0.8, t * 1.2 + 0.004, k);
            s += min(src(p), vec3(16.0)) * g; w += g;
          } c = s / w;
        }
      #endif
      #ifdef AO
        float ao = texture2D(tAO, vUv).r; if (uInner > 0.5) ao = mix(ao, 1.0, texture2D(tScene, vUv).a); float lm = dot(c, vec3(0.3, 0.6, 0.1)); c *= mix(ao, 1.0, clamp(lm * 0.35, 0.0, 0.55));
      #endif
      vec3 bl = texture2D(tBloom, vUv).rgb;
      c = c + bl * uBloom;
      #ifdef RAYS
        c += texture2D(tRay, vUv).rgb;
      #endif
      if (uVeil.a > 0.0) c = mix(c, uVeil.rgb, uVeil.a * (uInner > 0.5 ? 1.0 - texture2D(tScene, vUv).a : 1.0));       // bulutun içi (derinlik tutulmayan kademeler)
      float av = texture2D(tLum, vec2(0.5)).r, ex = uExposure * clamp(pow(uKey / max(av, 0.0008), 0.42), 0.55, 2.1);
      c *= ex * (1.0 - r2 * uVignette) * uTint;
      c = look(agx(c + uLift));
      float n = fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
      gl_FragColor = vec4(c + (n - 0.5) * (0.012 + 0.006 * (1.0 - c)), 1.0);
    }`;

  function fsMat(frag, uniforms, defines) {
    return new THREE.ShaderMaterial({ uniforms, vertexShader: FS_VERT, fragmentShader: frag, defines: defines || {}, depthTest: false, depthWrite: false, toneMapped: false });
  }
  const tx = (o) => { const u = {}; for (const k in o) u[k] = { value: o[k] }; return u; };

  /* Geçiş malzemeleri saklanır: pencere boyu ya da çözünürlük değişince gölgelendiriciler yeniden derlenmez */
  const pool = new Map();
  function pooled(name, frag, u, def) {
    const k = name + (def ? ':' + Object.keys(def).sort().join() : ''); let m = pool.get(k);
    if (!m) { m = fsMat(frag, u, def); pool.set(k, m); } else for (const n in u) m.uniforms[n].value = u[n].value;
    return m;
  }

  function disposePost() {
    if (!post) return;
    for (const r of post.rts) { if (r.depthTexture) r.depthTexture.dispose(); r.dispose(); }
    post = null;
  }

  function buildPost() {
    disposePost();
    const w = Math.max(4, bufSize.x), h = Math.max(4, bufSize.y), maxS = renderer.capabilities.maxSamples || 0, rts = [];
    const rt = (W, H, o) => { const r = new THREE.WebGLRenderTarget(Math.max(2, W | 0), Math.max(2, H | 0), Object.assign({ type: THREE.HalfFloatType, depthBuffer: false }, q.f11 ? { format: 'RGB', internalFormat: 'R11F_G11F_B10F' } : null, o || {})); rts.push(r); return r; };      // f11: piksel başına 8 yerine 4 bayt
    const needZ = q.ao > 0 || q.rays > 0;
    const rtScene = rt(w, h, { samples: Math.min(q.msaa, maxS), depthBuffer: true });
    if (needZ) { rtScene.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); rtScene.depthTexture.minFilter = rtScene.depthTexture.magFilter = THREE.NearestFilter; }
    const downs = [], ups = [];
    let dw = w >> 1, dh = h >> 1; if (!needZ) { dw >>= 1; dh >>= 1; } if (fullHD() && qName==='low') { dw >>= 1; dh >>= 1; }
    for (let i = 0; i < q.levels; i++) { downs.push(rt(dw, dh)); if (i < q.levels - 1) ups.push(rt(dw, dh)); dw >>= 1; dh >>= 1; }
    const T2 = () => new THREE.Vector2();
    const p = {
      rts, rtScene, downs, ups,
      mBright: pooled('bright', FS_BRIGHT, tx({ tSrc: null, uTexel: T2(), uThreshold: 1, uKnee: 0.7 })),
      mDown: pooled('down', FS_DOWN, tx({ tSrc: null, uTexel: T2() })), mUp: pooled('up', FS_UP, tx({ tSrc: null, tBase: null, uTexel: T2(), uK: 1 })),
      mLum: pooled('lum', FS_LUM, tx({ tSrc: null, tPrev: null, uDt: 0.016, uFirst: 1 }))
    };
    const nf = () => new THREE.Vector4(1, 1000, 0, 0), def = {};
    if(fullHD() && qName==='low') def.FAST_HD=1;
    else if (q.fxaa) def.FXAA=1;
    if (q.blur && needZ) def.BLUR = 1;
    if (q.ao > 0) {
      def.AO = 1;
      const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
      p.aoA = rt(w >> 1, h >> 1, o); p.aoB = rt(w >> 1, h >> 1, o);
      p.mAO = pooled('ao', FS_AO, tx({ tDepth: rtScene.depthTexture, uNF: nf(), uTexel: new THREE.Vector2(2 / w, 2 / h), uTan: T2(), uN: q.ao, uR: 2.1 }));
      p.mAOB = pooled('aob', FS_AOB, tx({ tSrc: null, uTexel: T2() }));
    }
    if (q.rays > 0) { def.RAYS = 1; p.ray = rt(w >> 2, h >> 2); p.mRay = pooled('ray', FS_RAY, tx({ tSrc: null, tDepth: rtScene.depthTexture, uSunP: T2(), uN: q.rays, uK: 0 })); }
    p.mFinal = pooled('final', FS_FINAL, tx({ tScene: null, tBloom: null, tAO: null, tRay: null, tLum: null, uTexel: new THREE.Vector2(1 / w, 1 / h), uBloom: 0.06, uExposure: 1, uVignette: 0.5, uSeed: 0, uSat: 1.2, uCon: 1.2, uKey: 0.3, tDepth: null, uNF: nf(), uVel: new THREE.Vector4(), uOwn: new THREE.Vector4(-9, -9, 1, 1), uNearO: 0.1, uTint: new THREE.Color(1, 1, 1), uLift: new THREE.Color(0, 0, 0), uLens: new THREE.Vector4(), uInner: 0, uVeil: new THREE.Vector4(), uGrade: new THREE.Vector4(0, 0, 0, 0), uSha: new THREE.Color(1, 1, 1), uHig: new THREE.Color(1, 1, 1) }), def);
    /* kabin çizilmeden önce görüntünün alfası sıfırlanır; böylece dış sahnenin köşe gölgesi kabin duvarına işlemez */
    p.mMask = pooled('mask', 'void main() { gl_FragColor = vec4(0.0); }', {}); Object.assign(p.mMask, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor });
    post = p; lumFirst = true;
  }

  function pass(mat, target, layer) {
    const s = soft; soft = false;                             // tam ekran geçişi atlanamaz
    fsQuad.material = mat;
    renderer.setRenderTarget(target || null, layer || 0);
    renderer.render(fsScene, fsCam); soft = s;
  }

  /* ---------------- Sokak karanlığı ----------------
     Çatı yüksekliklerinden, şehrin üstüne serilen üç boyutlu bir ızgara: her noktadan gökyüzünün ne kadarı görünüyor (R), çevre ne kadar güneş alıyor (G) */
  const AMB_F = `
    varying vec2 vUv; uniform sampler2D uH; uniform float uY; uniform vec4 uD; uniform vec3 uSun;   // uD: genişlik, derinlik (m), 1/doku
    float hAt(vec2 u) { return texture2D(uH, u).r; }
    void main() {
      float vis = 0.0, lit = 0.0, ph = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453) * 0.3926991;
      for (int a = 0; a < 16; a++) {
        float an = float(a) * 0.3926991 + ph, mx = 0.0; vec2 d = vec2(cos(an), sin(an)) / uD.xy; float t = 5.0;
        for (int i = 0; i < 12; i++) { float h = hAt(vUv + d * t) - uY; mx = max(mx, h / sqrt(h * h + t * t) * step(0.0, h)); t *= 1.42; }
        vis += (1.0 - mx) * 0.55 + (1.0 - mx * mx) * 0.45;
      }
      vec2 sd = uSun.xz / max(uSun.y, 0.08) / uD.xy;
      for (int k = 0; k < 14; k++) {
        float an = float(k) * 2.3999632, r = sqrt((float(k) + 0.5) / 14.0) * 34.0; vec2 u = vUv + vec2(cos(an), sin(an)) * r / uD.xy; float y = max(uY * 0.5, 1.0), ok = 1.0;
        if (hAt(u) > y + 1.0) y = hAt(u) + 0.5;
        for (int i = 1; i < 14; i++) { float z = float(i) * float(i) * 1.5; if (hAt(u + sd * z) > y + z) { ok = 0.0; break; } }
        lit += ok;
      }
      gl_FragColor = vec4(vis / 16.0, lit / 14.0, 0.0, 1.0);
    }`;
  function setAmbient(data, w, d, x0, z0, W, D) {
    if (hTex) hTex.dispose();
    hTex = new THREE.DataTexture(data, w, d, THREE.RedFormat, THREE.FloatType);
    hTex.minFilter = hTex.magFilter = THREE.NearestFilter; hTex.needsUpdate = true;
    if (!ambRT) {
      ambRT = new THREE.WebGL3DRenderTarget(192, 256, AMB_N); ambRT.depthBuffer = false;
      Object.assign(ambRT.texture, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      mAmb = fsMat(AMB_F, tx({ uH: null, uY: 0, uD: new THREE.Vector4(1, 1, 0, 0), uSun: sunDir }));
      shared.uAmb.value = ambRT.texture;
    }
    ambInfo = { W, D }; shared.uAmbP.value.set(x0, z0, 1 / W, 1 / D);
    mAmb.uniforms.uH.value = hTex; mAmb.uniforms.uD.value.set(W, D, 0, 0);
    for (let i = 0; i < AMB_N; i++) ambLayer(i);
    renderer.setRenderTarget(null); shared.uAmbOn.value = 1; ambNext = -1;
  }
  let ambNext = -1;
  function ambLayer(i) { const k = i / (AMB_N - 1); mAmb.uniforms.uY.value = k * k * AMB_TOP + (i === 0 ? 0.6 : 0); pass(mAmb, ambRT, i); }
  function redoAmbient() { if (!hTex) return; hTex.needsUpdate = true; for (let i = 0; i < AMB_N; i++) ambLayer(i); renderer.setRenderTarget(null); }
  function refreshAmbient() { if (hTex && ambNext < 0) { hTex.needsUpdate = true; ambNext = 0; } }     // yıkım ya da güneşin hareketi: katmanlar kareler boyunca yenilenir

  /* ---------------- Toplu derleme ----------------
     İlk açılışta her çizim önce "kuru" yapılır: gölgelendirici derlemeye verilir ama sonucu beklenmez. Tarayıcı hepsini aynı anda
     derler; bitince dokular gerçekten pişirilir ve oyun başlar. Sırayla derlemeye göre açılış kat kat kısalır.
     Oyun sürerken (soft) ilk kez görünen bir malzeme de beklenmez: derlenene kadar o nesne çizilmez, birkaç kare sonra belirir; kare donmaz */
  /* Aynı malzeme hem tekil hem çoğaltılmış nesnede kullanılınca three her geçişte gölgelendiriciyi yeniden seçer (kare başına onlarca kez, bol çöple).
     Çoğaltılmış nesneler malzemenin ikiziyle çizilir: bütün özellikleri asıl malzemeden okunur, yalnızca kimliği ayrıdır */
  let twinId = 1e7;
  function twin(m, o) { const c = o.instanceColor !== null; let t = c ? m._twC : m._tw; if (!t) {      // örnek rengi taşıyanlar ayrı ikiz ister
    t = Object.create(m); Object.defineProperty(t, 'id', { value: twinId++ }); Object.defineProperty(t, '_listeners', { value: undefined, writable: true }); if (c) m._twC = t; else m._tw = t; m.addEventListener('dispose', () => t.dispatchEvent({ type: 'dispose' })); } return t; }
  let dry = false, canDry = false, soft = false, missed = 0; const DRY = {}, later = [], DONE = 0x91B1;             // DONE: COMPLETION_STATUS_KHR
  function dryInit() {
    const gl = renderer.getContext(), draw0 = renderer.renderBufferDirect, log = gl.getProgramInfoLog; if (typeof draw0 !== 'function') return; const draw = (a, b, c, d, e, f) => draw0(a, b, c, e.isInstancedMesh ? twin(d, e) : d, e, f); renderer.renderBufferDirect = draw; if (!gl.getExtension('KHR_parallel_shader_compile')) return;
    renderer.renderBufferDirect = (a, b, c, d, e, f) => { if (!dry && e.isInstancedMesh && e.count === 0) return;      // hiç örneği yokken hazırlığı da boşuna
      if (!dry && !soft) { draw(a, b, c, d, e, f); return; } try { draw(a, b, c, d, e, f); } catch (x) { if (x !== DRY) throw x; missed++; } };
    gl.getProgramInfoLog = (p) => { if (dry || (soft && !gl.getProgramParameter(p, DONE))) throw DRY; return log.call(gl, p); };                                     // three ilk kullanımda önce buraya bakar: beklemeden çık
    dry = canDry = true;
  }
  /* Bütün derlemeler bitene kadar sayfayı kilitlemeden bekler. cb(biten, toplam) */
  async function settle(cb) {
    renderer.getContext().flush(); const t0 = performance.now(), L = renderer.info.programs;
    for (;;) { let n = 0; for (const p of L) if (p.isReady()) n++; if (cb) cb(n, L.length); if (n >= L.length || performance.now() - t0 > 45000) return; await new Promise(r => setTimeout(r, 40)); }
  }
  /* Malzemenin gölgelendiricisi derlendi mi (parçalı nesnelerin eksik görünmemesi için) */
  function ready(m) { if (!canDry) return true; const p = renderer.properties.get(m).currentProgram; return !!p && p.isReady(); }
  function setDry(v) { if (v === dry || (v && !canDry)) return; dry = v; if (!v) { lumFirst = true; shadowTick = 0; mirN = 0; sun.shadow.needsUpdate = sunFar.shadow.needsUpdate = true; } }
  /* Beklenmesi gereken çizim (bir kez pişirilip saklanan görüntüler) */
  function firm(fn) { const s = soft; soft = false; try { return fn(); } finally { soft = s; } }
  /* Bir sahnedeki her şeyin, gizli duranların da, derlemesini başlatır; beklemez ve ekrana bir şey çizmez */
  function kick(sc, cam, target) {
    if (!canDry) return; const vis = [], cul = [], d = dry, sh = renderer.shadowMap.autoUpdate, ac = renderer.autoClear;
    sc.traverse(o => { if (o.isLight) return; if (!o.visible) { vis.push(o); o.visible = true; } if (o.frustumCulled) { cul.push(o); o.frustumCulled = false; } });
    dry = true; try { renderer.setRenderTarget(target === undefined ? post.rtScene : target); renderer.render(sc, cam || camera); if (inner && sc === inner.scene) pass(post.mMask, post.rtScene); } catch (e) { console.error(e); }
    dry = d; renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = sh; renderer.autoClear = ac; for (const o of vis) o.visible = false; for (const o of cul) o.frustumCulled = true; shadowTick = 0; sun.shadow.needsUpdate = sunFar.shadow.needsUpdate = true;
  }
  /* Sahnedeki her şeyi, gizli duranları da, bir kez gerçekten çizer: sürücünün ilk çizimde hazırladıkları ve dokular yükleme ekranında hazır olur */
  function prime() {
    const vis = [], cul = [], cnt = [], s = soft; soft = false; const none = (o, k, v) => { cnt.push([o, k, o[k]]); o[k] = v; };
    const open = (sc) => sc.traverse(o => { if (o.isLight) return; if (!o.visible) { vis.push(o); o.visible = true; } if (o.frustumCulled) { cul.push(o); o.frustumCulled = false; } if (o.isInstancedMesh && !o.count) none(o, 'count', 1); const g = o.geometry; if (g && g.isInstancedBufferGeometry && !g.instanceCount) none(g, 'instanceCount', 1); if (g && g.drawRange && !g.drawRange.count) none(g.drawRange, 'count', 3); });
    const ro = reflOn, ib = inner; mv.warm = true; try {
      open(scene); if (inner) open(inner.scene); Clouds.update(0.016, 'play', City.sectorIdx); reflOn = true;
      for (let k = 0; k < 2; k++) { shadowTick = 0; updateSun(focusX, focusZ); if (k && inner) { inner.camera.position.copy(camera.position); inner.camera.quaternion.copy(camera.quaternion); inner.camera.updateMatrixWorld(); } const on = inner && inner.on; if (inner) inner.on = k === 1; render(0); if (inner) inner.on = on; }
      renderer.getContext().flush();
    } catch (e) { console.error(e); }
    soft = s; reflOn = ro; inner = ib; mv.warm = false; for (const o of vis) o.visible = false; for (const o of cul) o.frustumCulled = true; for (const c of cnt) c[0][c[1]] = c[2]; renderer.setRenderTarget(null); shadowTick = 0; sun.shadow.needsUpdate = sunFar.shadow.needsUpdate = true;
  }
  function sweep() { for (const m of later) m.dispose(); later.length = 0; }
  /* Tek kullanımlık pişirme malzemesi: kuru çalışmada gerçek pişirmeye kadar saklanır ki derlemesi boşa gitmesin */
  function drop(m) { if (dry) later.push(m); else m.dispose(); }
  function gpuName() { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String((e && gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || ''); }

  /* ---------------- Kurulum ---------------- */
  function init(canvas) {
    patchChunks(); if (Gfx.small) for (const k in SMALL) Object.assign(QUALITY[k], SMALL[k]);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    if (!renderer.capabilities.isWebGL2) throw new Error('WebGL2 yok');
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 1);
    /* Her gölge haritası kendi nesne listesiyle çizilir: küçük ayrıntılar geniş haritaya girmez, serpme örnekleri güneş penceresine göre toplanır */
    const sm = renderer.shadowMap, smr = sm.render;
    sm.render = (ls, sc, cam) => {
      for (const l of ls) {
        const h = l.shadow; if (!h || (!h.autoUpdate && !h.needsUpdate)) continue; const far = l === sunFar, t = l.target.position;
        if (far !== farMode) { farMode = far; for (const m of nearOnly) m.castShadow = !far || (q.local && !m.userData.det); }
        Scatter.shadowPass(far, t.x, t.z, (far ? SHADOW_FAR : nearHalf) / Math.max(0.35, sunDir.y), Math.min(6, 1 / Math.max(0.12, sunDir.y)));
        /* Orta ve düşük kalitede ayrıntılı modellerin yerine sade birer kalıp gölge düşürür */
        for (const p of proxies) { const s = p.userData.src; s.castShadow = !far && !lite; p.count = s.count; p.visible = lite && !far && s.visible && s.count > 0; }
        smr.call(sm, [l], sc, cam); Scatter.shadowEnd(); for (const p of proxies) p.visible = false;
      }
    };
    renderer.info.autoReset = false; dryInit();

    scene = new THREE.Scene();
    /* Gizli makinelerin yüzlerce parçası her karede yeniden hesaplanmasın */
    scene.updateMatrixWorld = function (force) { const L = this.children; for (let i = 0; i < L.length; i++) { const o = L[i]; if (force || o.visible || o.isLight || o.isCamera) o.updateMatrixWorld(force); } };
    scene.fog = new THREE.Fog(0xbcd4e6, 600, 8000);
    camera = new THREE.PerspectiveCamera(62, 1, 0.6, 14000);
    scene.add(camera);

    fsScene = new THREE.Scene(); fsScene.matrixAutoUpdate = false;
    fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    fsQuad.frustumCulled = false; fsScene.add(fsQuad);

    const big = renderer.capabilities.maxTextureSize >= 8192 && Save.opt.quality !== 'low' && !Gfx.small;
    Sky.init(renderer, pass, scene, big);
    shared.uSkyEnv.value = Sky.env; shared.uCityEnv.value = Sky.env; shared.uIrr.value = Sky.irr;
    lumA = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); lumB = lumA.clone();
    bakeCloudShadow();

    const mkSun = () => {
      const s = new THREE.DirectionalLight(0xffffff, 1);
      s.castShadow = true; s.shadow.autoUpdate = false; s.shadow.camera.near = 20; s.shadow.camera.far = 3000;
      scene.add(s); scene.add(s.target); return s;
    };
    sun = mkSun(); sunFar = mkSun(); sunFar.intensity = 0;
    const sc = sunFar.shadow.camera; sc.left = sc.bottom = -SHADOW_FAR; sc.right = sc.top = SHADOW_FAR;
    sunFar.shadow.bias = -0.0005; sunFar.shadow.normalBias = 0.9;

    for (let i = 0; i < 2; i++) flashes.push({ x: 0, y: 0, z: 0, t: 1, dur: 1, power: 0, color: new THREE.Color(1, 0.7, 0.45) });
    fire = new Particles(9000, true); smoke = new Particles(6000, false);
    scene.add(smoke.points); scene.add(fire.points);

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (typeof Game !== 'undefined' && Game.onContextLost) Game.onContextLost(); });
    setQuality(Save.opt.quality === 'auto' ? 'high' : Save.opt.quality);
  }

  /* Bulut gölgesi: yere düşen iri, yumuşak lekeler (döşenebilir) */
  let cloudShRT = null;
  function bakeCloudShadow() {
    const rt = cloudShRT = cloudShRT || new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const m = fsMat('varying vec2 vUv; precision highp sampler3D; uniform sampler3D uN3; void main() { float a = texture(uN3, vec3(vUv, 0.31)).a, b = texture(uN3, vec3(vUv * 2.0, 0.7)).r, c = texture(uN3, vec3(vUv * 5.0, 0.2)).r; gl_FragColor = vec4(vec3(smoothstep(0.47, 0.66, a * 0.62 + b * 0.28 + c * 0.1)), 1.0); }', tx({ uN3: Sky.noise }));
    pass(m, rt); drop(m); renderer.setRenderTarget(null);
    shared.uCloudT.value = rt.texture;
  }

  function setQuality(name, s) {
    qName = QUALITY[name] ? name : 'high'; q = QUALITY[qName];
    if (s !== undefined) scale = clamp(s, 0.4, 1);
    const size = (l, n) => { if (l.shadow.mapSize.x !== n) { l.shadow.mapSize.set(n, n); if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } } };
    size(sun, q.near); size(sunFar, q.shadow);
    shared.uShP.value.set(q.taps, 0.0008, q.pcss, 0.02);
    if (reflRT) { reflRT.dispose(); reflRT = null; } if (!q.refl) { shared.uReflOn.value = 0; shared.uRefl.value = null; } if (!q.mir) dropMir();
    const lt = !q.local, md = lt && !!q.shop && !plain; if (lt !== lite || md !== mid) { lite = lt; mid = md; for (const m of allMats) m.needsUpdate = true; }
    aniso = Math.min(q.aniso, renderer.capabilities.getMaxAnisotropy()); if (typeof City !== 'undefined' && City.group) { City.quality(); setAniso(aniso); }
    shadowTick = 0; resize(true);
  }
  /* Eğik yüzeylerde doku keskinliği: zayıf ekran kartında örnek sayısı düşürülür */
  function setAniso(n) {
    const gl = renderer.getContext(), ex = renderer.extensions.get('EXT_texture_filter_anisotropic'); if (!ex) return; const seen = new Set();
    const one = (t) => { if (!t || seen.has(t) || !(t.anisotropy > 1 || t.userData.an)) return; seen.add(t); t.userData.an = 1; t.anisotropy = n; const p = renderer.properties.get(t).__webglTexture; if (!p) return; const k = t.isDataArrayTexture || (t.image && t.image.depth > 1) ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D; renderer.state.bindTexture(k, p); gl.texParameterf(k, ex.TEXTURE_MAX_ANISOTROPY_EXT, n); };
    for (const m of allMats) { one(m.map); one(m.emissiveMap); } if (typeof Mats !== 'undefined' && Mats.U.uMatA.value) { one(Mats.U.uMatA.value); if (Mats.U.uMatN.value) one(Mats.U.uMatN.value); one(Mats.signs); } if (typeof Tex !== 'undefined' && Tex.t) for (const k in Tex.t) if (Tex.t[k] && Tex.t[k].isTexture) one(Tex.t[k]);
  }
  function setScale(s) { scale = clamp(s, 0.4, 1); resize(true); }
  function tune(o) { Object.assign(QUALITY[qName], o); setQuality(qName); }

  const resolution = document.getElementById('resolutionMode');
  try { if (localStorage.getItem('alcak.res') === 'auto') resolution.value='auto'; } catch (_) {}
  resolution.addEventListener('change',()=>{
    try { localStorage.setItem('alcak.res',resolution.value); } catch (_) {}
    if(renderer) Game.applyQuality();
  });
  const fullHD = () => resolution.value==='full';
  function resize(force) {
    const c = renderer.domElement, w = Math.max(2, c.clientWidth | 0), h = Math.max(2, c.clientHeight | 0), dpr = window.devicePixelRatio || 1;
    let pr = Math.min(dpr, q.pr) * scale; pr = Math.min(pr, Math.sqrt(q.px * 1e6 / (w * h))); pr = Math.round(pr * 100) / 100;
    if(fullHD()){
      // Kısa kenar 1080. Aşırı geniş pencerelerde bellek kullanımını sınırla.
      pr = Math.min(1080/Math.min(w,h),2560/Math.max(w,h),renderer.capabilities.maxTextureSize/Math.max(w,h))+1e-9;
    }
    const cur = renderer.getSize(_sz);
    if (!force && cur.x === w && cur.y === h && renderer.getPixelRatio() === pr) return;
    renderer.setDrawingBufferSize(w,h,pr); renderer.getDrawingBufferSize(bufSize);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (reflRT) { reflRT.dispose(); reflRT = null; }
    buildPost();
  }

  /* ---------------- Gökyüzü ayarı ---------------- */
  /* Ön ayar + saat/hava değişiklikleri. o verilirse ön ayarın üstüne yazar; canlı=true ise oyun sürerken parça parça */
  let nextSky = null;
  function applySky(name, o, live, fog) {
    const base = SKY[name] || SKY.day;
    const p = Object.assign({}, base, o || {});
    if (live) { if (!Sky.rebake(p, fog)) return false; nextSky = { p, done: typeof live === 'function' ? live : null }; return true; }      // ışıklar, yeni göğün ilk hâli pişince değişir (render)
    nextSky = null; Sky.bake(p, fog); preset = p; syncSky(); shadowTick = 0;
    return true;
  }
  function syncSky() {
    const p = preset, s = Sky.st;
    sun.color.copy(s.sun); sun.intensity = 1; { const a = p.amb || [1, 1]; shared.uAmbK.value.set(a[0], a[1]); } shared.uBounce.value.copy(s.bounce).multiplyScalar(Math.PI);
    shared.uNight.value = p.windowGlow > 0 ? clamp(p.night === undefined ? 1 : p.night, 0, 1) : 0; shared.uWet.value = p.wet || 0; shared.uLampG.value = p.lampGlow || 0;
    shared.uFogP.value.x = s.fogDensity; shared.uFogP.value.y = p.fogFall || 0.0021;
    shared.uCloudP.value.w = p.cloudShadow === undefined ? 0.72 * smoothstep(0.2, 0.5, p.cover) * (1 - smoothstep(0.62, 0.9, p.cover)) * (1 - s.night) : p.cloudShadow;
    scene.fog.color.copy(Sky.fogC);
    const k = s.fogDensity, near = 0.12 / k, far = 2.2 / k; p.fogNear = near; p.fogFar = far;
    const day = 1 - s.night, li = clamp((s.sun.r + s.sun.g + s.sun.b) / 3 * 0.28 * Math.max(0.25, sunDir.y + 0.25) + 0.22 * day, 0.03, 1.1);
    for (const ps of [fire, smoke]) { ps.mat.uniforms.uFogColor.value.copy(Sky.fogC); ps.mat.uniforms.uFogNear.value = near; ps.mat.uniforms.uFogFar.value = far; }
    const mx = Math.max(s.sun.r, s.sun.g, s.sun.b, 0.001); smoke.mat.uniforms.uLight.value.setRGB(lerp(1, s.sun.r / mx, 0.5) * li, lerp(1, s.sun.g / mx, 0.5) * li, lerp(1, s.sun.b / mx, 0.5) * li);
  }

  /* ---------------- Gölge ---------------- */
  const _lx = new THREE.Vector3(), _ly = new THREE.Vector3(), _f = new THREE.Vector3(), _f2 = new THREE.Vector3();
  function aimSun(l, x, y, z, half) {
    const texel = (2 * half) / l.shadow.mapSize.x;
    _lx.crossVectors(Y_UP, sunDir).normalize(); _ly.crossVectors(sunDir, _lx).normalize();
    _f.set(x, y, z);
    const a = Math.round(_f.dot(_lx) / texel) * texel, b = Math.round(_f.dot(_ly) / texel) * texel, c = _f.dot(sunDir);
    _f.set(0, 0, 0).addScaledVector(_lx, a).addScaledVector(_ly, b).addScaledVector(sunDir, c);
    l.target.position.copy(_f); l.position.copy(_f).addScaledVector(sunDir, 1500);
    l.target.updateMatrixWorld(); l.updateMatrixWorld(); l.shadow.needsUpdate = true;
  }
  /* fx, fz: bakılan yer; o: { half: yakın haritanın yarı genişliği, nx, ny, nz: yakın haritanın ortası } */
  function updateSun(fx, fz, o) {
    focusX = fx; focusZ = fz;
    const half = (o && o.half) || 90, sc = sun.shadow.camera;
    if (sc.right !== half) {
      sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); nearHalf = half;
      const texel = 2 * half / sun.shadow.mapSize.x;
      sun.shadow.bias = -0.00012 - texel * 0.0011; sun.shadow.normalBias = 0.02 + texel * 1.6;
    }
    const range = sc.far - sc.near;                          // yarı gölge: engel–yüzey uzaklığı × güneşin açısal çapı
    shared.uShQ.value.x = range * 0.0105 / (2 * half); shared.uShP.value.y = Math.max(0.8 / sun.shadow.mapSize.x, 0.018 / half); shared.uShP.value.w = Math.min(0.03, 1.5 / half);
    // Hareketli yakın gölgeleri düşük kademede iki karede bir güncelle.
    if (!fullHD() || qName!=='low' || !Gfx.eco || shadowTick%2===0 || !sun.shadow.map)
      aimSun(sun, o && o.nx !== undefined ? o.nx : fx, (o && o.ny) || 0, o && o.nz !== undefined ? o.nz : fz, half);
    /* geniş harita yalnızca bakılan yer belirgin değişince ya da içinde hareketli dev bir şey varken yenilenir */
    const n = ++shadowTick, mv = (fx - farX) * (fx - farX) + (fz - farZ) * (fz - farZ), big = (typeof Wreck !== 'undefined' && !!Wreck.busy) || (typeof Colossus !== 'undefined' && Colossus.S.on) || (typeof World !== 'undefined' && !!World.boss);
    if (n === 1 || mv > 2300 || n - farT >= (big ? q.every : 120)) { farX = fx; farZ = fz; farT = n; aimSun(sunFar, fx, 0, fz, SHADOW_FAR); }
  }

  function flash(x, y, z, power, dur, hex) {
    let best = flashes[0];
    for (const f of flashes) if (f.dur - f.t < best.dur - best.t) best = f;
    best.x = x; best.y = y; best.z = z; best.color.set(hex || 0xffb070); best.t = 0; best.dur = dur; best.power = power;
  }
  let floods = null;
  function flood(list) { floods = list; }
  /* Araç farı: konum ve yön (dünya), güç (0 = kapalı) */
  const head = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: -1, k: 0 };
  function headlight(x, y, z, dx, dy, dz, k) { head.x = x; head.y = y; head.z = z; head.dx = dx; head.dy = dy; head.dz = dz; head.k = k; }
  function tick(dt) { time += dt; for (const f of flashes) if (f.t < f.dur) f.t += dt; }

  /* ---------------- Yansımalar ---------------- */
  /* Şehrin içinden bir kez çekilen küp: cam cephelerde karşı binalar görünür */
  function captureCity(x, y, z) {
    cap = null;
    if (!cityRT) cityRT = new THREE.WebGLCubeRenderTarget(Gfx.small ? 128 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const c = new THREE.CubeCamera(1, 6000, cityRT);
    shared.uCityEnv.value = Sky.env;      // yazılan küp aynı anda okunmasın
    const rf = shared.uReflOn.value; shared.uReflOn.value = 0; fire.points.visible = smoke.points.visible = false;
    c.position.set(x, y, z); updateSun(x, z); sunFar.shadow.needsUpdate = true; const vc = new THREE.PerspectiveCamera(90, 1, 1, 6000); vc.position.set(x, y, z); vc.updateMatrixWorld(); Scatter.update(vc, true); firm(() => c.update(renderer, scene));
    fire.points.visible = smoke.points.visible = true; shared.uReflOn.value = rf; shared.uCityEnv.value = cityRT.texture; cityReady = true;
    renderer.setRenderTarget(null); shadowTick = 0;
  }
  /* Oyun sürerken (hava değişince) aynı küp, yüzleri karelere dağıtılarak ikinci bir hedefe çekilir; bitince ikisi yer değiştirir */
  let cap = null, cityRT2 = null;
  function recaptureCity(x, y, z) {
    if (!cityReady) { captureCity(x, y, z); return; }
    if (!cityRT2) cityRT2 = new THREE.WebGLCubeRenderTarget(Gfx.small ? 128 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const c = new THREE.CubeCamera(1, 6000, cityRT2); c.coordinateSystem = renderer.coordinateSystem; c.updateCoordinateSystem(); c.position.set(x, y, z); c.updateMatrixWorld(true); cap = { c, n: 0 };
  }
  function capStep() {
    if (cap.n++ & 1) return; const f = cap.n >> 1, old = shared.uCityEnv.value; shared.uCityEnv.value = Sky.env;
    const sv = sun.shadow.needsUpdate, sf = sunFar.shadow.needsUpdate, fo = shared.uFlashOn.value, hw = shared.uHeadP.value.w, rf = shared.uReflOn.value; sun.shadow.needsUpdate = sunFar.shadow.needsUpdate = false; shared.uFlashOn.value = 0; shared.uHeadP.value.w = 0; shared.uReflOn.value = 0; fire.points.visible = smoke.points.visible = false; const hv = hideRefl.map(m => m.visible); for (const m of hideRefl) m.visible = false; Scatter.around(true);
    cityRT2.texture.generateMipmaps = f === 5; renderer.setRenderTarget(cityRT2, f); renderer.render(scene, cap.c.children[f]); cityRT2.texture.generateMipmaps = true; renderer.setRenderTarget(null);
    Scatter.around(false); hideRefl.forEach((m, i) => { m.visible = hv[i]; }); fire.points.visible = smoke.points.visible = true; sun.shadow.needsUpdate = sv; sunFar.shadow.needsUpdate = sf; shared.uFlashOn.value = fo; shared.uHeadP.value.w = hw; shared.uReflOn.value = rf; shared.uCityEnv.value = old;
    if (f === 5) { const t = cityRT; cityRT = cityRT2; cityRT2 = t; cap = null; shared.uCityEnv.value = cityRT.texture; }
  }
  /* Düzlem yansıması: sahne, su yüzeyine göre aynalanmış kameradan küçük çözünürlükte bir kez daha çizilir */
  const _pl = new THREE.Plane(), _cp = new THREE.Vector4(), _qv = new THREE.Vector4(), hideRefl = [];
  function renderRefl() {
    if (!reflCam) reflCam = new THREE.PerspectiveCamera();
    if (!reflRT) reflRT = new THREE.WebGLRenderTarget(Math.max(8, bufSize.x * q.refl | 0), Math.max(8, bufSize.y * q.refl | 0), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const c = reflCam, y = reflY;
    camera.updateMatrixWorld();
    c.fov = camera.fov; c.aspect = camera.aspect; c.near = camera.near; c.far = camera.far; c.updateProjectionMatrix();
    /* aynalama: konum ve yön vektörleri düzlemde yansıtılır; el yönü korunsun diye sağ vektör ters çevrilmez, görüntü yatayda aynalanır */
    const e = camera.matrixWorld.elements;
    c.position.set(e[12], 2 * y - e[13], e[14]);
    _f.set(-e[8], e[9], -e[10]).add(c.position); _f2.set(-e[4], e[5], -e[6]);
    c.up.set(e[4], -e[5], e[6]); c.lookAt(_f); c.updateMatrixWorld();
    shared.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    /* suyun altında kalanları kes: eğik yakın düzlem */
    _pl.normal.set(0, 1, 0); _pl.constant = -(y - 0.05); _pl.applyMatrix4(c.matrixWorldInverse);
    _cp.set(_pl.normal.x, _pl.normal.y, _pl.normal.z, _pl.constant);
    const pm = c.projectionMatrix.elements;
    _qv.set((Math.sign(_cp.x) + pm[8]) / pm[0], (Math.sign(_cp.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]);
    _cp.multiplyScalar(2 / _cp.dot(_qv));
    pm[2] = _cp.x; pm[6] = _cp.y; pm[10] = _cp.z + 1; pm[14] = _cp.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    for (const m of hideRefl) m.visible = false;
    shared.uReflOn.value = 0; shared.uRefl.value = null;
    const sv = sun.shadow.needsUpdate, sf = sunFar.shadow.needsUpdate; sun.shadow.needsUpdate = sunFar.shadow.needsUpdate = false;
    renderer.setRenderTarget(reflRT); renderer.render(scene, c);
    sun.shadow.needsUpdate = sv; sunFar.shadow.needsUpdate = sf;
    for (const m of hideRefl) m.visible = true;
    shared.uRefl.value = reflRT.texture; shared.uReflOn.value = 1; shared.uReflY.value = reflY;
    renderer.setRenderTarget(null);
  }

  /* ---------------- Kare ---------------- */
  /* Hız bulanıklığı kameranın kendi hızından çıkar: uzaklar net kalır, yakındaki yol ve direkler akar. Kameranın önünde duran makine maskelenir.
     EXT: makinenin yarı eni, yarı boyu, yarı uzunluğu; burun kamerasında gövdenin bittiği uzaklık (m) */
  const EXT = [[5.9, 2.2, 8.4, 4], [1.25, 0.85, 2.4, 2.7], [2, 1.6, 4.4, 7], [2, 2.1, 3.7, 5], [2.4, 2.8, 7.6, 9], [3, 2.6, 9, 10], [3.8, 5.6, 2.8, 5], [7.5, 3, 10, 8], [5.4, 2.2, 5.4, 4], [6.4, 2.4, 7, 5], [3.2, 6.3, 2.4, 5], [0.85, 1.1, 0.85, 0.6], [0.95, 1.15, 0.95, 0.6]];
  const mv = { p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector4(), own: new THREE.Vector4(-9, -9, 1, 1), near: 0.1, warm: false }, _mv = new THREE.Vector3();
  function motion(dt) {
    const c = camera.position, P = typeof Player !== 'undefined' ? Player : null; _mv.copy(c).sub(mv.p); mv.p.copy(c); mv.vel.w = 0; if (mv.warm) { mv.vel.set(0.001, 0.001, 0.01, 1); return; }
    if (dt > 1e-4) { _mv.multiplyScalar(1 / dt); if (_mv.lengthSq() < 4e5) mv.v.lerp(_mv, 1 - Math.exp(-16 * dt)); }
    if (P && P.alive) mv.v.clampLength(0, P.speed * 1.1 + 5); const T = 0.0075 * (1 + fx.blur + (P && P.boosting ? 0.3 : 0)), sp = mv.v.length() * T; if (Save.opt.blur === false || fx.dof > 0.01 || (inner && inner.on) || sp < 0.04) return;
    const e = camera.projectionMatrix.elements, f = camera.matrixWorld.elements; _mv.copy(mv.v).applyQuaternion(mv.q.copy(camera.quaternion).invert()).multiplyScalar(0.5 * T); mv.vel.set(-e[0] * _mv.x, -e[5] * _mv.y, -_mv.z, smoothstep(0.04, 0.14, sp)); mv.own.set(-9, -9, 1, 1); mv.near = 0.1;
    if (!P || !P.alive) return; const x = EXT[P.form] || EXT[0]; if (P.cam === 2) { mv.near = x[3]; return; }
    const l = Math.hypot(P.fx, P.fz) || 1, sx = P.fx / l, sz = P.fz / l, ro = P.form && P.form < 7 ? 0 : (P.rollDeg || 0) * DEG, cr = Math.abs(Math.cos(ro)), sr = Math.abs(Math.sin(ro)), w = x[0] * cr + x[1] * sr, h = x[1] * cr + x[0] * sr, tail = P.boosting ? 1.7 : 0.25; let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (let i = 0; i < 8; i++) { const a = i & 1 ? x[2] : -x[2] - tail, b = i & 2 ? w : -w; _mv.set(P.x + sx * a - sz * b, P.y + (P.fy || 0) * a + (i & 4 ? h : -h), P.z + sz * a + sx * b).applyMatrix4(camera.matrixWorldInverse); const z = Math.max(0.6, -_mv.z), u = _mv.x * e[0] / z, v = _mv.y * e[5] / z; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
    mv.own.set((x0 + x1) * 0.25 + 0.5, (y0 + y1) * 0.25 + 0.5, 4 / Math.max(0.02, x1 - x0), 4 / Math.max(0.02, y1 - y0));
  }
  const fx = { blur: 0, exposure: 1, dim: 1, lens: null, tint: null, dof: 0, focus: 20, fine: false, veil: 0, veilC: new THREE.Color(1, 1, 1) };
  /* Dikiz aynaları: arkaya bakan küçük bir görüntü, birkaç karede bir çizilir. Aynalar görüntünün farklı parçalarını gösterir */
  let mirCam = null, mirRT = null, mirN = 0; const mir = { on: false, x: 0, y: 0, z: 0, q: new THREE.Quaternion(), hide: [], mats: [] };
  function mirrorMat() { const m = new THREE.MeshBasicMaterial({ color: 0xb9c0c4, fog: false, toneMapped: false });
    m.onBeforeCompile = (sh) => {                                           // canlı ayna kapalıyken (orta ve düşük kalite) şehrin hazır çevre görüntüsü yansır
      sh.uniforms.uCityEnv = shared.uCityEnv; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMw, vMn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMw = (modelMatrix * vec4(position, 1.0)).xyz; vMn = mat3(modelMatrix) * normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMw, vMn; uniform samplerCube uCityEnv;').replace('#include <map_fragment>', '#include <map_fragment>\n#ifndef USE_MAP\ndiffuseColor.rgb *= textureLod(uCityEnv, reflect(normalize(vMw - cameraPosition), normalize(vMn)), 1.2).rgb;\n#endif');
    }; m.customProgramCacheKey = () => 'ayna'; if (mirRT) { m.map = mirRT.texture; m.color.set(0xd4d8da); } mir.mats.push(m); return m; }
  /* u0..u1, v0..v1: görüntünün aynaya düşen bölümü (yatayda ters çevrilir) */
  function mirrorUV(geo, u0, u1, v0, v1) { const a = geo.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, 1 - lerp(u0, u1, a.getX(i)), lerp(v0, v1, a.getY(i))); return geo; }
  function renderMir() {
    if (!mirRT) { mirRT = new THREE.WebGLRenderTarget(1024, 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }); mirCam = new THREE.PerspectiveCamera(28, 4, 0.25, 1500); for (const m of mir.mats) { m.map = mirRT.texture; m.color.set(0xd4d8da); m.needsUpdate = true; } }
    mirCam.position.set(mir.x, mir.y, mir.z); mirCam.quaternion.copy(mir.q); mirCam.updateMatrixWorld(); Scatter.update(mirCam);
    const vis = mir.hide.map(o => o.visible); for (const o of mir.hide) o.visible = false; for (const m of hideRefl) m.visible = false;
    const sv = sun.shadow.needsUpdate, sf = sunFar.shadow.needsUpdate, fo = shared.uFlashOn.value, hw = shared.uHeadP.value.w, ro = shared.uReflOn.value; sun.shadow.needsUpdate = sunFar.shadow.needsUpdate = false; shared.uFlashOn.value = 0; shared.uHeadP.value.w = 0; shared.uReflOn.value = 0;
    renderer.setRenderTarget(mirRT); renderer.render(scene, mirCam); renderer.setRenderTarget(null);
    sun.shadow.needsUpdate = sv; sunFar.shadow.needsUpdate = sf; shared.uFlashOn.value = fo; shared.uHeadP.value.w = hw; shared.uReflOn.value = ro; for (const m of hideRefl) m.visible = true; mir.hide.forEach((o, i) => { o.visible = vis[i]; });
  }
  function dropMir() { if (!mirRT) return; mirRT.dispose(); mirRT = null; for (const m of mir.mats) { m.map = null; m.color.set(0xb9c0c4); m.needsUpdate = true; } }

  function render(rawDt) {
    wall += rawDt; renderer.info.reset();
    if (Sky.update(rawDt, wall) && nextSky) { const n = nextSky; nextSky = null; preset = n.p; syncSky(); shadowTick = 0; refreshAmbient(); if (n.done) n.done(); }
    if (cap && rawDt > 0) capStep();
    if (ambNext >= 0) { ambLayer(ambNext++); renderer.setRenderTarget(null); if (ambNext >= AMB_N) ambNext = -1; }
    shared.uTimeG.value = wall; shared.uCloudP.value.y = wall * 0.0009; shared.uCloudP.value.z = wall * 0.0005;
    Sky.dome.position.copy(camera.position);
    const sc = bufSize.y / (2 * Math.tan(camera.fov * DEG / 2));
    uSunV.value.copy(sunDir).transformDirection(camera.matrixWorldInverse); if (shared.uUnder.value.w > 0) uPlane.value.set(-1e4, -1e4); else uPlane.value.set(0, WATER_Y); fire.sync(sc); smoke.sync(sc);
    for (const m of dotMats) { m.uniforms.uTime.value = wall; m.uniforms.uScale.value = sc; m.uniforms.uFogNear.value = preset.fogNear; m.uniforms.uFogFar.value = preset.fogFar; }
    if (mir.on && q.mir) { if (mirN++ % q.mir === 0) renderMir(); mir.on = false; } else mirN = 0;
    scene.updateMatrixWorld(); Scatter.update(camera); scene.matrixWorldAutoUpdate = false;                 // yansıma ve ana görüntü aynı konumları kullanır
    if (q.refl > 0 && reflOn) renderRefl(); else shared.uReflOn.value = 0;

    /* ışık kaynaklarını kamera uzayına çevir */
    let on = 0;
    for (let i = 0; i < 2; i++) {
      const f = flashes[i], k = f.t < f.dur ? 1 - f.t / f.dur : 0, pw = f.power * k * k;
      if (pw > 0.01) {
        on = 1; _f.set(f.x, f.y, f.z).applyMatrix4(camera.matrixWorldInverse);
        shared.uFlashA.value[i].set(_f.x, _f.y, _f.z, 1 / (FLASH_RANGE * FLASH_RANGE)); shared.uFlashC.value[i].set(f.color.r, f.color.g, f.color.b).multiplyScalar(pw / Math.PI);
      } else if (floods && floods[i]) {
        const g = floods[i]; on = 1; _f.set(g.x, g.y, g.z).applyMatrix4(camera.matrixWorldInverse);
        shared.uFlashA.value[i].set(_f.x, _f.y, _f.z, 1 / (g.range * g.range)); shared.uFlashC.value[i].set(1, 0.86, 0.66).multiplyScalar(g.power / Math.PI);
      } else shared.uFlashC.value[i].set(0, 0, 0);
    }
    shared.uFlashOn.value = on;
    _f.set(head.x, head.y, head.z).applyMatrix4(camera.matrixWorldInverse); shared.uHeadP.value.set(_f.x, _f.y, _f.z, head.k);
    shared.uHeadD.value.set(head.dx, head.dy, head.dz).transformDirection(camera.matrixWorldInverse);

    const P = post, rt = P.rtScene;
    renderer.setRenderTarget(rt); renderer.render(scene, camera); scene.matrixWorldAutoUpdate = true;
    if (Gfx.small && !rt.depthTexture && !rt.samples) { const gl = renderer.getContext(); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]); }      // telefon kartı derinliği boşuna belleğe taşımasın
    const nf = camera.near, ff = camera.far, tn = Math.tan(camera.fov * DEG / 2);
    if (P.mAO) {
      const u = P.mAO.uniforms; u.uNF.value.set(nf, ff, 0, 0); u.uTan.value.set(tn * camera.aspect, tn); u.uR.value = fx.aoR || 2.1; pass(P.mAO, P.aoA);
      P.mAOB.uniforms.tSrc.value = P.aoA.texture; P.mAOB.uniforms.uTexel.value.set(1 / P.aoA.width, 0); pass(P.mAOB, P.aoB);
      P.mAOB.uniforms.tSrc.value = P.aoB.texture; P.mAOB.uniforms.uTexel.value.set(0, 1 / P.aoA.height); pass(P.mAOB, P.aoA);
    }
    /* hacimli bulutlar: sonraki geçişler bulutlu görüntüyü kullanır */
    let base = (typeof Clouds !== 'undefined' && Clouds.draw(rt, nf, ff, tn)) || rt;
    let rayK = 0;
    if (P.mRay) {
      _f.copy(camera.position).addScaledVector(sunDir, 1000).project(camera);
      const vis = _f.z < 1 ? smoothstep(1.7, 0.7, Math.max(Math.abs(_f.x), Math.abs(_f.y))) : 0;
      _f2.set(0, 0, -1).transformDirection(camera.matrixWorld); rayK = _f2.dot(sunDir) > 0 ? vis * (preset.rays === undefined ? 0.10 : preset.rays) * (1 - Sky.st.night * 0.7) : 0;
      const u = P.mRay.uniforms; u.tSrc.value = base.texture; u.uSunP.value.set(_f.x * 0.5 + 0.5, _f.y * 0.5 + 0.5); u.uK.value = rayK; pass(P.mRay, P.ray);
    }
    if (inner && inner.on) {                                 // iç kamera: kabin, dış sahnenin üstüne kendi derinliğiyle çizilir
      renderer.setRenderTarget(rt); renderer.autoClear = false; renderer.clearDepth(); if (base !== rt) { Clouds.copy(base, rt); base = rt; } else pass(P.mMask, rt); renderer.setRenderTarget(rt); renderer.render(inner.scene, inner.camera); renderer.autoClear = true;
    }
    let scn = base.texture;
    if (fx.dof > 0.01 && rt.depthTexture && !(inner && inner.on) && !fx.fine) {
      if (!P.mDofH) { const R2 = (w, h) => { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); P.rts.push(t); return t; }, U = () => tx({ tSrc: null, tBl: null, tDepth: null, uNF: new THREE.Vector2(), uTexel: new THREE.Vector2(1 / rt.width, 1 / rt.height), uFoc: 20, uAp: 1, uMax: 12 }); P.dofH = R2(rt.width >> 1, rt.height >> 1); P.dofM = R2(rt.width, rt.height); P.mDofH = pooled('dofh', FS_DOFH, U()); P.mDofM = pooled('dofm', FS_DOFM, U()); }
      for (const m of [P.mDofH, P.mDofM]) { const u = m.uniforms; u.tSrc.value = base.texture; u.tDepth.value = rt.depthTexture; u.uNF.value.set(nf, ff); u.uFoc.value = Math.max(0.4, fx.focus); u.uAp.value = fx.dof * 1.6; u.uMax.value = Math.min(20.5, rt.height * 0.019 * (0.35 + 0.65 * fx.dof)); }
      pass(P.mDofH, P.dofH); P.mDofM.uniforms.tBl.value = P.dofH.texture; pass(P.mDofM, P.dofM); scn = P.dofM.texture;
    } else if (fx.dof > 0.01 && rt.depthTexture && !(inner && inner.on)) {
      if (!P.mDof) { P.dof = new THREE.WebGLRenderTarget(rt.width, rt.height, { type: THREE.HalfFloatType, depthBuffer: false }); P.rts.push(P.dof); P.mDof = pooled('dof', FS_DOF, tx({ tSrc: null, tDepth: null, uNF: new THREE.Vector2(), uTexel: new THREE.Vector2(1 / rt.width, 1 / rt.height), uFoc: 20, uAp: 1, uMax: 12 })); }
      const u = P.mDof.uniforms; u.tSrc.value = base.texture; u.tDepth.value = rt.depthTexture; u.uNF.value.set(nf, ff); u.uFoc.value = Math.max(0.4, fx.focus); u.uAp.value = fx.dof * 1.6; u.uMax.value = Math.min(20.5, rt.height * 0.019 * (0.35 + 0.65 * fx.dof)); pass(P.mDof, P.dof); scn = P.dof.texture;
    }
    const n = P.downs.length, ub = P.mBright.uniforms;
    ub.tSrc.value = scn; ub.uTexel.value.set(1 / rt.width, 1 / rt.height); ub.uThreshold.value = 1.1 / Math.max(0.5, exposureK()); pass(P.mBright, P.downs[0]);
    for (let i = 1; i < n; i++) { const u = P.mDown.uniforms; u.tSrc.value = P.downs[i - 1].texture; u.uTexel.value.set(1 / P.downs[i - 1].width, 1 / P.downs[i - 1].height); pass(P.mDown, P.downs[i]); }
    let src = P.downs[n - 1];
    for (let i = n - 2; i >= 0; i--) { const u = P.mUp.uniforms; u.tSrc.value = src.texture; u.tBase.value = P.downs[i].texture; u.uTexel.value.set(1 / src.width, 1 / src.height); pass(P.mUp, P.ups[i]); src = P.ups[i]; }
    /* göz uyumu */
    const ul = P.mLum.uniforms; ul.tSrc.value = base.texture; ul.tPrev.value = lumA.texture; ul.uDt.value = Math.min(0.1, rawDt); ul.uFirst.value = lumFirst ? 1 : 0; pass(P.mLum, lumB); lumFirst = false;
    { const t = lumA; lumA = lumB; lumB = t; }
    const u = P.mFinal.uniforms;
    u.tScene.value = scn; u.tBloom.value = src.texture; u.tAO.value = P.aoA ? P.aoA.texture : null; u.tRay.value = P.ray ? P.ray.texture : null; u.tLum.value = lumA.texture;
    u.uBloom.value = (preset.bloom || 0.5) * 0.42 / n; u.uExposure.value = exposureK() * fx.dim; u.uKey.value = preset.key || 0.32; u.uSeed.value = (wall * 60) % 97;
    u.uSat.value = preset.sat || 1.22; u.uCon.value = preset.con || 1.2; if (preset.tint) u.uTint.value.setRGB(preset.tint[0], preset.tint[1], preset.tint[2]); else u.uTint.value.setRGB(1, 1, 1);
    { const g = preset.grade || GRADE; u.uGrade.value.set(g[0], g[1] * (q.fxaa ? 1.5 : 1), 0, 0); const a = preset.sha || SHA, b = preset.hig || HIG; u.uSha.value.setRGB(a[0], a[1], a[2]); u.uHig.value.setRGB(b[0], b[1], b[2]); }
    { const L = fx.lens, v = u.uLens.value; v.w = 0; if (L && L.k > 0.01) { _mv.set(L.x, L.y, L.z).applyMatrix4(camera.matrixWorldInverse); const e = camera.projectionMatrix.elements, z = -_mv.z; if (z > 0.8) v.set(_mv.x * e[0] / z * 0.5 + 0.5, _mv.y * e[5] / z * 0.5 + 0.5, L.R * e[5] / z * 0.5, L.k); } }
    if (fx.tint) { u.uTint.value.r *= fx.tint[0]; u.uTint.value.g *= fx.tint[1]; u.uTint.value.b *= fx.tint[2]; }
    u.uVeil.value.set(fx.veilC.r, fx.veilC.g, fx.veilC.b, fx.veil); u.uInner.value = inner && inner.on ? 1 : 0; if (q.blur && rt.depthTexture) { motion(rawDt); u.tDepth.value = rt.depthTexture; u.uNF.value.set(nf, ff, 0, 0); u.uVel.value.copy(mv.vel); u.uOwn.value.copy(mv.own); u.uNearO.value = mv.near; }
    pass(P.mFinal, null);
  }
  /* Ekrandaki noktanın (0..1, sol alttan) kameraya uzaklığı; derinlik tutulmayan kademelerde 0 */
  let pickM = null, pickT = null; const pickB = new Uint8Array(4);
  function depthAt(u, v) {
    const d = post && post.rtScene.depthTexture; if (!d) return 0; if (!pickM) { pickM = fsMat(FS_PICK, tx({ tDepth: null, uNF: new THREE.Vector2(), uAt: new THREE.Vector2() })); pickT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }); }
    const q = pickM.uniforms; q.tDepth.value = d; q.uNF.value.set(camera.near, camera.far); q.uAt.value.set(u, v); pass(pickM, pickT); renderer.readRenderTargetPixels(pickT, 0, 0, 1, 1, pickB); renderer.setRenderTarget(null); return (pickB[0] / 255 + pickB[1] / 65025 + pickB[2] / 16581375) * 4096;
  }
  function exposureK() { return (preset.exposure || 1) * fx.exposure; }

  /* Bir karenin gerçekte kaç ms sürdüğü (açılışta kalite seçmek için). Oyundaki gibi art arda n kare akıtılır, sonra GPU'nun bitirmesi beklenir;
     işlemci ile ekran kartı aynı anda çalıştığından tek tek beklemek süreyi olduğundan uzun gösterir */
  function bench(n, quick) {
    const gl = renderer.getContext(), px = new Uint8Array(4), one = () => { updateSun(focusX, focusZ); render(0); }, sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), w = performance.now();
    const df = fx.dof; fx.dof = 0;                                             // hangar bulanıklığı oyunda yok, ölçümü yanıltır
    do { one(); sync(); } while (performance.now() - w < (quick ? 110 : 260));                 // ekran kartı uykudan uyansın
    let best = Infinity;
    for (let k = 0; k < (quick ? 1 : 2) && (k === 0 || best < 30); k++) { const t = performance.now(); for (let i = 0; i < n; i++) one(); sync(); best = Math.min(best, (performance.now() - t) / n); }
    fx.dof = df; return best;
  }

  return {
    settle, setDry, ready, sweep, drop, firm, kick, prime, gpuName, get dry() { return dry; }, get soft() { return soft; }, set soft(v) { soft = v && canDry; }, get missed() { return missed; }, get canDry() { return canDry; }, bakeCloudShadow, redoAmbient, init, resize, render, tick, applySky, updateSun, flash, flood, headlight, setQuality, setScale, tune, bench, makeDots, Bolts, std, glowMaterial, pass, fsMat, puff: puffTexture,
    nearOnly, proxies, depthMat, get lite() { return lite; }, get shops() { return !lite || mid; }, set plain(v) { plain = v; }, get head() { return head; }, setAmbient, refreshAmbient, captureCity, recaptureCity, syncSky, shared, fx, QUALITY, hideRefl,
    mir, mirrorMat, mirrorUV, get mirRT() { return mirRT; }, setRefl(on, y) { reflOn = on; if (y !== undefined) reflY = y; }, set inner(v) { inner = v; }, get inner() { return inner; }, get q() { return q; },
    get renderer() { return renderer; }, get scene() { return scene; }, get camera() { return camera; },
    get fire() { return fire; }, get smoke() { return smoke; }, get time() { return time; }, get wall() { return wall; },
    get fullHD() { return fullHD(); },
    get sun() { return sun; }, get preset() { return preset; }, get sunDir() { return sunDir; }, get quality() { return qName; }, get scale() { return scale; }, get depth() { return post && post.rtScene.depthTexture; },
    depthAt, get hasPost() { return !!post; }, get pixels() { return bufSize.x * bufSize.y; },
    maxAniso() { return aniso; }
  };
})();
