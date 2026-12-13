import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Resolve this package's single extensionless TS import just as Vite does.
const resolver = registerHooks({
  resolve(name, context, next) {
    return next(name === './geometry' && context.parentURL === new URL('../src/controller.ts', import.meta.url).href
      ? './geometry.ts' : name, context);
  }
});
const { mount } = await import('../src/controller.ts');
resolver.deregister();

const item = { id:'desk', kind:'table', label:'Үстел', x:110, y:170, width:160, depth:80 };
const project = { v:1, id:'one', title:'План', room:{width:640, depth:420}, items:[item] };

function fixture(t, desktopCamera) {
  const frames = new Map();
  const previous = {};
  let frameID = 0;
  let connected = false;
  let capture;
  const env = {
    window: Object.assign(new EventTarget(), {devicePixelRatio:2}),
    document: new EventTarget(),
    ResizeObserver: class {
      observe() { connected = true; }
      disconnect() { connected = false; }
    },
    requestAnimationFrame: fn => { frames.set(++frameID,fn); return frameID; },
    cancelAnimationFrame: id => frames.delete(id),
  };
  for (const [name, value] of Object.entries(env)) {
    previous[name] = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable:true, value });
  }
  const rect = { left:10, top:5, width:726, height:506 };
  const canvas = Object.assign(new EventTarget(), {
    dataset: {}, getBoundingClientRect: () => rect, getContext: () => ({}),
    setPointerCapture: id => { capture = id; },
    hasPointerCapture: id => capture === id,
    releasePointerCapture: () => { capture = undefined; },
  });
  const moves = [], draws = [], routes = [], selections = [];
  const views = [], zooms = [];
  const props = { project, selected:item.id, label:'План', desktopCamera,
    onMove: (...args) => moves.push(args), onSelect: selected => selections.push(selected) };
  const stage = mount(canvas, props, (_g, _width, _height, _view, _project, _selected, preview, route) => {
    views.push(_view); draws.push(preview); routes.push(route);
  }, percent => zooms.push(percent));
  t.after(() => {
    stage.dispose();
    for (const [name, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });
  function fire(name, dx = 0, id = 1, overrides = {}) {
    return canvas.dispatchEvent(Object.assign(new Event(name, {cancelable:true}), {pointerId:id, isPrimary:true,
      pointerType:'mouse', button:0, clientX:210+dx, clientY:250, ...overrides}));
  }
  function flush() {
    const tasks = Array.from(frames.values());
    frames.clear();
    for (const fn of tasks) fn();
  }
  return { canvas, fire, moves, views, zooms, draws, routes, selections, stage, props, frames, flush, rect,
    connected:() => connected, captured:() => capture };
}

test('a selected covering stays behind the desk, with exposed edges directly draggable', t => {
  const {fire, selections, moves, stage, props} = fixture(t);
  const rug={...item, id:'mat',kind:'rug',label:'Кілем', x:70,y:135,width:225,depth:150};
  stage.update({...props, selected:rug.id, project:{...project, extensions:{'plan-rugs-v1':[rug]}}});
  fire('pointerdown'); fire('pointerup');
  assert.deepEqual(selections,['desk']);
  fire('pointerdown', -70); fire('pointerup', -90);
  assert.deepEqual(selections,['desk','mat']);
  assert.deepEqual(moves,[['mat',50,135]]);
});

test('one preview frame, no command before release, no other-pointer interference', t => {
  const {fire, canvas, flush, selections, moves, frames, draws} = fixture(t);
  assert.equal(canvas.width,1452);
  assert.equal(canvas.height,1012);
  fire('pointerdown');
  for (let dx=1;dx<=100;++dx) fire('pointermove',dx);
  fire('pointerup',300,2);
  assert.deepEqual(selections,['desk']);
  assert.equal(frames.size,1);
  flush();
  assert.equal(draws[0].x,210);
  assert.equal(item.x,110);
  assert.deepEqual(moves,[]);
  fire('pointerup',103);
  fire('pointerup',103);
  assert.deepEqual(moves,[['desk',215,170]]);
});

test('touch wall feedback follows the clamped corner, clears before commit and never enters project data', t => {
  const {fire,flush,draws,moves,stage,props} = fixture(t);
  const touch = {pointerType:'touch',clientY:750};
  fire('pointerdown',0,1,{pointerType:'touch'});
  fire('pointermove',630,1,touch);flush();
  assert.deepEqual(draws.at(-1),{...item,x:480,y:340,wallX:640,wallY:420});
  fire('pointermove',370,1,{pointerType:'touch',clientY:420});flush();
  assert.deepEqual(draws.at(-1),{...item,x:480,y:340});
  fire('pointerup',630,1,touch);flush();
  assert.deepEqual(moves,[['desk',480,340]]);
  assert.equal(draws.at(-1),null);
  stage.update({...props,project:{...project,items:[{...item,x:0}]}});
  fire('pointerdown',-110);
  fire('pointermove',-210);flush();
  assert.deepEqual(draws.at(-1),{...item,x:0,wallX:0});
  fire('pointerup',-210);flush();
  assert.equal(moves.length,1,'pushing an item already at the wall is not an edit');
});

test('drag guides are transient; changing the placement setting cancels, never writes or moves the camera', t => {
  const {fire,canvas,stage,props,draws,captured,flush,moves} = fixture(t, 'kk');
  const target = {...item,id:'bench',x:333,y:80,width:100,depth:40};
  const plan = {...project,items:[item,target]};
  const original = JSON.stringify(plan);
  stage.update({...props,project:plan});
  const view = canvas.dataset.bounds;
  stage.setPlacement('edges');
  fire('pointerdown');fire('pointermove',62);flush();
  assert.equal(draws.at(-1).guideX,333);
  assert.equal(draws.at(-1).x,173);
  stage.setPlacement('unit');
  assert.equal(captured(),undefined);
  fire('pointerup',62);flush();
  assert.equal(draws.at(-1),null);
  assert.deepEqual(moves,[]);
  fire('pointerdown');fire('pointerup',62);
  stage.setPlacement('edges');
  fire('pointerdown');fire('pointerup',62);
  assert.deepEqual(moves,[['desk',172,170],['desk',173,170]]);
  assert.equal(JSON.stringify(plan),original);
  assert.equal(canvas.dataset.bounds,view);
});

test('raster capture requires a committed completed frame, not a preview, pan, loss or stale image', t => {
  const {fire,canvas,stage,props,flush} = fixture(t,'ru');
  const ready = () => canvas.dataset.planReady === 'true';
  assert(!ready());
  flush();
  assert(ready());
  stage.update({...props,onMove:()=>{}});
  assert(ready());
  stage.update({...props,project:{...project,title:'New'}});
  assert(!ready());
  flush();
  assert(ready());
  fire('pointerdown');
  assert(!ready());
  fire('pointermove',31);flush();
  assert(!ready());
  fire('pointercancel');
  assert(!ready());
  flush();
  assert(ready());
  stage.zoom('in');
  assert(!ready());
  flush();
  assert(ready());
  fire('pointerdown',0,1,{button:1});flush();
  assert(!ready());
  fire('pointerup',10);flush();
  assert(ready());
  fire('contextlost');flush();
  assert(!ready());
  fire('contextrestored');flush();
  assert(ready());
  stage.dispose();
  assert(!ready());
});

test('the saved route is not painted over uncommitted movement', t => {
  const {fire,stage,props,routes,flush}=fixture(t);
  const route={status:'found'};
  stage.update({...props,route});flush();
  assert.equal(routes.at(-1),route);
  fire('pointerdown');fire('pointermove',80);flush();
  assert.equal(routes.at(-1),null);
  fire('pointercancel');flush();
  assert.equal(routes.at(-1),route);
});

test('context loss, lost capture, blur, stale project and resize discard the preview', t => {
  const {fire, flush, moves, captured, frames, stage, props, rect} = fixture(t);
  flush();
  for (const cancel of [
    () => fire('pointercancel'),
    () => fire('lostpointercapture'),
    () => window.dispatchEvent(new Event('blur')),
    () => window.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'})),
    () => document.dispatchEvent(new Event('visibilitychange')),
    () => stage.update({...props, project:{...project}}),
    () => { rect.width++; window.dispatchEvent(new Event('resize')); },
    () => { fire('contextlost'); flush(); fire('pointerdown'); assert.equal(frames.size,0); fire('contextrestored'); }
  ]) {
    fire('pointerdown'); fire('pointermove',100);
    assert.equal(captured(),1);
    cancel();
    assert.equal(captured(),undefined);
    fire('pointerup',100);
    assert.deepEqual(moves,[]);
    assert.equal(frames.size,1);
    flush();
  }
});

test('dispose cancels pending frames, releases listeners, observer, capture and backing store', t => {
  const {stage, canvas, connected, captured, fire, moves, frames, selections} = fixture(t);
  fire('pointerdown');
  assert(connected());
  stage.dispose();
  fire('pointerup',60);
  fire('pointerdown');
  window.dispatchEvent(new Event('resize'));
  assert.equal(captured(),undefined);
  assert.equal(connected(),false);
  assert.deepEqual(moves,[]);
  assert.equal(frames.size,0);
  assert.deepEqual(selections,['desk']);
  assert.equal(canvas.width,0);
  assert.equal(canvas.height,0);
});

test('desktop camera is opt-in and never intercepts scroll, pinch or app shortcuts', t => {
  const {stage, fire, canvas, moves, selections, captured, zooms, props} = fixture(t);
  const initial = canvas.dataset.bounds;
  stage.zoom('in');
  assert(fire('pointerdown',0,1,{button:1}));
  assert(fire('keydown',0,1,{key:'ArrowRight'}));
  assert.equal(captured(),undefined);
  assert.deepEqual(zooms,[]);
  assert.equal(canvas.dataset.bounds,initial);
  stage.update({...props,desktopCamera:'ru'});
  stage.zoom('in');
  const zoomed = canvas.dataset.bounds;
  assert.notEqual(zoomed,initial);
  assert(fire('wheel',0,1,{ctrlKey:true}));
  for (const modifier of ['ctrlKey','altKey','metaKey','shiftKey','isComposing']) {
    assert(fire('keydown',0,1,{key:'ArrowRight',[modifier]:true}));
  }
  document.activeElement = { closest: () => ({}) };
  assert(fire('pointerdown',0,1,{button:1}));
  assert.equal(captured(),undefined);
  assert.equal(canvas.dataset.bounds,zoomed);
  stage.update(props);
  assert.equal(canvas.dataset.bounds,initial);
  assert.deepEqual(zooms,[125,100]);
  assert.deepEqual(moves,[]);
  assert.deepEqual(selections,[]);
});

test('same projection for paint, bounds, selection and movement; pan never writes the plan', t => {
  const {stage, fire, canvas, props, views, zooms, routes, draws, moves, selections, flush, frames} = fixture(t,'kk');
  const original = JSON.stringify(project);
  const route = { status:'found' };
  stage.update({...props,route});
  stage.zoom('in'); stage.zoom('in'); stage.zoom('in');
  assert.deepEqual(zooms,[125,150,200]);
  assert.equal(canvas.dataset.bounds,'-277,-167,2');
  assert.equal(canvas.width,1452);
  assert.equal(canvas.height,1012);
  assert(!fire('pointerdown',0,1,{button:1}));
  for (let i=1;i<=90;i++) fire('pointermove',i);
  assert.equal(frames.size,1);
  flush();
  assert.equal(routes.at(-1),route);
  assert.equal(draws.at(-1),null);
  fire('pointerup',100);
  flush();
  assert.equal(canvas.dataset.bounds,'-177,-167,2');
  assert.deepEqual(views.at(-1),{left:-177,top:-167,scale:2});
  assert.deepEqual(moves,[]);
  assert.deepEqual(selections,[]);
  // Local x=63 is outside the fitted desk [153,313], inside the panned desk [43,363].
  fire('pointerdown',-137);
  fire('pointermove',-57);
  flush();
  assert.equal(draws.at(-1).x,150);
  assert.deepEqual(selections,['desk']);
  fire('pointerup',-57);
  assert.deepEqual(moves,[['desk',150,170]]);
  stage.update({...props,desktopCamera:'ru',project:{...project,room:{...project.room}}});
  assert.equal(canvas.dataset.bounds,'-177,-167,2');
  stage.zoom('out');
  assert.equal(canvas.dataset.bounds,'-42,-62,1.5');
  stage.zoom('fit');
  assert.equal(canvas.dataset.bounds,'43,43,1');
  assert.equal(JSON.stringify(project),original);
});

test('aborted pan restores focus; changed project, interrupted drag and zoom limits are safe', t => {
  const {stage, fire, canvas, props, moves, selections, captured, zooms} = fixture(t,'ru');
  for (let i=0;i<20;i++) stage.zoom('in');
  assert.deepEqual(zooms,[125,150,200,300,400]);
  assert(!fire('keydown',0,1,{key:'ArrowRight'}));
  const initial = canvas.dataset.bounds;
  assert.equal(initial,'-965,-587,4');
  for (const abort of [
    () => fire('pointercancel'),
    () => fire('lostpointercapture'),
    () => window.dispatchEvent(new Event('blur')),
    () => window.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'})),
    () => document.dispatchEvent(new Event('visibilitychange')),
    () => { fire('contextlost'); fire('contextrestored'); },
    () => stage.update({...props,project:{...project}})
  ]) {
    fire('pointerdown',0,1,{button:1});
    fire('pointermove',500,2);
    fire('pointerup',500,2);
    assert.equal(captured(),1);
    assert.equal(canvas.dataset.bounds,initial);
    fire('pointermove',100);
    assert.notEqual(canvas.dataset.bounds,initial);
    abort();
    fire('pointerup',100);
    assert.equal(captured(),undefined);
    assert.equal(canvas.dataset.bounds,initial);
  }
  assert.deepEqual(selections,[]);
  stage.update({...props,project:{...project,id:'another'}});
  assert.equal(canvas.dataset.bounds,'43,43,1');
  assert.equal(zooms.at(-1),100);
  fire('pointerdown');
  fire('pointermove',90);
  stage.zoom('in');
  fire('pointerup',90);
  assert.equal(captured(),undefined);
  assert.deepEqual(moves,[]);
});
