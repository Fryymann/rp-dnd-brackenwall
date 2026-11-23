const fs=require('fs'),path=require('path');
const themed=process.argv.includes('--themed');
const root=path.resolve(themed?'outputs/brackenwall-map-pack':'outputs/tabletop-map-pack-neutral');
for(const d of ['PLAYER/INITIAL','PLAYER/REVEAL','PLAYER/PROPS','DM/OVERLAYS','DM/SOURCE'])fs.mkdirSync(path.join(root,d),{recursive:true});
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const manifest=[], maps=[];
class Scene {
 constructor(id,title,w,h,legend,opts={}){this.id=id;this.title=title;this.w=w;this.h=h;this.legend=legend;this.shapes=[];this.s=Math.min(960/w,710/h);this.ox=(1200-w*this.s)/2;this.oy=178;this.opts=opts;
 this.add('rect',{x:0,y:0,w:1200,h:1080,fill:'#ffffff'});
 this.text(62,52,themed?'BRACKENWALL / RUGGED COAST':'FRONTIER / WORKING DRAFT',18,true);this.text(62,103,title,34,true);
 this.text(62,139,opts.overview?'Schematic geography • not to tactical scale':`${w} × ${h} squares • one square = 5 feet`,20);
 this.text(1115,58,'N',20,true,'middle');this.line(1115,120,1115,73,2);this.line(1115,73,1107,87,2);this.line(1115,73,1123,87,2);
 if(!opts.overview){for(let x=0;x<=w;x++)this.l(x,0,x,h,0.7,'#d8d8d8');for(let y=0;y<=h;y++)this.l(0,y,w,y,0.7,'#d8d8d8');this.r(0,0,w,h,'none',1,'#a0a0a0');}
 }
 add(type,o){this.shapes.push({type,stroke:'none',sw:1,fill:'none',...o})}
 text(x,y,text,size=20,bold=false,anchor='start',fill='#171717'){this.add('text',{x,y,text,size,bold,anchor,fill})}
 line(x,y,x2,y2,sw=2,stroke='#171717',dash=false){this.add('line',{x,y,x2,y2,sw,stroke,dash})}
 r(x,y,w,h,fill='none',sw=4,stroke='#171717'){this.add('rect',{x:this.ox+x*this.s,y:this.oy+y*this.s,w:w*this.s,h:h*this.s,fill,sw,stroke})}
 l(x,y,x2,y2,sw=4,stroke='#171717',dash=false){this.line(this.ox+x*this.s,this.oy+y*this.s,this.ox+x2*this.s,this.oy+y2*this.s,sw,stroke,dash)}
 e(x,y,w,h,fill='white',sw=2,stroke='#171717'){this.add('ellipse',{x:this.ox+x*this.s,y:this.oy+y*this.s,w:w*this.s,h:h*this.s,fill,sw,stroke})}
 t(x,y,txt,size=18,bold=false,anchor='middle'){this.text(this.ox+x*this.s,this.oy+y*this.s,txt,size,bold,anchor)}
 poly(p,fill='none',sw=2,stroke='#171717'){this.add('poly',{points:p.map(([x,y])=>[this.ox+x*this.s,this.oy+y*this.s]),fill,sw,stroke})}
 door(x,y,axis='h',len=1){if(axis==='h'){this.l(x,y,x+len,y,8,'#ffffff');this.l(x,y,x,y-len,2);this.l(x,y-len,x+len,y,1,'#888888',true)}else{this.l(x,y,x,y+len,8,'#ffffff');this.l(x,y,x+len,y,2);this.l(x+len,y,x,y+len,1,'#888888',true)}}
 win(x,y,axis='h'){if(axis==='h'){this.l(x,y,x+1,y,8,'#ffffff');this.l(x,y-.07,x+1,y-.07,1.5);this.l(x,y+.07,x+1,y+.07,1.5)}else{this.l(x,y,x,y+1,8,'#ffffff');this.l(x-.07,y,x-.07,y+1,1.5);this.l(x+.07,y,x+.07,y+1,1.5)}}
 obj(x,y,w,h){this.r(x,y,w,h,'#e8e8e8',2)}
 tag(x,y,n){this.add('ellipse',{x:this.ox+x*this.s-14,y:this.oy+y*this.s-14,w:28,h:28,fill:'#ffffff',stroke:'#171717',sw:1.8});this.text(this.ox+x*this.s,this.oy+y*this.s+7,n,19,true,'middle')}
 stairs(x,y,w=2,h=3){this.r(x,y,w,h,'#f4f4f4',2);for(let i=1;i<6;i++)this.l(x,y+h*i/6,x+w,y+h*i/6,1);this.t(x+w/2,y+h+.45,'UP',16,true)}
 table(x,y,w=2,h=1){this.obj(x,y,w,h)}
 tree(x,y){this.e(x,y,1.4,1.4,'#f2f2f2',2);this.l(x+.7,y+.4,x+.7,y+1,1);this.l(x+.45,y+.7,x+.95,y+.7,1)}
 road(points,width=.8){for(let i=1;i<points.length;i++){this.l(...points[i-1],...points[i],width*this.s,'#eeeeee');this.l(...points[i-1],...points[i],1,'#999999',true)}}
 finish(){let y=944;for(const l of this.legend){this.text(62,y,l,19);y+=29;}this.text(62,1040,this.opts.overview?'PUBLIC PLACES • routes and distances are provisional':'Doors = gap + leaf   |   pale blocks = furnishings   |   creatures omitted',17);this.text(1138,1040,this.id,19,true,'end');}
}
function save(sc,dir){const name=sc.id+'-'+sc.title.toLowerCase().replaceAll(/[^a-z0-9]+/g,'-').replace(/-$/,'');const out=path.join(root,dir,name);const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="1944" viewBox="0 0 1200 1080">${sc.shapes.map(p=>{const a=`fill="${p.fill}" stroke="${p.stroke}" stroke-width="${p.sw}"${p.dash?' stroke-dasharray="7 5"':''}`;if(p.type==='text')return `<text x="${p.x}" y="${p.y}" font-family="Arial, sans-serif" font-size="${p.size}" font-weight="${p.bold?700:400}" text-anchor="${p.anchor}" fill="${p.fill}">${esc(p.text)}</text>`;if(p.type==='line')return `<line x1="${p.x}" y1="${p.y}" x2="${p.x2}" y2="${p.y2}" ${a}/>`;if(p.type==='rect')return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" ${a}/>`;if(p.type==='ellipse')return `<ellipse cx="${p.x+p.w/2}" cy="${p.y+p.h/2}" rx="${p.w/2}" ry="${p.h/2}" ${a}/>`;return `<polygon points="${p.points.map(a=>a.join(',')).join(' ')}" ${a}/>`}).join('')}</svg>`;fs.writeFileSync(out+'.svg',svg);manifest.push({png:out+'.png',shapes:sc.shapes,transparent:!!sc.transparent});return name;}
function complete(m,reveal=false){m.finish();m.name=save(m,reveal?'PLAYER/REVEAL':'PLAYER/INITIAL');maps.push(m);return m}
// A. Stable shared geography: west on left; square southwest of the manor.
let a=new Scene('A',themed?'Brackenwall — Town & Frontier':'Town Layout — Working Draft',themed?34:30,22,['1 Inn   2 Festival square   3 Manor & grounds   4 Local home option','5 Workshops / service store   6 Delivery-road stop   7 Woodland junction','8 Old burial grounds   9 Hermit’s home'],{overview:true});
a.road([[0,12],[6,12],[14,12],[20,12],[23,12]],1.1);a.road([[6,12],[6,8],[3,4]],.7);a.road([[6,8],[10,5],[12,5],[12,1.5],[21,1.5],[21,3]],.65);
a.road([[6,8],[11,9],[14,12]],.65);a.road([[21,3],[21,7],[23,7],[23,9],[25,9],[25,8],[22,10],[22,12]],.7);
a.road([[17,12],[17,17],[28,17],[28,7]],.65);a.road([[22,12],[22,15],[28,15]],.65);
a.r(14,3,15,17,'none',6);a.l(14,11.35,14,12.65,10,'#ffffff');a.l(20.5,3,21.5,3,10,'#ffffff');a.t(12.3,14.1,'West gate',18);a.t(21,2.45,'North postern',17);
a.r(19,10,4,4,'#fafafa',2);a.r(24,5,4,3,'#ffffff',3);a.r(23.5,4.5,5,4,'none',1);a.r(15.2,9,3,2,'#ffffff',3);a.r(17,14.7,3,1.5,'#ffffff',2);a.r(24,13,3.5,1.5,'#ffffff',2);
for(const [x,y] of [[15.5,6],[17.4,6],[15.5,8],[17.4,8],[21,18],[24,18]])a.r(x,y,1.3,1,'#f2f2f2',1.5);
a.r(8.7,4,2.5,2,'#ffffff',2);a.r(2,3,2,1.5,'#ffffff',2);a.obj(5.4,12.6,1.3,.6);
for(const [x,y] of [[0,2],[.8,4],[4,1],[5,3],[7,2],[1,6],[2,8],[8,7],[9,9]])a.tree(x,y);
a.t(4,1,'Nearby woods',20,true);a.t(7.8,18.5,'Fields / open land',21,true);for(let k=0;k<4;k++)a.l(3,16+k*.6,10,16+k*.6,1,'#aaaaaa');
[[16.6,10,'1'],[21,12,'2'],[26,6.5,'3'],[18.5,15.4,'4'],[25.8,13.7,'5'],[6,13.7,'6'],[6,8,'7'],[10,5,'8'],[3,3.7,'9']].forEach(p=>a.tag(...p));a.t(19,16.7,'Residential lane',17);a.t(27.2,11,'Service lane',16);
if(themed){a.poly([[30,0],[29.7,3],[30.5,7],[30,11],[30.6,15],[30,19],[31,22],[34,22],[34,0]],'#f5f5f5',1.5);for(let y=2;y<22;y+=3){a.l(31.5,y,33.5,y,1,'#888888');a.l(31.9,y+.3,33.1,y+.3,1,'#aaaaaa')}a.t(32,11,'SEA',18,true);a.t(32,20.5,'Coast',17,true);for(const [x,y] of [[15,.5],[18,.4],[22,.5],[25,.4]]){a.poly([[x,y+1],[x+1,y-.4],[x+2,y+1]],'#eeeeee',1.7);a.l(x+.7,y+.05,x+1,y+.3,1)}a.t(23,0,'Rocky uplands',17,true);}
complete(a);
// B. Inn 16x12.
let b=new Scene('B','Familiar Inn',16,12,['1 Common room   2 Counter / kitchen   3 Stores & screen   4 Stairs to lodging','Street door south; yard door east. Upstairs is not mapped.']);
b.r(1,1,14,10);b.l(10,1,10,11);b.l(10,7,15,7);b.door(6,11);b.door(15,8,'v');b.door(10,5,'v');b.door(11,7);b.win(3,11);b.win(1,3,'v');b.win(12,1);b.obj(8.8,2,1,2.5);b.obj(12,1.5,2,1);b.obj(12.5,8,1.5,1.5);b.l(11,9,12.5,9,3);b.obj(1.5,5,1,2);b.t(2,5.7,'H',17,true);b.table(4,3);b.table(7,6);b.table(4,8);b.stairs(11,3,2,2.5);b.tag(5.5,5.5,'1');b.tag(13,6,'2');b.tag(12,10,'3');b.tag(14,3,'4');b.t(7,11.8,'STREET',17,true);b.t(15.3,7.5,'YARD',15,true);complete(b);
// C. Adaptable home, without assigned residents.
let c=new Scene('C','Local Home Template',12,10,['1 Common room   2 Sleeping area   3 Work / storage','Street door south; rear door north. Ownership and personal details remain open.']);
c.r(1,1,10,8);c.l(7,1,7,9);c.l(7,5,11,5);c.door(4,9);c.door(8,1);c.door(7,3,'v');c.door(7,7,'v');c.win(2,1);c.win(9,9);c.table(3,4,2,1.5);c.obj(1.5,6,1,1.5);c.obj(8,2,2,2);c.obj(8,7.5,2,.7);c.obj(9.5,5.5,1,1);c.tag(5,6,'1');c.tag(9,4.5,'2');c.tag(9,6.8,'3');c.t(5,9.8,'STREET',17,true);c.t(8.5,.6,'REAR YARD',17,true);complete(c);
// D public floor: no lower stair or concealed access in exported geometry.
let d=new Scene('D1','Manor — Public Floor',24,18,['1 Entrance / common hall   2 Study   3 Dining   4 Kitchen / service','5 Sitting room   6 Domestic rooms   7 Stairs to upper rooms','Main entrance south; service entrance east. Grounds continue beyond this plan.']);
d.r(2,2,20,14);d.l(9,2,9,16);d.l(15,2,15,16);d.l(2,8,9,8);d.l(15,8,22,8);d.l(2,12,9,12);d.l(15,12,22,12);d.l(9,6,15,6);
for(const [x,y,ax,len] of [[11,16,'h',2],[22,9,'v',1],[9,10,'v',1],[9,5,'v',1],[9,14,'v',1],[15,5,'v',1],[15,10,'v',1],[15,14,'v',1],[11,6,'h',1],[18,8,'h',1]])d.door(x,y,ax,len);
[[4,2],[18,2],[4,16],[18,16]].forEach(p=>d.win(...p));d.win(2,5,'v');d.win(22,5,'v');d.win(2,13,'v');d.win(22,13,'v');
d.obj(3,3,3,1);d.obj(3,6,1,1);d.table(17,4,3,2);d.obj(20.5,3,1,3);d.obj(16,9,2,1);d.obj(20,10,1,1.5);d.obj(3,9,3,1);d.obj(4,14,2,1);d.obj(17,14,3,1);d.stairs(10,2.5,2,2);d.tag(12,11,'1');d.tag(6.8,5.5,'2');d.tag(18.5,6.7,'3');d.tag(18,11,'4');d.tag(6.5,10.6,'5');d.tag(6.5,14,'6');d.tag(18.5,13.3,'6');d.tag(13.3,4,'7');d.t(11.5,17.3,'TO SQUARE (SW)',18,true);d.t(20,17.3,'EAST: SERVICE LANE',17);complete(d);
// D2. Revealed lower space. Neutral furniture; semantic evidence only in DM key.
let u=new Scene('D2','Lower Rooms',20,14,['1 Landing   2 Workroom   3 Records room   4 Side room   5 Stores','Stairs return to the floor above. Reveal this plan when the space is discovered.']);
u.r(1,1,18,12);u.l(6,1,6,13);u.l(14,1,14,13);u.l(1,7,6,7);u.l(14,7,19,7);u.door(6,4,'v');u.door(6,10,'v');u.door(14,4,'v');u.door(14,10,'v');u.stairs(2,2,2,3);u.obj(8,3,3,1.5);u.obj(10,8,2.5,1.5);u.obj(7,11,2,1);u.obj(15,2,3,.8);u.table(16,4,2,1);u.obj(2,8,2,1);u.obj(3,10,1.5,1.5);u.obj(15,8,1,2);u.obj(17,10,1,2);u.tag(4.7,5.8,'1');u.tag(10,6,'2');u.tag(17,5.8,'3');u.tag(16.7,8.7,'4');u.tag(3.5,12,'5');complete(u,true);
// E. Four exits; north-east street points toward manor.
let e=new Scene('E','Market & Festival Square',24,18,['1 Platform   2 Fountain   3 Movable stalls   4 Open gathering space','Exits: west to gate / inn; northeast to manor; east to service lane; south to homes.']);
e.r(0,0,7,3,'#f1f1f1',2);e.r(10,0,7,3,'#f1f1f1',2);e.r(21,0,3,6,'#f1f1f1',2);e.r(0,6,3,8,'#f1f1f1',2);e.r(21,10,3,8,'#f1f1f1',2);e.r(0,17,8,1,'#f1f1f1',2);e.r(12,17,9,1,'#f1f1f1',2);e.obj(8,3,6,2);e.l(10,5,10,5.6,2);e.l(12,5,12,5.6,2);e.e(10,8,3,3,'#f3f3f3',3);e.e(11,9,1,1,'#ffffff',2);
for(const p of [[5,7,2,1],[16,7,2,1],[5,13,2,1],[16,13,2,1]])e.obj(...p);e.tag(11,4,'1');e.tag(11.5,9.5,'2');e.tag(17,7.5,'3');e.tag(10,14,'4');e.t(3.5,4.8,'WEST',16,true);e.t(19,2,'MANOR',16,true);e.t(21,8.5,'SERVICE',15,true);e.t(10,17.7,'HOMES',16,true);complete(e);
// F. Modular wilderness clearing; no tracks, cart, enemies or clue arrows.
let f=new Scene('F','Woodland Road & Clearing',24,18,['1 Road   2 Fallen trunk   3 Rock ledge   4 Brush / tree clusters','West and east road ends stay open; northern path is an additional way out.']);
f.road([[0,13],[5,12],[9,9],[15,9],[19,6],[24,6]],2.4);f.road([[12,9],[12,0]],1.3);for(let x=0;x<=24;x++)f.l(x,0,x,18,.65,'#d8d8d8');for(let y=0;y<=18;y++)f.l(0,y,24,y,.65,'#d8d8d8');
for(const p of [[1,1],[3,2],[6,1],[1,6],[3,7],[18,1],[21,2],[21,10],[19,12],[21,15],[2,15],[5,15],[15,15]])f.tree(...p);
f.poly([[6,4],[10,3],[10,5],[8,6],[6,5]],'#e3e3e3',2);f.l(6,5,8,6,4);f.obj(14,12,4,.65);f.l(14.3,12.1,14.3,12.5,1);f.l(17.7,12.1,17.7,12.5,1);f.tag(8.5,9.2,'1');f.tag(16,12.3,'2');f.tag(8,4.5,'3');f.tag(20.4,13.2,'4');complete(f);
// Optional maps, added only after the core layouts.
let h=new Scene('G','Hermit’s Home',12,10,['1 Dwelling / workroom   2 Yard   3 Low boundary stones','South approach and north rear path. No ownership of evidence is implied.']);
h.r(2,2,8,6);h.l(7,2,7,8);h.door(4,8);h.door(8,2);h.door(7,5,'v');h.win(2,4,'v');h.win(10,4,'v');h.obj(8,3,1,2);h.table(3,3,2,1);h.obj(3,6,.8,1);h.tag(5,5.5,'1');h.tag(8.7,6.5,'1');for(const [x,y] of [[1,1],[3,1],[5,1],[7,1],[10,1],[1,9],[8,9],[10,9]])h.e(x,y,.35,.35,'#dddddd',1);h.tag(2,8.8,'2');h.tag(5.5,1,'3');complete(h);
let j=new Scene('H','Old Burial Grounds',18,14,['1 Gate   2 Paths   3 Grave clusters   4 Service opening','East opening admits a cart. Grave condition and evidence are supplied through play.']);
j.r(1,1,16,12);j.road([[8.5,13],[8.5,8],[17,8]],1.5);j.road([[8.5,8],[8.5,2]],1);for(let x=0;x<=18;x++)j.l(x,0,x,14,.65,'#d8d8d8');for(let y=0;y<=14;y++)j.l(0,y,18,y,.65,'#d8d8d8');j.l(7.5,13,9.5,13,9,'#ffffff');j.l(17,7,17,9,9,'#ffffff');for(const [x,y] of [[3,3],[5,3],[3,6],[5,6],[11,3],[13,3],[11,5],[13,5],[3,10],[5,10],[11,10],[13,10]])j.r(x,y,1,1.5,'#eeeeee',1.5);j.tag(8.5,12,'1');j.tag(8.5,6,'2');j.tag(4.5,8.5,'3');j.tag(16,8,'4');complete(j);
let k=new Scene('I','Residential Lane — Alley Inset',12,10,['1 Doorway   2 Movable crates   3 Open street   4 Rear lane','Inset of the residential / workshop block; north remains up.']);
k.r(0,0,4,7,'#eeeeee',4);k.r(7,2,5,5,'#eeeeee',4);k.door(4,4,'v');k.obj(7.5,7.5,1,1);k.obj(9,7.5,1,1);k.tag(3.3,4.5,'1');k.tag(10.7,8,'2');k.tag(5.5,8.5,'3');k.tag(5.5,1,'4');k.t(2,9.6,'TO SQUARE',16);complete(k);
// Removable, player-safe, full-canvas prop registered to F.
let cart=Object.assign(Object.create(Scene.prototype),f);cart.id='F-PROP';cart.title='Cart Layer';cart.shapes=[];cart.transparent=true;cart.obj(9,10,3,1.5);cart.e(9.2,9.7,.5,.5,'white',2);cart.e(11.3,9.7,.5,.5,'white',2);cart.e(9.2,11.3,.5,.5,'white',2);cart.e(11.3,11.3,.5,.5,'white',2);cart.l(12,10.4,13.5,10.4,2);cart.l(12,11.1,13.5,11.1,2);cart.obj(9.4,10.3,.7,.7);cart.obj(10.4,10.3,.8,.7);save(cart,'PLAYER/PROPS');
let withCart=Object.assign(Object.create(Scene.prototype),f);withCart.shapes=[...f.shapes,...cart.shapes];withCart.id='F-CART';withCart.title='Woodland Road — Cart Variant';save(withCart,'PLAYER/INITIAL');
// DM copies are physically separate; source player files contain none of these shapes.
const annotations={A:[[25,8.8,'M'],[25.5,14.7,'S'],[10,6.5,'B']],B:[[12,7.5,'a']],C:[],D1:[[19,10.8,'A']],D2:[[10,4.6,'E'],[17,4,'R'],[16.5,10.7,'C']],E:[[8,5.8,'P'],[14,5.8,'Q']],F:[[10,11.7,'C'],[16,8,'W'],[21,4,'W']],G:[[1.5,5,'P']],H:[[13,6.8,'D']],I:[[5.5,5,'V']]};
for(const m of maps){let dm=Object.assign(Object.create(Scene.prototype),m);dm.shapes=[...m.shapes];dm.text(1138,139,'DM ONLY • PROPOSED',18,true,'end');for(const [x,y,t] of annotations[m.id]||[]) {dm.r(x-.4,y-.4,.8,.8,'#ffffff',2);dm.t(x,y+.16,t,20,true);}save(dm,'DM/OVERLAYS');}
fs.writeFileSync(path.resolve('work/render-manifest.json'),JSON.stringify(manifest));
fs.writeFileSync(path.join(root,'DM/SOURCE/scenes.json'),JSON.stringify(manifest,null,2));
// Player-only offline gallery. No reveal image, source citations or DM links.
const initial=maps.filter(m=>m.id!=='D2');const cards=initial.map(m=>`<figure><a href="${m.name}.png"><img src="${m.name}.png" alt="${esc(m.title)}"></a><figcaption>${esc(m.id+' · '+m.title)} · <a href="${m.name}.svg">editable SVG</a></figcaption></figure>`).join('');
fs.writeFileSync(path.join(root,'PLAYER/INITIAL/index.html'),`<!doctype html><meta charset="utf-8"><title>Frontier map pack — working draft</title><style>body{font:18px Arial;max-width:1400px;margin:40px auto;color:#171717}main{display:grid;grid-template-columns:repeat(2,1fr);gap:22px}figure{margin:0;border:1px solid #aaa}img{width:100%;display:block}figcaption{padding:15px}a{color:#171717}</style><h1>Town Layout — Working Draft</h1><p>Neutral frontier diagrams. North is up. Scene squares are 5 feet; the town overview is schematic.</p><main>${cards}</main>`);
fs.writeFileSync(path.resolve('work/pack-index.json'),JSON.stringify({root,maps:maps.map(m=>({id:m.id,name:m.name,title:m.title,w:m.w,h:m.h})),manifest:manifest.map(x=>x.png)},null,2));
console.log(`Built ${maps.length} maps, cart variants, and separate DM overlays.`);

