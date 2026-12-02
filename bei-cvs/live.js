// BEi-CVS UI LIVE 브릿지 (개발용, Windows PC 브라우저) — 목업 없이 연결된 모듈의 실데이터만 표시
// 측정 모듈 → HiveMQ(wss:8884) → 이 페이지. 접속 정보는 이 PC 브라우저 localStorage에만 저장(저장소에 넣지 않음).
// 컨트롤러(Pi) 역할 임시 대행: DETECT 중 vt 스트림에서 사이클별 최댓값 → 1·2번 제외 평균 = Vpeak, 이력은 이 브라우저에 저장.
// ponytail: 클라우드 브로커·인터넷 의존(개발 단계). 현장은 로컬 Mosquitto(Pi)로 host만 교체. Level 경계는 임시 th.
(function(){
 const KEY='beicvs_mqtt', OFFMS=15000, MAXDEV=5,
  SEND=/^(DETECT_START|DETECT_STOP|REBOOT|NAME:)/;   // 펌웨어 MQTT 명령: DETECT_START/STOP, NAME:, CFG:, WIFI:, OTA:, REBOOT
 // 접속 정보는 코드에 넣지 않음: LIVE 상자에 한 번 입력하면 이 PC 브라우저에 기억되고, 이후 열 때 자동 접속.
 let cli=null, cfg={}; try{cfg=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){}
 devs.length=0; AL.length=0;   // 목업 제거 — 연결된 기기만
 window.noDev=()=>'<div class=al1 style="padding:60px 0;text-align:center">'+(dash.lang=='ko'?'연결된 기기가 없습니다 (아래 LIVE에서 연결)':'No device connected')+'</div>';
 render();
 const box=document.createElement('div');
 box.style.cssText='position:fixed;left:8px;bottom:8px;z-index:9999;background:#12203c;color:#dbe6ff;font:12px sans-serif;padding:8px;border-radius:8px;display:flex;gap:4px;align-items:center;flex-wrap:wrap;max-width:620px';
 box.innerHTML='<b>LIVE</b><input id=lh placeholder="호스트 또는 wss://…:8884/mqtt" size=34><input id=lu placeholder=user size=10><input id=lp type=password placeholder=password size=10><button id=lc>Connect</button><span id=ls>끊김</span>';
 document.body.appendChild(box);
 const $$=id=>box.querySelector('#'+id), st=m=>$$('ls').textContent=m;
 $$('lh').value=cfg.h||'';$$('lu').value=cfg.u||'';$$('lp').value=cfg.p||'';

 const HK=hw=>'beicvs_h_'+hw;
 function newDev(hw){if(devs.length>=MAXDEV)return -1;let s=[];try{s=JSON.parse(localStorage.getItem(HK(hw))||'[]')}catch(e){}
  let logs=[];try{logs=JSON.parse(localStorage.getItem('beicvs_log_'+hw)||'[]')}catch(e){}
  devs.push({id:'BEi-'+hw,hw,name:'BEi-'+hw,on:true,conn:'ok',err:false,pv:1,pu:'d',vdc:.7,start:'06:00',alert:0,s,logs,buf:[],seen:Date.now()});return devs.length-1}
 const idx=hw=>{const i=devs.findIndex(d=>d.hw==hw);return i<0?newDev(hw):i};
 const idle=()=>!S.modal&&!S.editing;
 const sig=d=>[d.conn,d.on,d.meas,d.name,d.err,d.s.length,d.pu,d.pv,d.start].join();
 function upd(i,p){const d=devs[i],o=sig(d),was=d.conn;Object.assign(d,p);d.seen=Date.now();
  if(was=='ok'&&d.conn=='offline')addAl(i,'off');
  if(o!=sig(d)&&idle())render()}

 // 사이클별 최댓값 → 1·2번 제외 평균(Vpeak) → 이력 저장·Level 변화 알림
 // 사이클 수만큼 끝나면 즉시 확정(수동 시작은 기기가 계속 도므로 정지를 기다리지 않음). 우리가 시작한 측정이면 DETECT_STOP도 보냄.
 function finish(i){const d=devs[i],r=d.run;d.run=null;d.fin=true;
  const cy=d.cyc||dash.cycles,pk=r.pk.slice(0,cy);
  if(d.mine){d.mine=false;pub(d,'DETECT_STOP')}
  if(r.partial||pk.length<cy||pk.some(v=>v==null))return;   // 중간에 시작/중단/끊김 → 버림
  const c=pk.slice(dash.excl),v=+(c.reduce((a,b)=>a+b,0)/c.length).toFixed(3),lb=last(d);
  // 원시 로그(vt/it 1 Hz, MQTT로 받은 값) — 이 PC 브라우저에 저장, 로그 탭에서 CSV로 내려받기
  const ts=isoDT(null,true),nm=d.id+'_'+ts.replace(/[-: ]/g,'').replace(/^(\d{8})/,'$1_')+'.csv';
  d.logs=d.logs||[];d.logs.unshift({name:nm,date:ts,csv:'time_s,vt,it\n'+r.raw.map(x=>x.join(',')).join('\n')+'\n'});if(d.logs.length>60)d.logs.pop();
  try{localStorage.setItem('beicvs_log_'+d.hw,JSON.stringify(d.logs))}catch(e){}
  d.s.push(v);if(d.s.length>90)d.s.shift();d.lastm=isoDT();
  try{localStorage.setItem(HK(d.hw),JSON.stringify(d.s))}catch(e){}
  const la=level(v);if(lb!=null&&level(lb)!=la)addAl(i,'lvl',level(lb),la);
  if(d.alert&&la>=d.alert)addAl(i,'warn',la,d.alert);
  toast(d.name+': '+t('level')+' '+la)}
 function track(i,j){const d=devs[i],now=Date.now();
  if(j.mode=='DETECT'){
   const cy=d.cyc||dash.cycles;
   if(d.fin)return cy;   // 이번 측정은 이미 확정(기기가 아직 도는 중)
   if(!d.run)d.run={t0:now,pk:[],raw:[],partial:!d.had};
   const el=(now-d.run.t0)/1000,c=Math.floor(el*dash.freq/1000);
   d.run.pk[c]=Math.max(d.run.pk[c]==null?-1e9:d.run.pk[c],j.vt);d.run.raw.push([el.toFixed(1),j.vt,j.it]);
   if(c>=cy){finish(i);return cy}
   return c}
  d.fin=false;
  if(d.run)finish(i);
  return j.mode=='TRANSITION'?0:null}
 window.liveDl=()=>{const d=devs[S.logDev];if(!d||!S.sel.size)return toast(t('nosel'));
  (d.logs||[]).filter(l=>S.sel.has(l.name)).forEach(l=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([l.csv],{type:'text/csv'}));a.download=l.name;a.click()});
  S.sel.clear();render()};

 let nMsg=0,lastErr='';
 function onMsg(topic,buf){nMsg++;try{onMsg0(topic,buf)}catch(e){lastErr=e.message;console.error(e)}}
 function onMsg0(topic,buf){let j;try{j=JSON.parse(buf.toString().replace(/:\s*-?(nan|inf|infinity)\b/gi,':null'))}catch(e){return}
  const hw=topic.split('/')[1];
  if(topic.endsWith('/status')&&!devs.some(x=>x.hw==hw))return;   // 브로커에 남은(retain) 옛 기기 상태는 무시 — data가 실제로 오는 기기만 목록에 추가
  const i=idx(hw);if(i<0)return;
  const d=devs[i],name=j.name||d.name;
  if(topic.endsWith('/status')){upd(i,{name,conn:j.online?'ok':'offline'});return}
  d.buf.push({v:j.vt,it:j.it});if(d.buf.length>120)d.buf.shift();
  const meas=track(i,j);d.had=true;
  const p={name,conn:'ok',on:j.auto==1,meas,err:false,fwv:j.fw,ip:j.ip};   // on = 자동(예약) 측정 사용 여부
  if(j.unit!=null){p.pu=j.unit==0?'d':'h';p.pv=j.per;p.start=j.start;p.cyc=j.cycles}
  upd(i,p)}

 const pub=(d,c)=>{if(cli&&cli.connected)cli.publish('proxi/'+d.hw+'/cmd',c)};
 // 예약 설정은 펌웨어의 CFG:<예약 0/1>,<단위 0=일/1=시간>,<주기>,<시작 HHMM>,<사이클 수>
 window.liveCfg=i=>{const d=devs[i];if(!d||!d.hw)return;const h=(d.start||'06:00').replace(':','');
  pub(d,'CFG:'+(d.on?1:0)+','+(d.pu=='d'?0:1)+','+d.pv+','+h+','+(d.cyc||dash.cycles))};
