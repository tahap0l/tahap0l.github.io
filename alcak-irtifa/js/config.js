'use strict';
/* Alçak İrtifa — oyun verileri: gökyüzü ayarları, sektörler, yükseltmeler, rütbeler, hedef türleri, görevler */

/* Şehir ölçüleri (metre) */
const CITY_N = 24;          // kenar başına ada sayısı
const CITY_PITCH = 120;     // ada + yol
const CITY_ROAD = 24;       // yol genişliği
const CITY_LOT = CITY_PITCH - CITY_ROAD;
const CITY_HALF = CITY_N * CITY_PITCH / 2;
const HARBOR_ROWS = 3;      // güney kenarındaki liman sıraları
const WATER_Y = -5;

/* Üs adası: şehrin güneyinde, kuzey-güney pist. x = pist ekseni (bir caddeyle aynı hizada); z0/z1 = pist eşikleri; i* = adanın sınırları */
const BASE = { x: 480, hw: 23, strip: 27, z0: 1790, z1: 2670, ix0: 390, ix1: 800, iz0: 1730, iz1: 2730, name0: '18', name1: '36' };

/* Gökyüzü ve ışık ön ayarları. elev/azim: güneşin yüksekliği ve yönü (derece) · cover: bulut oranı · haze: havadaki toz · fog: sis · storm: fırtına koyuluğu
   glow: şehrin gece ufka verdiği ışık · window/lamp/signGlow: pencere, lamba ve tabela parlaklığı · wet: ıslaklık · rain: yağmur */
const SKY = {
  dawn:  { elev: 7.5, azim: 82, cover: 0.44, haze: 1.5, fog: 2.6, fogFall: 0.0052, storm: 0, seed: 0.47, exposure: 1.14, key: 0.36, sat: 1.26, con: 1.25, grade: [0.18, 0.45], sha: [0.95, 1.0, 1.06], hig: [1.05, 1.0, 0.94], bloom: 0.7, rays: 0.1,
           windowGlow: 0.55, night: 0.2, lampGlow: 0.35, signGlow: 1.0, glowDot: 0.5, planeFill: 0.0, wet: 0.2, rain: 0, water: 0x17303c },
  day:   { elev: 38, azim: 128, cover: 0.46, haze: 1.0, fog: 0.85, storm: 0, seed: 0.31, exposure: 1.28, key: 0.5, sat: 1.27, con: 1.31, grade: [0.25, 0.5], sha: [0.95, 1.0, 1.06], hig: [1.025, 1.0, 0.975], amb: [0.82, 0.86], bloom: 0.5, rays: 0.05,
           windowGlow: 0.0, night: 0, lampGlow: 0.0, signGlow: 0.2, glowDot: 0.0, planeFill: 0.0, wet: 0, rain: 0, water: 0x0b3040 },
  dusk:  { elev: 6.5, azim: 252, cover: 0.5, haze: 1.7, fog: 1.35, storm: 0, seed: 0.62, exposure: 1.14, key: 0.34, sat: 1.36, con: 1.3, grade: [0.22, 0.45], sha: [0.93, 0.98, 1.1], hig: [1.07, 1.0, 0.89], bloom: 0.8, rays: 0.12,
           windowGlow: 1.0, night: 0.45, lampGlow: 0.7, signGlow: 1.5, glowDot: 0.8, planeFill: 0.01, wet: 0, rain: 0, water: 0x122a3a },
  night: { elev: -18, azim: 300, moonElev: 36, moonAzim: 30, cover: 0.42, haze: 1.0, fog: 1.2, storm: 0, seed: 0.13, exposure: 1.42, key: 0.17, sat: 1.32, con: 1.22, grade: [0.14, 0.5], sha: [0.92, 1.0, 1.1], hig: [1.02, 1.0, 0.98], bloom: 1.0, rays: 0.03, glow: [0.085, 0.055, 0.032],
           windowGlow: 1.5, night: 1, lampGlow: 1.5, signGlow: 2.6, glowDot: 1.5, planeFill: 0.05, wet: 0.35, rain: 0, water: 0x06121c }
};

