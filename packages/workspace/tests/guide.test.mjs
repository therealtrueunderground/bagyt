import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeProject,encodeProject,newProject,newToolProject,setProjectExtension} from '@bagyt/project-domain';
import {isEarthEvidenceSnapshot} from '@bagyt/journeys/earth-evidence-state';
import {airLayer,describeEarth,earthLayers,initialEarth,isEarthState,places} from '@bagyt/journeys/earth-model';
import {emptyGuide,emptyStop,fieldGuide,guideLimits,guideProbe,isGuide,moveStop,readingCopy,readingSeconds} from '../src/guide-model.ts';

const key='audio-guide-v1';
test('Atlas → guide: both scripts, audience, editing note and private cue survive; only spoken words count',()=>{
  const draft=guideProbe();
  assert.ok(isGuide(draft));
  assert.deepEqual(draft.audience,{ru:'visitors',kk:'visitors'});
  assert.deepEqual([readingSeconds(draft,'ru'),readingSeconds(draft,'kk')],[6,6]);
  Object.assign(draft.stops[0],{ru:'Смотри! Вот шаңырақ.',kk:'  Бұған\nқарашы! ',note:'Не читать вслух'});
  const loaded=decodeProject(encodeProject(setProjectExtension(newProject('Гид'),key,draft))).extensions[key];
  assert.deepEqual(loaded,draft);
  assert.equal(readingSeconds(loaded,'ru'),2);
  assert.equal(readingSeconds(loaded,'kk'),1);
  assert.equal(readingSeconds(loaded,'kk',60),2);
  assert.equal(readingSeconds(emptyGuide(),'ru'),0);
  for(const pace of [0,-1,NaN,Infinity])assert.throws(()=>readingSeconds(draft,'ru',pace),RangeError);
  assert.notDeepEqual(guideProbe(),draft);
  assert.deepEqual(emptyGuide().stops,[emptyStop()]);
});

test('Earth field guide preserves a reproducible instrument view independently of both editable scripts',()=>{
  const source='bagyt-earth-view-v1';
  const descriptor='bagyt-earth-evidence-v1';
  const comparison={version:1,branch:'atmosphere',prediction:'parallel',step:'control'};
  const view={...initialEarth('atmosphere'),alt:8};
  assert.ok(isEarthEvidenceSnapshot(comparison,view));
  assert.equal(isEarthEvidenceSnapshot({...comparison,step:'contrast'},view),false);
  assert.equal(isEarthEvidenceSnapshot({...comparison,version:2},view),false);
  const observation={title:'Атмосфера',ru:describeEarth(view,'ru'),kk:describeEarth(view,'kk')};
  const note={title:'Метеоролог',ru:'Два поста, не один.',kk:'Бір бекет емес, екі бекет.',strategy:'keep',note:'private'};
  const guide=fieldGuide([observation,note]);
  assert.ok(isGuide(guide));
  assert.deepEqual(guide.stops[1],{...emptyStop(),title:note.title,ru:note.ru,kk:note.kk});
  assert.deepEqual(guide.audience,{ru:'family',kk:'family'});
  const doc=newToolProject('Аудиогид',{'bagyt-work-kind-v1':'guide',[source]:view,[descriptor]:comparison,[key]:guide});
  guide.stops[0].ru='Моя версия';
  const edited=decodeProject(encodeProject(setProjectExtension(doc,key,guide)));
  assert.deepEqual(edited.extensions[source],view);
  assert.deepEqual(edited.extensions[descriptor],comparison);
  const future={...comparison,version:2,extra:1};
  assert.deepEqual(setProjectExtension(setProjectExtension(doc,descriptor,future),key,guide).extensions[descriptor],future);
  assert.equal(edited.extensions[key].stops[0].kk,observation.kk);
  assert.equal(edited.extensions[key].stops[0].ru,'Моя версия');
  assert.equal(isGuide(fieldGuide([])),false);
  assert.equal(isGuide(fieldGuide([{...observation,ru:'a'.repeat(guideLimits.script+1)}])),false);
  for(const unknown of [{...view,version:2},{...view,derived:1000},{...view,alt:-2}]){
    const saved=setProjectExtension(doc,source,unknown);
    assert.equal(isEarthState(saved.extensions[source]),false);
    assert.deepEqual(setProjectExtension(saved,key,guide).extensions[source],unknown);
  }
});

test('Every instrument caption fits either script without truncating a source or caveat',()=>{
  const states=[
    ...earthLayers.map((_,interior)=>({...initialEarth('interior'),interior})),
    ...Array.from({length:161},(_,i)=>({...initialEarth('atmosphere'),air:airLayer(i/2),alt:i/2})),
    {...initialEarth('atmosphere'),air:4,alt:80},
    ...places.flatMap(([latitude,longitude])=>['motion','surface'].map(mode=>({...initialEarth(mode),latitude,longitude}))),
    {...initialEarth('motion'),latitude:-89.99,longitude:-179.99,hour:23.5,day:353.75},
  ];
  for(const state of states){
    const ru=describeEarth(state,'ru'),kk=describeEarth(state,'kk');
    assert.ok(ru&&kk&&isGuide(fieldGuide([{title:'Жер',ru,kk}])));
  }
});

const fixture=()=>{
  const doc=emptyGuide();
  doc.stops[0]={title:'Личная пометка',ru:'Смотри вверх!',kk:'Жоғары қара!',strategy:'explain',note:'Не для чтения'};
  doc.stops.push({...emptyStop(),ru:'Теперь вперёд.',kk:'\t\n '});
  return doc;
};

