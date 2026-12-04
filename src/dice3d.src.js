import {cupOpen,cupPush,cupClose,cupFinish,playHome,homeStop} from "./cup.src.js";
export {cupOpen,cupPush,cupClose,cupFinish,playHome,homeStop};
import DiceBox from "@3d-dice/dice-box-threejs";
DiceBox.prototype.loadAudio=function(u){
  return Promise.race([fetch(u).then(function(r){if(!r.ok)throw 0;return r.blob();}).then(function(b){var a=new Audio();a.preload="auto";a.src=URL.createObjectURL(b);return a;}),
    new Promise(function(r){setTimeout(function(){r(null);},2500);})]).catch(function(){return null;});
};
var unlocked=false;
export function unlockLib(){
  if(!box||unlocked)return;
  var all=[];try{Object.keys(box.sounds_dice||{}).forEach(function(k){all=all.concat(box.sounds_dice[k]||[]);});Object.keys(box.sounds_table||{}).forEach(function(k){all=all.concat(box.sounds_table[k]||[]);});}catch(e){}
  all=all.filter(Boolean);if(!all.length)return;unlocked=true;
  all.forEach(function(a){try{a.muted=true;var p=a.play();if(p&&p.then)p.then(function(){a.pause();a.currentTime=0;a.muted=false;}).catch(function(){a.muted=false;});}catch(e){a.muted=false;}});
}
var box=null,busy=null,host=null;
export var lastErr="";
var broken=false,initP=null;
function mk(el,snd){
  var o={assetPath:"assets/",sounds:snd,volume:100,shadows:true,theme_surface:"taverntable",theme_customColorset:{name:"nv",foreground:"#fff0b0",background:"#8a5518",outline:"#2a1503",texture:"none",material:"plastic"},theme_material:"plastic",baseScale:140,light_intensity:1.3,gravity_multiplier:400,strength:2,onRollComplete:function(){}};
  var b=new DiceBox("#"+el.id,o);return b;
}
function init(el){
  if(broken)return Promise.reject(new Error("broken"));
  if(initP)return initP;
  box=mk(el,true);
  initP=Promise.race([Promise.resolve().then(function(){return box.initialize();}).then(function(r){try{(box.world.contactmaterials||[]).forEach(function(c){c.friction=Math.max(c.friction,0.9);c.restitution=Math.min(c.restitution,0.4);});}catch(e){}return r;}),new Promise(function(_,rej){setTimeout(function(){rej(new Error("init timeout"));},3000);})])
    .catch(function(e){lastErr=String(e&&e.message||e);broken=true;box=null;throw e;});
  return initP;
}
export function play(el,sides,val,done){
  var fin=false,end=function(ok){if(fin)return;fin=true;done(ok!==false);};
  var fail=function(){end(false);};
  var wd=setTimeout(fail,8000);
  init(el).then(function(){clearTimeout(wd);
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
export function _box(){return box;}