const SECTORS = [
  /* river: nehrin geçtiği ada sütunu; core/core2: gökdelen merkezleri (ada koordinatı) */
  { id: 'liman', code: '09', name: 'Liman Sabahı', sky: 'day', seed: 1207, cost: 0, mult: 1.0, diff: 1.0,
    river: 8, core: [14.5, 9.5], core2: [4, 7],
    desc: 'Açık hava, sakin deniz. Sürü devriyeleri seyrek; ısınmak için doğru yer.' },
  { id: 'bakir', code: '18', name: 'Bakır Akşam', sky: 'dusk', seed: 5531, cost: 12000, mult: 1.6, diff: 1.35,
    river: 15, core: [8.5, 10], core2: [19.5, 6],
    desc: 'Gün batımı pusu. Taretler sıklaşır, avcılar erken gelir. Puanlar ×1,6.' },
  { id: 'neon', code: '27', name: 'Neon Gece', sky: 'night', seed: 9029, cost: 40000, mult: 2.4, diff: 1.75,
    river: 5, core: [13, 10.5], core2: [18.5, 15],
    desc: 'Gece uçuşu, ışıklar tek rehberin. Sürünün ana üssü burada. Puanlar ×2,4.' }
];

/* Yükseltmeler. costs[i] = (i+1). seviyeye geçiş bedeli; lv[s] = s. seviyenin değerleri */
const UPGRADES = [
  { id: 'gun', tag: 'TOP', name: 'Makineli Top', start: 1, max: 6,
    costs: [0, 900, 2400, 6000, 14000, 30000],
    lv: [null, { dmg: 9, rate: 11 }, { dmg: 11, rate: 12.5 }, { dmg: 13, rate: 14 }, { dmg: 16, rate: 16 }, { dmg: 19, rate: 18 }, { dmg: 23, rate: 20 }],
    fmt: s => 'Hasar ' + s.dmg + ' · saniyede ' + String(s.rate).replace('.', ',') + ' atış' },
  { id: 'rocket', tag: 'ROKET', name: 'Roket Kovanı', start: 0, max: 5,
    costs: [1500, 3200, 7000, 15000, 32000],
    lv: [null, { cap: 6, dmg: 110, rad: 22, reload: 2.6 }, { cap: 8, dmg: 125, rad: 23, reload: 2.4 }, { cap: 10, dmg: 140, rad: 26, reload: 2.1 }, { cap: 12, dmg: 160, rad: 28, reload: 1.8 }, { cap: 16, dmg: 185, rad: 32, reload: 1.5 }],
    fmt: s => s.cap + ' roket · hasar ' + s.dmg + ' · ' + s.rad + ' m etki' },
  { id: 'missile', tag: 'FÜZE', name: 'Güdümlü Füze', start: 0, max: 5,
    costs: [3000, 5000, 9000, 18000, 36000],
    lv: [null, { cap: 2, dmg: 170, reload: 9, range: 900 }, { cap: 3, dmg: 180, reload: 8.5, range: 950 }, { cap: 4, dmg: 195, reload: 7.5, range: 1100 }, { cap: 5, dmg: 215, reload: 6.5, range: 1250 }, { cap: 6, dmg: 240, reload: 5.5, range: 1400 }],
    fmt: s => s.cap + ' füze · hasar ' + s.dmg + ' · ' + s.range + ' m kilit' },
  { id: 'bomb', tag: 'BOMBA', name: 'Bomba Yuvası', start: 0, max: 4,
    costs: [6000, 9000, 18000, 34000],
    lv: [null, { cap: 2, dmg: 600, rad: 48, reload: 11 }, { cap: 3, dmg: 700, rad: 54, reload: 10 }, { cap: 4, dmg: 850, rad: 60, reload: 8.5 }, { cap: 5, dmg: 1000, rad: 70, reload: 7 }],
    fmt: s => s.cap + ' bomba · hasar ' + s.dmg + ' · ' + s.rad + ' m etki' },
  { id: 'armor', tag: 'ZIRH', name: 'Gövde Zırhı', start: 0, max: 5,
    costs: [800, 2000, 5000, 12000, 26000],
    lv: [{ hp: 100, regen: 1.5 }, { hp: 130, regen: 2.0 }, { hp: 160, regen: 2.6 }, { hp: 195, regen: 3.2 }, { hp: 235, regen: 4.0 }, { hp: 280, regen: 5.0 }],
    fmt: s => 'Gövde ' + s.hp + ' · onarım ' + String(s.regen).replace('.', ',') + '/sn' },
  { id: 'engine', tag: 'MOTOR', name: 'Motor', start: 0, max: 5,
    costs: [800, 2000, 5000, 12000, 26000],
    lv: [{ cruise: 68, boost: 112, tank: 4.0 }, { cruise: 72, boost: 121, tank: 4.8 }, { cruise: 76, boost: 130, tank: 5.6 }, { cruise: 80, boost: 140, tank: 6.5 }, { cruise: 84, boost: 150, tank: 7.5 }, { cruise: 88, boost: 162, tank: 9.0 }],
    fmt: s => Math.round(s.cruise * 3.6) + ' km/sa seyir · art yakıcı ' + Math.round(s.boost * 3.6) + ' km/sa' },
  { id: 'agility', tag: 'KANAT', name: 'Kanatçıklar', start: 0, max: 5,
    costs: [800, 2000, 5000, 12000, 26000],
    lv: [{ k: 1.0 }, { k: 1.08 }, { k: 1.16 }, { k: 1.25 }, { k: 1.34 }, { k: 1.45 }],
    fmt: s => 'Dönüş hızı %' + Math.round(s.k * 100) },
  { id: 'bonus', tag: 'PRİM', name: 'Ödül Sözleşmesi', start: 0, max: 5,
    costs: [1200, 3000, 7000, 15000, 30000],
    lv: [{ k: 1.0 }, { k: 1.1 }, { k: 1.2 }, { k: 1.3 }, { k: 1.4 }, { k: 1.5 }],
    fmt: s => 'Kazanılan puan %' + Math.round(s.k * 100) }
];

