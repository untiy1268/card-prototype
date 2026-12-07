"use strict";

const CONFIG = {
  handLimit: 6, drawLimit: 12, deckDiscardsCost: 10,
  baseManaPercentRecovery: 10, manaUlcerDecay: 30,
  stressCalm: 75, stressExcited: 125,
  stressCalmHitBonus: 10, stressCalmCritReduction: 15,
  stressExcitedDamage: 20, stressExcitedEvasion: 15,
  hitHitStressRise: 18, hitPlayerAttackStressFall: 12,
  evadeStressRecovery: 10, healStressRecovery: 10,
  randomStatDeviation: 0.10, enemyMaxCount: 3,
};

const weapons = {
  blade: {
    name:"강철 장검", preempt:{name:"선제 공격",cost:3,type:"attack",target:"enemy",actions:[{type:"attack",damage:"40",scale:"atk",hits:1,ignoreDefense:false}]},
    cards:[
      {id:"b1",name:"공격 베기",cost:3,type:"attack",target:"enemy",actions:[{type:"attack",damage:"30",scale:"atk",hits:2,random:"±10%"}]},
      {id:"b2",name:"강한 찌르기",cost:4,type:"attack",target:"enemy",actions:[{type:"attack",damage:"70",scale:"atk",hits:1,critBonus:20}]},
      {id:"b3",name:"방어 자세",cost:2,type:"guard",target:"self",actions:[{type:"guard",amount:35},{type:"buff",status:"charge",amount:10}]},
      {id:"b4",name:"회피 이동",cost:2,type:"evasion",target:"self",actions:[{type:"evade",amount:25},{type:"move",effect:"nextToBack"}]},
      {id:"b5",name:"출혈 베기",cost:5,type:"attack",target:"enemy",actions:[{type:"attack",damage:"55",scale:"atk",hits:1},{type:"debuff",status:"bleed",amount:8}]},
      {id:"b6",name:"방어 유지",cost:3,type:"guard",target:"self",actions:[{type:"guard",amount:50}]},
      {id:"b7",name:"검기 공격",cost:6,type:"attack",target:"enemy",actions:[{type:"attack",damage:"35",scale:"atk",hits:2,ignoreDefense:true}]},
      {id:"b8",name:"충전 증가",cost:2,type:"buff",target:"self",actions:[{type:"buff",status:"charge",amount:20}]},
      {id:"b9",name:"회피와 공명",cost:4,type:"evasion",target:"self",actions:[{type:"evade",amount:45},{type:"buff",status:"resonance",amount:8}]},
    ]
  },
  tome: {
    name:"불꽃 서책", preempt:{name:"선제 공격",cost:3,type:"attack",target:"enemy",actions:[{type:"attack",damage:"38",scale:"magic",hits:1,ignoreDefense:false}]},
    cards:[
      {id:"t1",name:"불꽃 공격",cost:2,type:"attack",target:"enemy",actions:[{type:"attack",damage:"24",scale:"magic",hits:1},{type:"debuff",status:"ignite",amount:8}]},
      {id:"t2",name:"반복 섬광",cost:5,type:"attack",target:"enemy",actions:[{type:"attack",damage:"18",scale:"magic",hits:3,random:"±5%"}]},
      {id:"t3",name:"점화 부여",cost:3,type:"debuff",target:"enemy",actions:[{type:"debuff",status:"ignite",amount:18}]},
      {id:"t4",name:"회복 치료",cost:4,type:"item",target:"self",actions:[{type:"heal",amount:30},{type:"stress",amount:-20}]},
      {id:"t5",name:"공포와 표식",cost:3,type:"debuff",target:"enemy",actions:[{type:"debuff",status:"fear",amount:12},{type:"debuff",status:"mark",amount:20}]},
      {id:"t6",name:"균열 부여",cost:4,type:"debuff",target:"enemy",actions:[{type:"debuff",status:"crack",amount:10}]},
      {id:"t7",name:"독 부여",cost:3,type:"debuff",target:"enemy",actions:[{type:"debuff",status:"poison",amount:12}]},
      {id:"t8",name:"공명 증가",cost:2,type:"buff",target:"self",actions:[{type:"buff",status:"resonance",amount:12},{type:"move",effect:"delayOne"}]},
      {id:"t9",name:"강한 마법 공격",cost:7,type:"attack",target:"enemy",actions:[{type:"attack",damage:"90",scale:"magic",hits:1,ignoreDefense:true},{type:"heal",amount:15}]},
    ]
  }
};

const enemyTemplates = [
  {name:"늑대 병사",hp:180,atk:19,magic:10,defense:8,hit:92,evasion:14,crit:8,patterns:{
    calm:[["slash",1],["guard",.7],["mark",.3]],
    normal:[["slash",1.2],["bleed",.8],["guard",.5]],
    excited:[["fury",1.4],["slash",1],["crack",.6]]
  }},
  {name:"독거미",hp:155,atk:15,magic:18,defense:5,hit:94,evasion:24,crit:12,patterns:{
    calm:[["poison",1],["slow",.7]],
    normal:[["poison",1],["bite",1]],
    excited:[["fury",1],["poison",1.3],["bite",.8]]
  }},
  {name:"강철 골렘",hp:260,atk:25,magic:13,defense:18,hit:88,evasion:5,crit:5,patterns:{
    calm:[["guard",1],["slam",.8]],
    normal:[["slam",1.2],["mark",.8]],
    excited:[["fury",1.4],["slam",1],["guard",.4]]
  }}
];

