import {cupOpen,cupPush,cupClose,cupFinish,playHome,homeStop} from "./cup.src.js";
export {cupOpen,cupPush,cupClose,cupFinish,playHome,homeStop};
import DiceBox from "@3d-dice/dice-box-threejs";
var box=null,busy=null,host=null;
export var lastErr="";
var broken=false,initP=null;
function mk(el,snd){
  var o={assetPath:"assets/",sounds:snd,volume:100,shadows:true,theme_surface:"taverntable",theme_customColorset:{name:"nv",foreground:"#fff0b0",background:"#8a5518",outline:"#2a1503",texture:"none",material:"plastic"},theme_material:"plastic",baseScale:140,light_intensity:1.3,gravity_multiplier:220,strength:2,onRollComplete:function(){}};
  var b=new DiceBox("#"+el.id,o);return b;
}
function init(el){
  if(broken)return Promise.reject(new Error("broken"));
  if(initP)return initP;
  box=mk(el,true);
  initP=Promise.resolve().then(function(){return box.initialize();}).catch(function(e){
    lastErr=String(e&&e.message||e);
    try{el.innerHTML="";}catch(x){}
    box=mk(el,false);
    return Promise.resolve().then(function(){return box.initialize();});
  }).catch(function(e){lastErr=String(e&&e.message||e);broken=true;box=null;throw e;});
  return initP;
}
export function play(el,sides,val,done){
  var fin=false,end=function(ok){if(fin)return;fin=true;done(ok!==false);};
  var fail=function(){end(false);};
  init(el).then(function(){
    var p;
    if(sides===100&&Array.isArray(val))val=val[0];
    if(Array.isArray(val)){
      p=box.roll(val.length+"d"+sides+"@"+val.join(","));
    }else if(sides===100){
      var u=val%10,t=Math.floor(val/10)%10*10;
      p=box.roll("1d100@"+t).then(function(){});
      setTimeout(function(){box.add("1d10@"+(u===0?10:u));},150);
    }else p=box.roll("1d"+sides+"@"+val);
    p.then(function(){setTimeout(end,500);}).catch(fail);
    setTimeout(end,7000);
  }).catch(fail);
}
export function stop(){try{box&&box.clearDice();}catch(e){}}

export function playFree(el,sides,n,done){
  var fin=false,end=function(v){if(fin)return;fin=true;done(v);};
  init(el).then(function(){
    box.roll(n+"d"+sides).then(function(r){var v=[];try{r.sets.forEach(function(s){s.rolls.forEach(function(x){v.push(x.value);});});}catch(e){}
      setTimeout(function(){end(v);},500);}).catch(function(){end(null);});
    setTimeout(function(){end(null);},9000);
  }).catch(function(){end(null);});
}
