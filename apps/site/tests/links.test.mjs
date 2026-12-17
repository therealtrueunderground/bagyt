import test from 'node:test';
import assert from 'node:assert/strict';
import { editorLink, pageFrom, pageLink, pages, preferences, projects, sections, topics } from '../src/links.ts';
import { directory, families, ages } from '../src/directory.ts';
import { copy } from '../src/content.ts';
import { chapters, destination, tour } from '../src/tour.ts';
import { readFileSync } from 'node:fs';
import { v1Node } from '../../../packages/journeys/src/v1-graph.ts';
import { readLightLaunch } from '@bagyt/journeys/light-launch';
import { lightProbe, project } from '../../../packages/workspace/src/light-model.ts';

test('nine local routes, two languages and all photo roles round-trip only authored values', () => {
  assert.equal(pages.length,9);
  for (const lang of ['ru','kk']) for (const project of projects) for (const page of pages) {
    const url = new URL(pageLink(page,lang,project), 'http://127.0.0.1:4180');
    assert.equal(pageFrom(url.pathname),page);
    assert.equal(pageFrom(url.pathname + 'index.html'),page);
    assert.deepEqual(preferences(url.search+'&token=private'),{lang,project});
    if (page !== 'home' && page !== 'downloads')
      assert.ok(directory[lang].intro[page].every(value=>value.trim()));
  }
  assert.equal(pageFrom('/downloads'),'downloads');
  for (const path of ['/unknown/','/downloads/untrusted/','/__proto__/','/support.html','//not.local/'])
    assert.equal(pageFrom(path),'missing');
  assert.deepEqual(preferences('?project=not-a-tool&lang=de'),{lang:'ru',project:'guide'});
});

test('reject misconfigured and untrusted destinations, never carry private query parameters', () => {
  for (const target of ['', '/broken','https://example.org','javascript:alert(1)',
    'http://localhost@outside.invalid','http://name@localhost','http://localhost?account=abc',
    'https://127.0.0.1/#other','ftp://localhost','http://localhost/broken']) {
    assert.equal(editorLink(target, 'ru', 'light'), null);
  }
  for (const key of ['constructor','__proto__','not-a-project','guide&private=1','explore','library'])
    assert.equal(editorLink(undefined,'ru',key),null);
  assert.equal(editorLink(undefined,'private','home'),null);
  assert.equal(editorLink(undefined,'ru','light',true),null);
});

test('five Web sections are explicit. All activity links resolve against actual bilingual Atlas nodes', () => {
  assert.deepEqual(sections,['home','atlas','workshop','projects','path']);
  for (const lang of ['ru','kk']) {
    assert.equal(copy[lang].modes.length,5);
    assert.equal(new Set(ages.map(key=>directory[lang].ages[key][0])).size,3);
    for (const section of [...sections, 'learn', 'settings']) {
      assert.equal(editorLink(undefined,lang,section),'http://127.0.0.1:4179/?lang='+lang+'#'+section);
      assert.equal(editorLink('http://localhost:5173/',lang,section),'http://localhost:5173/?lang='+lang+'#'+section);
    }
    for (const [route,id] of Object.entries(topics)) {
      const link = new URL(editorLink(undefined,lang,route));
      assert.equal(link.hash,'#atlas');
      assert.deepEqual(Object.fromEntries(link.searchParams),{lang,topic:id});
      const node = v1Node(id,lang);
      assert.equal(node?.id,id);
      assert.ok(node.title);
      if (families.includes(route)) {
        assert.equal(node.group,({code:'game',poster:'print'})[route] ?? route);
        assert.ok(directory[lang].topics[route].every(value=>value.trim()));
        assert.equal(node.tool,['light','guide','plan'].includes(route)?route:null);
      }
    }
  }
});

test('tour → Atlas: only public distances cross; the scene computes its own shadow', () => {
  for (const lang of ['ru','kk']) for (const [depth, width] of [[40,48],[60,32]]) {
    const url = new URL(editorLink(undefined,lang,'shadows',false,depth));
    assert.deepEqual([...url.searchParams], [['lang',lang],['topic','phenomenon:light'],['depth',String(depth)]]);
    const distance = readLightLaunch(url);
    assert.equal(distance, depth);
    const {scene} = lightProbe(distance);
    const boat = scene.pieces.at(-1);
    assert.equal(boat.z, depth);
    assert.equal(project(scene.lamp,boat).width, width);
    assert.equal(lightProbe().scene.pieces.at(-1).z, 60, 'a new trial is independent');
  }
  for (const depth of [0,30,50,90,NaN,'40','40&source=charyn',null])
    assert.equal(editorLink(undefined,'ru','shadows',false,depth),null);
  for (const route of ['guide','light','plan','projects','home','atlas','learn'])
    assert.equal(editorLink(undefined,'ru',route,false,40),null);
  assert.equal(editorLink(undefined,'ru','shadows',true,40),null);
  const valid = editorLink(undefined,'kk','shadows',false,40);
  for (const [from,to] of [['#atlas','#light'],['#atlas','#projects'],['#atlas',''],[':4179/',':4179/other/'],
    ['light','guide'], ['light','light&topic=phenomenon:light'],['kk','ru&lang=kk'],['kk','fr'],
    ...['','0','-40','040','40.0','4e1','40+','40%00','40&depth=60','40&depth=40',
      '40&source=charyn','40&width=999','40&slot=private','40&project=guide'].map(value=>['40',value])]) {
    const bad = new URL(valid.replace(from,to));
    assert.equal(readLightLaunch(bad), undefined, bad.href);
  }
});

test('photo source goes only to the compatible guide, never paper activities or project slots', () => {
  const targets = {guide:'profession:guide',nature:'interest:nature',print:'template:print'};
  for (const lang of ['ru','kk']) for (const project of projects) {
    const url = new URL(editorLink(undefined,lang,project,true));
    assert.equal(url.hash,'#atlas');
    assert.deepEqual(Object.fromEntries(url.searchParams),{
      lang, topic:targets[project], ...(project==='guide'?{source:'charyn'}:{})
    });
  }
});

test('every tour view resolves to the real Web client with a local, bilingual raster', () => {
  for(const lang of ['ru','kk']) {
    for(const key of chapters) {
      const route = destination[key];
      assert.ok(tour[lang].steps[key].every(text=>text.trim()));
      const href = new URL(editorLink(undefined,lang,route,key==='guide'));
      assert.equal(href.searchParams.get('lang'),lang);
      assert.equal(href.searchParams.has('source'),key==='guide');
    }
    for(const name of [...chapters,'near']) {
      const png = readFileSync(new URL('../public/workspaces/'+lang+'-'+name+'.png',import.meta.url));
      assert.equal(png.readUInt32BE(0),0x89504e47);
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1280,900]);
      assert.ok(png.length<350_000);
    }
  }
});

test('Studio and lesson example use only authored routes on the unified local origin', () => {
  for (const lang of ['ru','kk']) {
    const base = 'http://127.0.0.1:4181/app/';
    for (const route of ['studio/engineering/scene','learn/conveyor-motion','lunar']) {
      assert.equal(editorLink(base,lang,route),base+'?lang='+lang+'#'+route);
      assert.equal(editorLink(base,lang,route,true),null);
      assert.equal(editorLink(base,lang,route+'?other=private'),null);
    }
  }
});