let state = {};
let selectedCardId = null;
let discardMode = false;
let executing = false;

function rand(min,max){ return Math.random()*(max-min)+min; }
function rollFactor(){ return rand(1-CONFIG.randomStatDeviation,1+CONFIG.randomStatDeviation); }
function stressZone(unit){ return unit.stress<75?"calm":unit.stress>=125?"excited":"normal"; }
function zoneKo(zone){ return zone==="calm"?"침착":zone==="excited"?"흥분":"정상"; }

function makeUnit(template){
  const f=template;
  const hp=Math.round(f.hp*rollFactor());
  const manaMax=100;
  return {
    name:f.name, hp, maxHp:hp,
    mana:manaMax,manaMax,stress:100,ulcer:0,
    atk:Math.round(f.atk*rollFactor()), magic:Math.round(f.magic*rollFactor()),
    defense:Math.round(f.defense*rollFactor()), hit:Math.round(f.hit*rollFactor()),
    evasion:Math.round(f.evasion*rollFactor()), crit:Math.round(f.crit*rollFactor()),
    critDamage:1.5,guard:0,evade:0,status:{},template:f
  };
}

function init(){
  state={turn:1,phase:"place",won:false,gameOver:false,resultShown:false,
    player:{
      name:"탐험가",hp:320,maxHp:320,mana:100,manaMax:100,stress:100,ulcer:0,
      atk:48,magic:42,defense:12,hit:100,evasion:12,crit:12,critDamage:1.5,
      guard:0,evade:0,status:{charge:0,resonance:0},cardsUsed:0
    },
    enemies:makeEnemies(),deck:[],discard:[],hand:[],timeline:[],preemptCard:null,log:[]
  };
  const deck=[...weapons.blade.cards.map(c=>({...c,weapon:"blade"})),...weapons.tome.cards.map(c=>({...c,weapon:"tome"}))];
  state.deck=shuffle(deck);
  drawHand();
  state.turn=1;
  setupTimeline();
  render();
  log("전투 시작. 손패 카드를 칸에 배치하세요.","info");
}

function makeEnemies(){
  const count=2+Math.floor(Math.random()*2);
  return shuffle([...enemyTemplates]).slice(0,count).map(t=>{
    const u=makeUnit(t);
    u.maxHp=u.hp;
    u.zoneStart=stressZone(u);
    u.cardNo=0;
    return u;
  });
}

function shuffle(a){ const r=[...a]; for(let i=r.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[r[i],r[j]]=[r[j],r[i]];} return r; }

function drawHand(){
  while(state.hand.length<CONFIG.handLimit && state.hand.length<CONFIG.drawLimit){
    if(!state.deck.length){
      if(!state.discard.length) break;
      state.deck=shuffle(state.discard);
      state.discard=[];
    }
    state.hand.push(state.deck.shift());
  }
}

function allocEnemyCards(){
  const alive=state.enemies.filter(e=>e.hp>0);
  if(!alive.length) return [];
  const result=[];
  for(let i=0;i<CONFIG.enemyMaxCount;i++){
    result.push(alive[Math.floor(Math.random()*alive.length)]);
  }
  return result;
}

function enemyCard(enemy){
  enemy.cardNo++;
  const zone=enemy.zoneStart||stressZone(enemy);
  const table=enemy.template.patterns[zone];
  let candidates=table.map(x=>({id:x[0],weight:x[1]}));
  if(state.turn%3===1) candidates=[...candidates,...(table.slice(0,1).map(x=>({id:x[0],weight:1.5})))];
  let total=candidates.reduce((n,c)=>n+c.weight,0),r=Math.random()*total,pick=candidates[candidates.length-1].id;
  for(const c of candidates){r-=c.weight;if(r<=0){pick=c.id;break;}}
  const names={slash:"참격",guard:"방어",mark:"표식 부여",bleed:"출혈 공격",fury:"연속 공격",crack:"균열 공격",poison:"독 부여",slow:"약한 균열",bite:"물기 공격",slam:"강한 공격"};
  const costs={slash:3,guard:2,mark:4,bleed:4,fury:6,crack:5,poison:3,slow:3,bite:4,slam:5};
  const cost=costs[pick]||3;
  return {id:"enemy-"+enemy.cardNo+"-"+pick,name:names[pick],cost,type:pick==="guard"?"guard":"attack",target:"player",enemy,pattern:pick,
    actions:[enemyAction(pick,cost)]};
}