setInterval(()=>{if(cli&&cli.connected)st('연결됨 · 수신 '+nMsg+'건 · 기기 '+devs.length+'대'+(lastErr?' · 오류: '+lastErr:''))},2000);
 window.liveSend=(i,c)=>{const d=devs[i];if(!d||!d.hw)return;
  if(c=='POWERON'||c=='POWEROFF')return liveCfg(i);   // UI의 ON/OFF = 예약 측정 사용 여부
  if(c=='DETECT_START')d.mine=true;   // 대시보드가 시작한 측정 → 사이클 수만큼 돌면 자동 정지
  if(SEND.test(c))pub(d,c)};
 setInterval(()=>{let ch=0;devs.forEach((d,i)=>{if(d.conn=='ok'&&Date.now()-d.seen>OFFMS){d.conn='offline';d.run=null;d.meas=null;addAl(i,'off');ch=1}});if(ch&&idle())render()},3000);
 $$('lc').onclick=()=>{
  cfg={h:$$('lh').value.trim(),u:$$('lu').value,p:$$('lp').value};
  try{localStorage.setItem(KEY,JSON.stringify(cfg))}catch(e){}
  if(cli)cli.end(true);
  st('연결 중…');
  const url=/^wss?:\/\//i.test(cfg.h)?cfg.h:'wss://'+cfg.h.replace(/[:\/].*$/,'')+':8884/mqtt';
  cli=mqtt.connect(url,{username:cfg.u,password:cfg.p,clientId:'beicvs-ui-'+Math.random().toString(16).slice(2,8),reconnectPeriod:5000,keepalive:15});
  cli.on('connect',()=>{st('연결됨 (모듈 대기)');nMsg=0;cli.subscribe(['proxi/+/data','proxi/+/status'])});
  cli.on('close',()=>st('끊김/재시도'));
  cli.on('error',e=>st('오류: '+e.message));
  cli.on('message',onMsg)};
 // 자동 접속: 같은 사이트의 기존 대시보드(../index.html)가 쓰는 접속 정보를 읽어 그대로 사용(이 파일에는 접속 정보를 넣지 않음).
 // 읽을 수 없으면(예: 파일로 직접 열기) 이 PC에 저장된 값, 그것도 없으면 LIVE 상자에 입력.
 const auto=()=>{if(cfg.h&&cfg.u)$$('lc').onclick()};
 fetch('../index.html',{cache:'no-store'}).then(r=>r.ok?r.text():Promise.reject()).then(t=>{
  const m=/MQTT_WS\s*=\s*'([^']+)'/.exec(t),u=/MQTT_USER\s*=\s*'([^']*)'/.exec(t),p=/MQTT_PASS\s*=\s*'([^']*)'/.exec(t);
  if(!(m&&u&&p))return Promise.reject();
  $$('lh').value=m[1];$$('lu').value=u[1];$$('lp').value=p[1];$$('lc').onclick()}).catch(auto);
})();
