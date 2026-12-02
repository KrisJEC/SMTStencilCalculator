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
console.log("gerber tests ok");