function enemyAction(pattern,cost){
  const map={
    slash:{type:"attack",damage:"70",scale:"atk",hits:1},
    fury:{type:"attack",damage:"55",scale:"atk",hits:2},
    bite:{type:"attack",damage:"60",scale:"magic",hits:1}
  };
  if(pattern==="guard") return {type:"guard",amount:30};
  if(pattern==="mark") return {type:"debuff",status:"mark",amount:14};
  if(pattern==="bleed") return {type:"attack",damage:"45",scale:"atk",hits:1};
  if(pattern==="crack") return {type:"attack",damage:"50",scale:"magic",hits:1};
  if(pattern==="poison") return {type:"debuff",status:"poison",amount:10};
  if(pattern==="slow") return {type:"debuff",status:"crack",amount:8};
  if(pattern==="slam") return {type:"attack",damage:"75",scale:"atk",hits:1,ignoreDefense:false};
  if(map[pattern]) return map[pattern];
  return {type:"attack",damage:"55",scale:"atk",hits:1};
}

function startTurn(){
  if(executing||state.gameOver) return;
  if(!state.timeline.filter(s=>s.side==="player"&&s.card&&!s.card.preempt).length&&state.turn>1){
    toast("플레이어 칸에 카드를 최소 한 장 배치하세요.");
    return;
  }
  updateManaStart(state.player);
  state.enemies.forEach(e=>{if(e.hp>0) updateManaStart(e)});
  executing=true;state.phase="execute";
  reassignDeadEnemyCards();
  state.timeline.forEach((slot,i)=>{
    slot.order=(slot.card.alwaysLast?i+100:(slot.side==="player"&&slot.preempt?-10:i));
  });
  state.timeline.sort((a,b)=>(a.order??a.index)-(b.order??b.index));
  executeTimeline(state.turn===1&&state.preemptCard?-1:0);
}

function updateManaStart(unit){
  const pct=(unit.mana/unit.manaMax)*100;
  if(pct<100){
    const recovery=10*(1-unit.ulcer/100);
    unit.mana=Math.min(unit.manaMax,unit.mana+unit.manaMax*recovery/100);
  }else if(pct>100){
    unit.mana=Math.max(unit.mana,unit.mana-(unit.mana-unit.manaMax)*.1);
  }
  const after=(unit.mana/unit.manaMax)*100;
  if(after>100){
    const excess=after-100;
    unit.ulcer=Math.max(unit.ulcer,excess);
  }else if(unit.ulcer>0){
    unit.ulcer=Math.max(0,unit.ulcer-CONFIG.manaUlcerDecay);
  }
  unit.ulcer=Math.max(0,unit.ulcer);
}

function executeTimeline(index){
  if(index===-1&&state.turn===1&&state.preemptCard){
    const target=state.enemies.find(e=>e.hp>0)||null;
    log(`선제공격 · ${state.preemptCard.name} 발동`,"info");
    executeCard(state.preemptCard,"player",target,()=>{
      setTimeout(()=>executeTimeline(0),350);
    });
    return;
  }
  if(index>=state.timeline.length){
    finishTurn();
    return;
  }
  reassignDeadEnemyCards();
  document.querySelectorAll(".slot").forEach(s=>s.classList.remove("active"));
  const dom=document.querySelector(`.slot[data-index="${index}"]`);
  if(dom) dom.classList.add("active");
  const slot=state.timeline[index];
  if(slot.card && slot.side==="enemy"&&slot.enemy?.hp<=0){
    setTimeout(()=>executeTimeline(index+1),180);return;
  }
  if(slot.card && slot.side==="player"&&state.player.hp<=0){
    setTimeout(()=>executeTimeline(index+1),180);return;
  }
  log(`${slot.side==="enemy"?"적":"플레이어"} · ${slot.card.name} 발동`,"info");
  executeCard(slot.card,slot.side,slot.side==="enemy"?slot.enemy:slot.targetEnemy,()=>{
    setTimeout(()=>executeTimeline(index+1),350);
  });
}

function executeCard(card,side,enemy,done){
  const actor=side==="player"?state.player:enemy;
  const mark=actor.status?.mark||0;
  if(mark>=30&&side==="enemy"){
    log(`${actor.name}은 표식에 의해 잠시 경직되었다.`,"bad");
  }
  let i=0;
  function next(){
    if(i>=card.actions.length||state.gameOver||state.player.hp<=0){
      done();return;
    }
    const action=card.actions[i++];
    performAction(action,side,enemy);
    setTimeout(next,170);
  }
  next();
}