/* Rütbeler: toplam kazanılan puana göre; her rütbe %3 puan primi verir */
const RANKS = [
  [0, 'Çaylak'], [2500, 'Kanat Pilotu'], [8000, 'Avcı Pilot'], [20000, 'Kıdemli Avcı'],
  [45000, 'Filo Lideri'], [90000, 'As Pilot'], [160000, 'Gök Efsanesi']
];
function rankIndex(lifetime) { let r = 0; for (let i = 0; i < RANKS.length; i++) if (lifetime >= RANKS[i][0]) r = i; return r; }

/* Vurulabilir türler: can, puan, çarpışma yarıçapı (r) ve yüksekliği (h) */
const KINDS = {
  drone:   { name: 'Dron',            hp: 26,   pts: 100,  r: 5.0, h: 0,  air: true },
  fighter: { name: 'Avcı',            hp: 95,   pts: 320,  r: 6.5, h: 0,  air: true },
  balloon: { name: 'Gözetleme balonu', hp: 14,  pts: 60,   r: 6.5, h: 0,  air: true },
  turret:  { name: 'Taret',           hp: 75,   pts: 180,  r: 4.5, h: 4 },
  radar:   { name: 'Radar kulesi',    hp: 110,  pts: 300,  r: 5.5, h: 16 },
  antenna: { name: 'Verici kule',     hp: 130,  pts: 300,  r: 4.0, h: 42 },
  tank:    { name: 'Yakıt tankı',     hp: 80,   pts: 200,  r: 8.5, h: 9 },
  truck:   { name: 'İkmal aracı',     hp: 30,   pts: 80,   r: 4.5, h: 2 },
  armor:   { name: 'Zırhlı araç',     hp: 190,  pts: 280,  r: 3.4, h: 1.8 },
  takip:   { name: 'Takipçi',         hp: 90,   pts: 220,  r: 1.9, h: 1.0, chase: true },
  polis:   { name: 'Polis aracı',     hp: 130,  pts: 120,  r: 1.9, h: 1.0, chase: true },
  kacak:   { name: 'Kaçak araç',      hp: 100,  pts: 120,  r: 1.9, h: 1.0, chase: true },
  polhava: { name: 'Polis helikopteri', hp: 260, pts: 300, r: 3.4, h: 1.2, air: true },
  gunboat: { name: 'Hücumbot',        hp: 170,  pts: 260,  r: 5.0, h: 3, sea: true },
  colossus:{ name: 'Çelik Dev',       hp: 5200, pts: 6000, r: 15,  h: 58 },
  boss:    { name: 'Zeplin',          hp: 2600, pts: 4000, r: 19,  h: 0,  air: true },
  pod:     { name: 'Zeplin tareti',   hp: 150,  pts: 350,  r: 5.0, h: 0,  air: true }
};

