import {cupOpen,cupPush,cupClose,cupFinish} from "./cup.src.js";
export {cupOpen,cupPush,cupClose,cupFinish};
import DiceBox from "@3d-dice/dice-box-threejs";
var box=null,busy=null,host=null;
function init(el){
  if(box)return box.__p;
  box=new DiceBox("#"+el.id,{assetPath:"assets/",sounds:true,volume:100,shadows:true,theme_customColorset:{name:"nv",foreground:"#fff0b0",background:"#8a5518",outline:"#2a1503",texture:"none",material:"wood"},theme_material:"wood",baseScale:140,light_intensity:1.3,gravity_multiplier:220,strength:2,onRollComplete:function(){}});
  box.__p=box.initialize();return box.__p;
}
export function play(el,sides,val,done){
  var fin=false,end=function(){if(fin)return;fin=true;done();};
  init(el).then(function(){
    var p;
    if(sides===100&&Array.isArray(val))val=val[0];
    if(Array.isArray(val)){
      p=box.roll(val.length+"d"+sides+"@"+val.join(","));
    }else if(sides===100){
      var u=val%10,t=Math.floor(val/10)%10*10;
      p=box.roll("1d100@"+t).then(function(){});
      box.add&&box.add("1d10@"+(u===0?10:u));
    }else p=box.roll("1d"+sides+"@"+val);
    p.then(function(){setTimeout(end,500);}).catch(end);
    setTimeout(end,7000);
  }).catch(end);
}
export function stop(){try{box&&box.clearDice();}catch(e){}}