function performAction(action,side,enemy){
  const actor=side==="player"?state.player:enemy;
  const target=side==="player"
    ?(enemy?.hp>0?enemy:selectedEnemyForCard())
    :state.player;
  playActionMotion(action,side,enemy);
  if(action.type==="attack"){
    const victim=side==="player"?target:state.player;
    if(!victim||victim.hp<=0) return;
    const hits=action.hits||1;
    for(let h=0;h<hits;h++){
      if(victim.hp<=0) break;
      hitEntity(actor,victim,action,side==="player");
    }
  }else if(action.type==="guard"){
    actor.guard+=action.amount;
  }else if(action.type==="evade"){
    actor.evade+=action.amount;
  }else if(action.type==="heal"){
    actor.hp=Math.min(actor.maxHp,actor.hp+action.amount);
  }else if(action.type==="stress"){
    actor.stress=Math.max(0,Math.min(200,actor.stress+(action.amount||0)));
  }else if(action.type==="buff"){
    actor.status=actor.status||{};
    actor.status[action.status]=(actor.status[action.status]||0)+action.amount;
  }else if(action.type==="debuff"){
    const victim=side==="player"?target:state.player;
    if(!victim||victim.hp<=0) return;
    applyStatus(victim,action.status,action.amount);
  }else if(action.type==="move"){
    // 구현된 카드별 순서 효과는 배치 단계에서 재배치 유틸로 처리
  }
  render();
  checkBattleEnd();
}

let cardTargetEnemy=null;
function selectedEnemyForCard(){ return cardTargetEnemy?.hp>0?cardTargetEnemy:state.enemies.find(e=>e.hp>0)||null; }

function playActionMotion(action,side,enemy){
  const playerGraphic=document.querySelector(".player-graphic");
  let enemyGraphic=null;
  if(enemy){
    const enemyIndex=state.enemies.indexOf(enemy);
    enemyGraphic=document.querySelectorAll(".enemy-graphic")[enemyIndex]||null;
  }else if(side==="player"){
    const target=selectedEnemyForCard();
    if(target){
      const targetIndex=state.enemies.indexOf(target);
      enemyGraphic=document.querySelectorAll(".enemy-graphic")[targetIndex]||null;
    }
  }

  const motionClass=action.type==="guard"?"guard-motion":
    action.type==="heal"?"heal-motion":"";

  if(side==="player"){
    if(action.type==="attack") playerGraphic?.classList.add("player-attack");
    else if(motionClass) playerGraphic?.classList.add(motionClass);
    if(action.type==="attack"||action.type==="debuff"){
      enemyGraphic?.classList.add(action.type==="attack"?"hit":"hit");
    }
  }else{
    if(action.type==="attack") enemyGraphic?.classList.add("enemy-attack");
    else if(motionClass) enemyGraphic?.classList.add(motionClass);
    if(action.type==="attack"||action.type==="debuff"){
      playerGraphic?.classList.add("hit");
    }
  }

  setTimeout(()=>{
    document.querySelectorAll(".character-graphic").forEach(el=>{
      el.classList.remove("player-attack","enemy-attack","hit","guard-motion","heal-motion");
    });
  },420);
}

function hitEntity(actor,victim,action,fromPlayer){
  const baseDamage=Number(action.damage)||0;
  const scale=(action.scale==="magic"?actor.magic:actor.atk);
  let damage=baseDamage+scale*.75;
  if(fromPlayer && actor.status?.charge>0){
    const consumed=Math.min(5,actor.status.charge);
    damage*=1+(consumed/10);
    actor.status.charge-=consumed;
  }
  if(fromPlayer && actor.status?.resonance>0){
    const consumed=Math.min(4,actor.status.resonance);
    damage+=consumed;
    actor.status.resonance-=consumed;
  }
  if(actor.stress>=125) damage*=1+CONFIG.stressExcitedDamage/100;
  if(actor.stress<75) damage*=1-CONFIG.stressCalmCritReduction/100;

  let hit=actor.hit-victim.evasion-victim.evade;
  if(actor.stress<75) hit+=CONFIG.stressCalmHitBonus;
  if(actor.stress>=125) hit-=CONFIG.stressExcitedEvasion;
  let avoided=hit<=0;
  if(hit>=100) avoided=false;
  else if(hit<100&&!avoided) avoided=Math.random()*100>hit;
  if(avoided){
    consumeEvade(victim);
    log(`${victim.name}이(가) 회피했다.`,"good");
    victim.stress=Math.max(0,victim.stress-10);
    return;
  }
  if(victim.evade>0) victim.evade-=1;

  let crit=(Math.random()*100<(actor.crit-(actor.stress<75?CONFIG.stressCalmCritReduction:0)));
  if(crit) damage*=actor.critDamage;
  if(!action.ignoreDefense) damage-=victim.defense;
  damage=Math.max(1,Math.round(damage));

  victim.hp=Math.max(0,victim.hp-damage);
  victim.stress=Math.min(200,victim.stress+CONFIG.hitHitStressRise);
  actor.stress=Math.max(0,actor.stress-CONFIG.hitPlayerAttackStressFall);
  log(`${actor.name} → ${victim.name}: ${damage} 피해${crit?" (치명)":""}${action.ignoreDefense?" [방어무시]":""}`,"bad");
  applyHitStatus(victim);
  checkBattleEnd();
}

function consumeEvade(victim){
  if(victim.evade>0) victim.evade=Math.max(0,victim.evade-10);
}

