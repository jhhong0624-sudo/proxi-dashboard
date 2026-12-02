// BEi-CVS UI LIVE 브릿지 (개발용, Windows PC 브라우저)
// 측정 모듈 → HiveMQ(wss:8884) → 이 페이지. 접속 정보는 이 PC의 localStorage에만 저장(저장소에 넣지 않음).
// ponytail: 인터넷+클라우드 브로커 의존(개발 단계). 현장은 로컬 Mosquitto(Pi)로 host만 교체.
(function(){
 const KEY='beicvs_mqtt', OFFMS=15000, SEND=/^(POWERON|POWEROFF|DETECT_START|DETECT_STOP|REBOOT|SCHEDEN:|SCHED:|TIMERSET:|NAME:|SETTIME:)/;
 let cli=null, cfg={}; try{cfg=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){}
 const box=document.createElement('div');
 box.style.cssText='position:fixed;left:8px;bottom:8px;z-index:9999;background:#12203c;color:#dbe6ff;font:12px sans-serif;padding:8px;border-radius:8px;display:flex;gap:4px;align-items:center;flex-wrap:wrap;max-width:620px';
 box.innerHTML='<b>LIVE</b><input id=lh placeholder="xxxx.s1.eu.hivemq.cloud" size=30><input id=lu placeholder=user size=10><input id=lp type=password placeholder=password size=10><button id=lc>Connect</button><span id=ls>끊김</span>';
 document.body.appendChild(box);
 const $$=id=>box.querySelector('#'+id), st=m=>$$('ls').textContent=m;
 $$('lh').value=cfg.h||'';$$('lu').value=cfg.u||'';$$('lp').value=cfg.p||'';
 const idx=hw=>{let i=devs.findIndex(d=>d.hw==hw);if(i<0){i=devs.findIndex(d=>!d.hw);if(i<0)return -1;devs[i].hw=hw;devs[i].buf=[]}return i};
 const idle=()=>!S.modal&&!S.editing;
 const sig=d=>[d.conn,d.on,d.meas,d.name,d.err].join();
 function upd(i,p){const d=devs[i],o=sig(d);Object.assign(d,p);d.seen=Date.now();if(o!=sig(d)&&idle())render()}
 function onMsg(topic,buf){let j;try{j=JSON.parse(buf.toString().replace(/:\s*-?(nan|inf|infinity)\b/gi,':null'))}catch(e){return}
  const hw=topic.split('/')[1],i=idx(hw);if(i<0)return;
  const common={id:'BEi-'+hw,name:j.name||devs[i].name};
  if(topic.endsWith('/status')){upd(i,Object.assign(common,{conn:j.online?'ok':'offline'}));return}
  const b=devs[i].buf;b.push({v:j.vt,it:j.it});if(b.length>120)b.shift();
  const busy=j.mode=='DETECT'||j.mode=='TRANSITION';
  upd(i,Object.assign(common,{conn:'ok',on:!j.poweroff,meas:busy?0:null,err:false,fwv:j.fw,ip:j.ip}))}
 window.liveSend=(i,c)=>{const d=devs[i];if(!cli||!cli.connected||!d||!d.hw||!SEND.test(c))return;cli.publish('proxi/'+d.hw+'/cmd',c)};
 setInterval(()=>{let ch=0;devs.forEach(d=>{if(d.hw&&d.conn=='ok'&&Date.now()-d.seen>OFFMS){d.conn='offline';ch=1}});if(ch&&idle())render()},3000);
 $$('lc').onclick=()=>{
  cfg={h:$$('lh').value.trim(),u:$$('lu').value,p:$$('lp').value};
  try{localStorage.setItem(KEY,JSON.stringify(cfg))}catch(e){}
  if(cli)cli.end(true);
  AL.length=0;devs.forEach(d=>{if(!d.hw){d.conn='offline';d.on=false;d.err=false}});render();
  st('연결 중…');
  cli=mqtt.connect('wss://'+cfg.h+':8884/mqtt',{username:cfg.u,password:cfg.p,clientId:'beicvs-ui-'+Math.random().toString(16).slice(2,8),reconnectPeriod:5000});
  cli.on('connect',()=>{st('연결됨 (모듈 대기)');cli.subscribe(['proxi/+/data','proxi/+/status'])});
  cli.on('close',()=>st('끊김/재시도'));
  cli.on('error',e=>st('오류: '+e.message));
  cli.on('message',onMsg)};
})();