/* Görev şablonları: n = [en az, en çok], reward = taban ödül */
const MISSIONS = [
  { id: 'balloon', kinds: ['balloon'], n: [4, 6], reward: 450, mark: true, text: n => n + ' gözetleme balonunu patlat' },
  { id: 'drone',   kinds: ['drone'],   n: [5, 8], reward: 550, mark: false, text: n => n + ' dron düşür' },
  { id: 'truck',   kinds: ['truck'],   n: [4, 6], reward: 600, mark: true, text: n => n + ' ikmal aracını durdur' },
  { id: 'tank',    kinds: ['tank'],    n: [4, 6], reward: 700, mark: true, text: n => n + ' yakıt tankını havaya uçur' },
  { id: 'radar',   kinds: ['radar'],   n: [2, 3], reward: 800, mark: true, text: n => n + ' radar kulesini yok et' },
  { id: 'turret',  kinds: ['turret'],  n: [3, 4], reward: 800, mark: true, text: n => n + ' tareti sustur' },
  { id: 'antenna', kinds: ['antenna'], n: [2, 3], reward: 850, mark: true, text: n => n + ' verici kuleyi devir' },
  { id: 'building', kinds: ['building'], n: [3, 5], reward: 650, mark: false, text: n => n + ' binayı yerle bir et' },
  { id: 'hq',      kinds: ['hq'],      n: [1, 1], reward: 1300, mark: true, text: () => 'İşgal edilmiş binayı yık' },
  { id: 'fighter', kinds: ['fighter'], n: [2, 3], reward: 1000, mark: false, minThreat: 3, text: n => n + ' avcı uçağı düşür' },
  { id: 'armor',   kinds: ['armor'],   n: [3, 4], reward: 900, mark: true, text: n => n + ' zırhlı aracı yok et' },
  { id: 'gunboat', kinds: ['gunboat'], n: [2, 3], reward: 850, mark: true, text: n => n + ' hücumbotu batır' },
  { id: 'boss',    kinds: ['boss'],    n: [1, 1], reward: 3000, mark: true, text: () => 'Zeplini düşür' },
  { id: 'colossus', kinds: ['colossus'], n: [1, 1], reward: 5000, mark: true, text: () => 'Çelik Dev’i devir' }
];

/* Sorti puanı bu eşikleri geçtikçe tehdit seviyesi artar (sektör çarpanıyla ölçeklenir) */
const THREAT_AT = [0, 1500, 4000, 8000, 14000, 22000, 32000, 45000, 60000, 80000];

const LOW_ALT = 70;        // bu irtifanın altında "alçak uçuş" çarpanı işler
const LOW_MULT = 1.5;