function applyStatus(unit,status,amount){
  unit.status=unit.status||{};
  unit.status[status]=(unit.status[status]||0)+amount;
  log(`${unit.name}에 ${statusName(status)} ${amount} 중첩`,"bad");
}
function statusName(s){return {ignite:"점화",bleed:"출혈",crack:"균열",poison:"독",fear:"공포",return:"반환",mark:"표식",charge:"충전",resonance:"공명"}[s]||s;}

function applyHitStatus(victim){
  if(victim.status?.crack){
    const dmg=victim.status.crack;
    victim.hp=Math.max(0,victim.hp-dmg);
    victim.status.crack-=Math.max(1,Math.floor(victim.status.crack/4));
  }
  if(victim.status?.mark>=30){
    victim.status.mark-=15;
  }
}

function finishTurn(){
  if(checkBattleEnd()) return;
  tickEndStatuses();
  if(checkBattleEnd()) return;
  state.player.cardsUsed=0;
  state.player.guard=0;
  state.enemies.forEach(e=>{ if(e.hp>0){e.guard=0;e.zoneStart=stressZone(e);} });
  drawHand();
  state.turn++;
  setupTimeline();
  executing=false;
  state.phase="place";
  log(`턴 ${state.turn} 준비`,"info");
  render();
  checkBattleEnd();
}

function tickEndStatuses(){
  const units=[state.player,...state.enemies.filter(e=>e.hp>0)];
  units.forEach(u=>{
    u.status=u.status||{};
    if(u.status.ignite){u.hp=Math.max(0,u.hp-u.status.ignite);u.status.ignite=Math.round(u.status.ignite*1.5*.9);}
    if(u.status.poison){u.hp=Math.max(0,u.hp-u.status.poison);u.status.poison=Math.max(0,u.status.poison-Math.max(1,Math.floor(u.status.poison/3)));}
  });
  log("턴 종료 상태효과 처리","info");
  checkBattleEnd();
}

function setupTimeline(){
  if(checkBattleEnd()) return;
  const chosen=allocEnemyCards();
  let sides=shuffle(["enemy","enemy","enemy","player","player","player"]);
  for(let attempt=0;attempt<20;attempt++){
    let found=false;
    for(let i=2;i<sides.length;i++){
      if(sides[i]==="enemy"&&sides[i-1]==="enemy"&&sides[i-2]==="enemy"){
        found=true;
        const swapIndex=sides.findIndex((side,j)=>j>=i-1&&side==="player");
        if(swapIndex>=0) [sides[i],sides[swapIndex]]=[sides[swapIndex],sides[i]];
        break;
      }
    }
    if(!found) break;
  }
  let enemyIndex=0;
  let timeline=sides.map((side,i)=>{
    if(side==="enemy"){
      const enemy=chosen[enemyIndex++]||chosen[0];
      return {side:"enemy",enemy,card:enemy?enemyCard(enemy):null,order:i,index:i};
    }
    return {side:"player",enemy:null,card:null,order:i,index:i};
  });
  state.timeline=timeline;
  if(state.turn===1){
    state.preemptCard={...weapons.blade.preempt,preempt:true};
  }else{
    state.preemptCard=null;
  }
}

function enforceSidePattern(){
  for(let i=2;i<state.timeline.length;i++){
    if(state.timeline[i].side===state.timeline[i-1].side&&state.timeline[i].side===state.timeline[i-2].side){
      const j=i===2?i+1:i-1;
      if(j>=0&&j<state.timeline.length){
        [state.timeline[i].side,state.timeline[j].side]=[state.timeline[j].side,state.timeline[i].side];
      }
    }
  }
  let ec=state.timeline.filter(s=>s.side==="enemy").length;
  if(ec!==3){
    const playerSlots=state.timeline.map((s,i)=>({s,i})).filter(x=>x.s.side==="player");
    const enemySlots=state.timeline.map((s,i)=>({s,i})).filter(x=>x.s.side==="enemy");
    if(ec<3){
      for(const entry of playerSlots){
        if(ec>=3) break;
        entry.s.side="enemy";
        ec++;
      }
    }else{
      for(const entry of enemySlots){
        if(ec<=3) break;
        entry.s.side="player";
        ec--;
      }
    }
  }
  while(state.timeline.filter(s=>s.side==="enemy").length>3){
    const enemyEntry=state.timeline.find(s=>s.side==="enemy");
    enemyEntry.side="player";
  }
  while(state.timeline.filter(s=>s.side==="enemy").length<3){
    const playerEntry=state.timeline.find(s=>s.side==="player");
    if(!playerEntry) break;
    playerEntry.side="enemy";
  }
  ensureEnemySlotsHaveCards();
}

function ensureEnemySlotsHaveCards(){
  const alive=state.enemies.find(e=>e.hp>0);
  if(!alive){
    state.timeline.forEach(slot=>{
      if(slot.side==="enemy"){slot.side="player";slot.card=null;slot.enemy=null;}
    });
  }
  state.timeline.forEach(slot=>{
    if(slot.side==="enemy"){
      if(!slot.card){
        slot.enemy=alive;
        slot.card=enemyCard(alive);
      }
      slot.enemy=slot.enemy||alive;
    }
  });
  const playerSlots=state.timeline.filter(s=>s.side==="player");
  state.timeline.forEach((slot,i)=>{slot.index=i});
}