test('reading copy: no private notes, substituted translations, or prefilled work',()=>{
  assert.deepEqual(readingCopy(emptyGuide(),'ru'),{lines:[''],words:0,missing:1});
  const doc=fixture();
  assert.deepEqual(readingCopy(doc,'kk'),{lines:['Жоғары қара!',''],words:2,missing:1});
  assert.deepEqual(readingCopy(doc,'ru'),{lines:['Смотри вверх!','Теперь вперёд.'],words:4,missing:0});
  assert.equal(doc.stops[1].kk,'\t\n ');
});

test('a move carries both languages and the editorial decision without touching prior snapshots',()=>{
  const doc=fixture();
  const next=moveStop(doc,1,-1);
  assert.deepEqual(next.stops,[doc.stops[1],doc.stops[0]]);
  assert.equal(readingCopy(next,'ru').lines[1],'Смотри вверх!');
  assert.equal(readingCopy(next,'kk').lines[0],'');
  assert.deepEqual(moveStop(next,0,1),doc);
  assert.equal(moveStop(doc,0,-1),doc);
  assert.equal(moveStop(doc,1,1),doc);
  assert.deepEqual(doc,fixture());
});

test('unknown stop, version, audience, oversized and malformed fields stay read only',()=>{
  const doc=fixture();
  const stop=doc.stops[0];
  const badStops=[
    {translationSource:'another app'}, {title:'a\nb'}, {title:'a\tb'}, {title:'a\rb'},
    {note:'\u0000'}, {ru:'\u007f'}, {kk:'\ud800'}, {note:42}, {ru:null}, {strategy:'invented'},
    {ru:'x'.repeat(guideLimits.script+1)}, {note:'n'.repeat(guideLimits.note+1)}
  ];
  for(const patch of badStops) assert.equal(isGuide({...doc,stops:[{...stop,...patch}]}),false);
  for(const invalid of [null,undefined,[],1,{}, {v:1},{...doc,v:2},{...doc,x:[]},
    {...doc,stops:[]},{...doc,stops:[null]},{...doc,stops:Array(2)},
    {...doc,audience:{...doc.audience,en:'friends'}},{...doc,audience:{ru:'friends',kk:'public'}},
    {...doc,stops:Array(guideLimits.stops+1).fill(stop)}]) assert.equal(isGuide(invalid),false);
  assert.ok(isGuide({...doc,stops:[{...stop,note:'Жаңа 🌐\r\n\tәңгіме'}]}));
});

test('project envelope roundtrip keeps an oversized-number sibling verbatim',()=>{
  const project=newProject('Серуен','guide-123');
  const raw=encodeProject(project).slice(0,-1)+',"extensions":{"other":{"n":900719925474099312345}}}';
  const guide=fixture();
  const saved=encodeProject(setProjectExtension(decodeProject(raw),key,guide));
  assert.ok(saved.includes('"n":900719925474099312345'));
  const reopened=decodeProject(saved).extensions[key];
  assert.ok(isGuide(reopened));
  assert.deepEqual(reopened,guide);
  const future={...guide,stops:[{...guide.stops[0],newField:'сохранить'}]};
  const data=encodeProject(setProjectExtension(decodeProject(saved),key,future));
  const unknown=decodeProject(data);
  assert.ok(!isGuide(unknown.extensions[key]));
  assert.equal(encodeProject(unknown),data);
});

test('full-size bilingual script fits a new project envelope',()=>{
  const guide=emptyGuide();
  const stop={...emptyStop(),title:'ә'.repeat(guideLimits.title),note:'я'.repeat(guideLimits.note),
    ru:'Я'.repeat(guideLimits.script),kk:'Қ'.repeat(guideLimits.script)};
  guide.stops=Array.from({length:guideLimits.stops},()=>({...stop}));
  assert.ok(isGuide(guide));
  const saved=encodeProject(setProjectExtension(newProject('Сценарий','full-123'),key,guide));
  assert.deepEqual(decodeProject(saved).extensions[key],guide);
});

test('seed 11168: 10,000 moves and 100 reloads preserve both scripts and private cues',()=>{
  let seed=11168;
  const rand=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
  const project=newProject('Проверка','fuzz-42');
  const order=Array.from({length:guideLimits.stops},(_,i)=>i);
  let doc=emptyGuide();
  doc.stops=order.map(id=>({...emptyStop(),title:'T'+id,ru:'R'+id,kk:'K'+id,note:'N'+id}));
  for(let n=0;n<10_000;n++){
    const from=rand(order.length),step=rand(13)%2?-1:1,to=from+step;
    doc=moveStop(doc,from,step);
    if(to>=0 && to<order.length) order.splice(to,0,order.splice(from,1)[0]);
    if(n%100===0) doc=decodeProject(encodeProject(setProjectExtension(project,key,doc))).extensions[key];
    assert.ok(isGuide(doc));
    assert.deepEqual(readingCopy(doc,'ru').lines,order.map(i=>'R'+i));
    assert.deepEqual(readingCopy(doc,'kk').lines,order.map(i=>'K'+i));
    assert.deepEqual(doc.stops.map(s=>s.note),order.map(i=>'N'+i));
    assert.deepEqual(doc.stops.map(s=>s.title),order.map(i=>'T'+i));
  }
});
