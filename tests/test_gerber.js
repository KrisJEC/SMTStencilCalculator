// Run: node tests/test_gerber.js   (pulls the Gerber reader out of index.html)
const fs=require("fs"),path=require("path"),assert=require("assert");
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
const src=/<script>\n(\/\* ---- Gerber paste-layer reader[\s\S]*?)<\/script>/.exec(html)[1];
const G=new Function(src+"\nreturn GERBER;")();
const sample=fs.readFileSync(path.join(__dirname,"BottomPaste.gbr"),"utf8");
let r=G.analyse(sample);
assert.strictEqual(r.unit,"in");assert.strictEqual(r.minMm,0.2);
assert.deepStrictEqual(r.result,{type:"Type 5",nano:true,special:true});
assert.strictEqual(r.rows.find(x=>x.id==="89").count,10);
const mm=(ap,fl)=>"%MOMM*%\n%FSLAX34Y34*%\n"+ap+"\n"+fl+"\nM02*";
const cls=(w)=>G.analyse(mm("%ADD10C,"+w+"*%","D10*\nX1000Y1000D03*")).result;
assert.deepStrictEqual(cls("0.300"),{type:"Type 4",nano:false,special:false});
assert.deepStrictEqual(cls("0.2999"),{type:"Type 4",nano:false,special:false}); // 1 micron rounding
assert.deepStrictEqual(cls("0.299"),{type:"Type 4",nano:true,special:false});
assert.deepStrictEqual(cls("0.250"),{type:"Type 4",nano:true,special:false});
assert.deepStrictEqual(cls("0.249"),{type:"Type 5",nano:true,special:true});
// defined but never flashed apertures are ignored
r=G.analyse(mm("%ADD10C,0.10*%\n%ADD11C,0.50*%","D11*\nX1D03*"));assert.strictEqual(r.minMm,0.5);
// paste estimate per squeegee pass
const near=(a,b,e)=>assert.ok(Math.abs(a-b)<=e,a+" vs "+b);
r=G.analyse(sample);
near(r.paste.areaMm2,89.7746,0.001);          // Kris sample: 78.130 mm2 flashes + 11.645 mm2 regions
assert.strictEqual(r.paste.openings,128);assert.strictEqual(r.paste.skipped,0);
near(G.pasteEstimate(r.paste.areaMm2,0.125).grams,0.0673,0.0001); // 5 mil foil, 6.0 g/cm3
near(G.pasteEstimate(r.paste.areaMm2,0.125).volMm3,11.2218,0.001);
// known shapes: 2 x 1 mm rect + 1 mm circle (x3) + obround 2 x 1 + region 3 x 2 mm
r=G.analyse(mm("%ADD10R,2X1*%\n%ADD11C,1*%\n%ADD12O,2X1*%","D10*\nX1D03*\nD11*\nX1D03*\nX2D03*\nX3D03*\nD12*\nX4D03*\nG36*\nX0Y0D02*\nX30000Y0D01*\nX30000Y20000D01*\nX0Y20000D01*\nX0Y0D01*\nG37*"));
near(r.paste.areaMm2,2+3*Math.PI/4+(2-(4-Math.PI)/4)+6,1e-9);
near(G.pasteEstimate(1000,0.1,6).grams,0.6,1e-12);
console.log("gerber tests ok");