function reassignDeadEnemyCards(){
  const alive=state.enemies.filter(enemy=>enemy.hp>0);
  if(!alive.length){
    state.timeline.forEach(slot=>{
      if(slot.side==="enemy"){
        slot.side="player";
        slot.card=null;
        slot.enemy=null;
      }
    });
    return;
  }
  state.timeline.forEach(slot=>{
    if(slot.side==="enemy"){
      if(!slot.enemy||slot.enemy.hp<=0||slot.card?.enemy?.hp<=0){
        slot.enemy=alive[Math.floor(Math.random()*alive.length)];
        slot.card=enemyCard(slot.enemy);
      }
    }
  });
}

function render(){
  document.getElementById("turnNo").textContent=state.turn;
  renderPlayer();
  renderPortraits();
  renderEnemies();
  renderTimeline();
  renderHand();
  renderLog();
  const btn=document.getElementById("startBtn");
  btn.disabled=executing||state.gameOver;
  btn.textContent=executing?"진행 중":state.gameOver?"전투 종료":"턴 시작";
  document.getElementById("discardBtn").classList.toggle("active",discardMode);
  document.getElementById("discardBtn").textContent=discardMode?"버릴 카드 선택":"손패 버리기 모드";
}

function renderPlayer(){
  const p=state.player;
  document.getElementById("playerUnit").innerHTML=`
    <div class="unit-name"><strong>${p.name}</strong><span>${zoneKo(stressZone(p))}</span></div>
    <div class="bar hp-bar"><div style="width:${p.hp/p.maxHp*100}%"></div></div>
    <div class="stat-grid">
      <span>HP <b>${p.hp}/${p.maxHp}</b></span>
      <span>마나 <b>${Math.round(p.mana/p.manaMax*100)}%</b></span>
      <span>공격 <b>${p.atk}</b></span>
      <span>마력 <b>${p.magic}</b></span>
      <span>방어 <b>${p.defense}</b></span>
      <span>명중 <b>${p.hit}%</b></span>
      <span>회피 <b>${p.evasion+p.evade}%</b></span>
      <span>치명 <b>${p.crit}%</b></span>
      <span>스트레스 <b>${p.stress}</b></span>
      <span>울렁증 <b>${Math.round(p.ulcer)}</b></span>
    </div>
    <div class="bar stress-bar"><div style="width:${Math.min(100,p.stress/200*100)}%"></div></div>
    <div class="bar mana-bar"><div style="width:${Math.min(100,p.mana/p.manaMax*100)}%"></div></div>
    ${statusTags(p)}
  `;
}

function statusTags(unit){
  const entries=Object.entries(unit.status||{}).filter(([,v])=>v>0);
  if(!entries.length) return "";
  return `<div class="status-tags">${entries.map(([k,v])=>`<span class="tag">${statusName(k)} ${v}</span>`).join("")}</div>`;
}

function renderPortraits(){
  const enemyPortraits=document.getElementById("enemyPortraits");
  if(!enemyPortraits) return;
  enemyPortraits.innerHTML=state.enemies.map((enemy,i)=>`
    <div class="portrait-unit">
      <strong>${enemy.name}</strong>
      <div class="character-graphic enemy-graphic ${enemy.hp<=0?"dead":""}" aria-label="${enemy.name}">♟</div>
    </div>
  `).join("");
}

function renderEnemies(){
  document.getElementById("enemyRow").innerHTML=state.enemies.map((e,i)=>`
    <div class="enemy-card ${e.hp<=0?"dead":""}" data-enemy="${i}">
      <div class="role">ENEMY ${i+1} · ${zoneKo(stressZone(e))}</div>
      <div class="unit-name"><strong>${e.name}</strong><span>${e.hp}/${e.maxHp}</span></div>
      <div class="bar hp-bar"><div style="width:${e.hp/e.maxHp*100}%"></div></div>
      <div class="stat-grid">
        <span>공격 <b>${e.atk}</b></span><span>마력 <b>${e.magic}</b></span>
        <span>방어 <b>${e.defense}</b></span><span>회피 <b>${e.evasion+e.evade}%</b></span>
      </div>
      ${statusTags(e)}
    </div>
  `).join("");
  document.querySelectorAll(".enemy-card").forEach(el=>{
    el.addEventListener("click",()=>{
      if(state.phase!=="place"||state.gameOver||discardMode) return;
      const enemy=state.enemies[Number(el.dataset.enemy)];
      if(enemy.hp<=0) return;
      cardTargetEnemy=enemy;
      document.querySelectorAll(".enemy-card").forEach(e=>e.classList.remove("targetable"));
      el.classList.add("targetable");
      if(selectedCardId) placeSelectedCard();
    });
  });
}

function renderTimeline(){
  const preempt=document.getElementById("preemptSlot");
  if(preempt){
    if(state.turn===1&&state.preemptCard){
      preempt.hidden=false;
      preempt.innerHTML=`
        <span class="slot-number">선제</span>
        <div class="slot-card-name">${state.preemptCard.name}</div>
        <div class="slot-card-owner">플레이어</div>
        <div class="slot-card-action">무기 선제공격</div>
      `;
    }else{
      preempt.hidden=true;
    }
  }
  document.getElementById("timeline").innerHTML=state.timeline.map((slot,i)=>`
    <div class="slot ${slot.side} ${slot.card?"":"empty"}" data-slot="${i}" data-index="${i}">
      <span class="slot-number">${i+1}</span>
      ${slot.card?`
        <div class="slot-card-name">${slot.card.name}</div>
        <div class="slot-card-owner">${slot.side==="enemy"?slot.enemy?.name:"플레이어"}${slot.targetName?` → ${slot.targetName}`:""}</div>
        <div class="slot-card-action">${cardActionLabel(slot.card)}</div>
      `:"빈 칸"}
    </div>
  `).join("");
  document.querySelectorAll(".slot.player").forEach(el=>{
    el.addEventListener("click",()=>{
      if(state.phase!=="place"||executing) return;
      const i=Number(el.dataset.slot);
      const slot=state.timeline[i];
      if(slot.card?.preempt){
        toast("선제공격 칸에는 카드를 놓을 수 없습니다.");
        return;
      }
      if(!slot.card&&selectedCardId) placeSelectedCard(i);
    });
  });
}

function cardActionLabel(card){
  if(card.pattern) return card.pattern;
  return card.actions?.map(a=>a.type==="attack"?"공격":a.type==="guard"?"방어":a.type==="evade"?"회피":a.type==="debuff"?"디버프":a.type==="buff"?"버프":a.type==="heal"?"회복":"효과").join(" · ")||card.type;
}

function renderHand(){
  document.getElementById("handCount").textContent=`${state.hand.length} / ${CONFIG.handLimit}`;
  document.getElementById("deckCount").textContent=state.deck.length;
  document.getElementById("discardCount").textContent=state.discard.length;
  document.getElementById("hand").innerHTML=state.hand.map((card,i)=>`
    <div class="hand-card ${selectedCardId===card.id?"selected":""}" data-card="${i}">
      <span class="card-cost">${card.cost}</span>
      <span class="card-type">${card.type}</span>
      <h3>${card.name}</h3>
      <div class="card-desc">${card.actions.map(actionDesc).join("<br>")}</div>
      <div class="card-actions"><button class="small-btn detail-btn" data-detail="${i}">상세</button></div>
    </div>
  `).join("");
  document.querySelectorAll(".hand-card").forEach(el=>{
    el.addEventListener("click",e=>{
      if(e.target.closest(".detail-btn")) return;
      const card=state.hand[Number(el.dataset.card)];
      if(!card) return;
      if(discardMode){
        discardHandCard(card);
        return;
      }
      if(state.phase!=="place"||executing) return;
      if(card.cost>state.player.mana){
        toast("마나가 부족합니다.");
        return;
      }
      selectedCardId=card.id;
      cardTargetEnemy=null;
      document.querySelectorAll(".enemy-card").forEach(ec=>ec.classList.remove("targetable"));
      if(card.target==="enemy"){
        document.querySelectorAll(".enemy-card").forEach(ec=>{
          if(!ec.classList.contains("dead")) ec.classList.add("targetable");
        });
        toast("대상 적을 선택하세요.");
      }else{
        placeSelectedCard();
      }
      render();
    });
  });
  document.querySelectorAll(".detail-btn").forEach(btn=>{
    btn.addEventListener("click",e=>{e.stopPropagation();openCardDetail(state.hand[Number(btn.dataset.detail)]);});
  });
}

function actionDesc(a){
  if(a.type==="attack") return `${a.hits||1}타 ${a.damage} + ${a.scale==="magic"?"마력":"공격력"}×0.75${a.ignoreDefense?" (방어무시)":""}`;
  if(a.type==="guard") return `방어 수치 ${a.amount}`;
  if(a.type==="evade") return `회피치 ${a.amount}`;
  if(a.type==="heal") return `HP 회복 ${a.amount}`;
  if(a.type==="buff") return `버프 ${statusName(a.status)} ${a.amount}`;
  if(a.type==="debuff") return `디버프 ${statusName(a.status)} ${a.amount}`;
  if(a.type==="stress") return `스트레스 ${a.amount}`;
  return "효과";
}

function placeSelectedCard(slotIndex){
  if(!selectedCardId) return;
  const cardIndex=state.hand.findIndex(c=>c.id===selectedCardId);
  if(cardIndex<0) return;
  const card=state.hand[cardIndex];
  if(card.target==="enemy"&&!cardTargetEnemy){toast("대상 적을 선택하세요.");return;}
  const playerSlots=state.timeline.map((s,i)=>({s,i})).filter(x=>x.s.side==="player");
  let slotEntry;
  if(Number.isInteger(slotIndex)) slotEntry=playerSlots.find(x=>x.i===slotIndex);
  else slotEntry=playerSlots.find(x=>!x.s.card);
  if(!slotEntry||slotEntry.s.card){
    toast("빈 플레이어 칸이 없습니다.");
    return;
  }
  if(card.cost>state.player.mana){toast("마나가 부족합니다.");return;}
  state.player.mana-=card.cost;
  slotEntry.s.card={...card};
  slotEntry.s.targetEnemy=cardTargetEnemy||null;
  slotEntry.s.targetName=cardTargetEnemy?.name||null;
  slotEntry.s.order=slotEntry.i;
  state.hand.splice(cardIndex,1);
  selectedCardId=null;
  cardTargetEnemy=null;
  log(`${card.name}을 타임라인에 배치했다.`,"good");
  render();
}

function discardHandCard(card){
  if(state.player.mana<CONFIG.deckDiscardsCost){toast("손패 버리기 마나가 부족합니다.");return;}
  state.player.mana-=CONFIG.deckDiscardsCost;
  const i=state.hand.findIndex(c=>c.id===card.id);
  if(i>=0){state.discard.push(state.hand.splice(i,1)[0]);}
  discardMode=false;
  render();
  log(`${card.name}을 버렸다. 마나 -${CONFIG.deckDiscardsCost}`,"bad");
}

function openCardDetail(card){
  if(!card) return;
  const modal=document.getElementById("cardModal");
  modal.innerHTML=`
    <div class="modal-head"><h2>${card.name}</h2><button class="modal-close" id="modalClose">×</button></div>
    <div class="card-type">${card.type} · 비용 ${card.cost}</div>
    ${card.actions.map((a,i)=>`
      <div class="formula"><b>행동 ${i+1}</b><br>${actionDesc(a)}
      ${a.type==="attack"?`<br>최종 공식: 기본 대미지 ${a.damage}${a.random?` (${a.random})`:""} + 공격 스탯×0.75; 방어력 차감${a.ignoreDefense?" 없음":""}; 타수마다 최소 1`:""}
      </div>
    `).join("")}
  `;
  document.getElementById("modalBackdrop").hidden=false;
  document.getElementById("modalClose").onclick=()=>document.getElementById("modalBackdrop").hidden=true;
}

function renderLog(){
  document.getElementById("battleLog").innerHTML=state.log.slice(-12).reverse().map(x=>`<p class="${x.type}">${x.text}</p>`).join("");
}

function log(text,type="info"){
  state.log.push({text,type});
  if(state.log.length>100) state.log.shift();
  if(document.getElementById("battleLog")) renderLog();
}

function toast(text){
  const el=document.getElementById("toast");
  el.textContent=text;el.hidden=false;
  clearTimeout(toast.timer);
  toast.timer=setTimeout(()=>el.hidden=true,1800);
}

function checkBattleEnd(){
  const aliveEnemies=state.enemies.filter(e=>e.hp>0);
  if(state.player.hp<=0&&aliveEnemies.length===0){
    state.player.hp=1;state.won=true;state.gameOver=true;executing=false;
    log("동시 전사 효과: HP 1로 승리했다.","good");
    render();
    showEndModal(true,"동시 전사");
    return true;
  }
  if(aliveEnemies.length===0){
    state.gameOver=true;executing=false;
    state.won=true;
    log("모든 적을 쓰러뜨렸다.","good");
    render();
    showEndModal(true,"모든 적을 처치했다.");
    return true;
  }
  if(state.player.hp<=0){
    if(aliveEnemies.length>0&&aliveEnemies.every(e=>e.hp===0)){
      state.player.hp=1;state.won=true;state.gameOver=true;executing=false;
      log("동시 전사 효과: HP 1로 승리했다.","good");
      showEndModal(true,"동시 전사");
    }else{
      state.gameOver=true;executing=false;
      log("플레이어가 쓰러졌다.","bad");
      showEndModal(false,"탐험가가 쓰러졌다.");
    }
    render();
    return true;
  }
  return false;
}

function showEndModal(won,summary){
  if(state.resultShown) return;
  state.resultShown=true;
  const backdrop=document.getElementById("endModalBackdrop");
  document.getElementById("endTitle").textContent=won?"승리":"패배";
  document.getElementById("endSummary").textContent=`${summary} 새 전투를 시작할 수 있습니다.`;
  backdrop.hidden=false;
}

function restartBattle(){
  document.getElementById("endModalBackdrop").hidden=true;
  selectedCardId=null;
  cardTargetEnemy=null;
  discardMode=false;
  executing=false;
  init();
  document.getElementById("toast").hidden=true;
  toast("새 전투가 시작됐다.");
}

document.getElementById("startBtn").addEventListener("click",startTurn);
document.getElementById("discardBtn").addEventListener("click",()=>{
  if(executing||state.gameOver) return;
  discardMode=!discardMode;
  selectedCardId=null;
  render();
});
document.getElementById("modalBackdrop").addEventListener("click",e=>{
  if(e.target.id==="modalBackdrop") e.currentTarget.hidden=true;
});
document.getElementById("restartBtn").addEventListener("click",restartBattle);

init();
