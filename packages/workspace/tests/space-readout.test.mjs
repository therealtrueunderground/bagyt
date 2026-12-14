import {before,after,test} from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {createElement as h} from 'react'
import {renderToStaticMarkup as html} from 'react-dom/server'
import {createServer} from 'vite'
import {addPart,analyze,emptyDesign} from '../src/space-engineering.ts'
import {replayAttempt,recordTick,startAttempt} from '../src/space-experiments.ts'
import {ATMOSPHERE,EARTH_RADIUS,MOON_RADIUS,launch,moonPosition,step,telemetry} from '../src/space-physics.ts'

let vite,SpaceSkyReadout,SpaceSkyCredits,SpaceGoalResults
before(async()=>{
  vite=await createServer({
    root:fileURLToPath(new URL('../',import.meta.url)),configFile:false,appType:'custom',
    server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]}
  })
  ;({SpaceSkyReadout,SpaceSkyCredits}=await vite.ssrLoadModule('/src/space-sky-readout.tsx'))
  ;({SpaceGoalResults}=await vite.ssrLoadModule('/src/space-analysis.tsx'))
})
after(async()=>{await vite?.close()})
const design=['command','tank','engine'].reduce((d,k)=>addPart(d,k),emptyDesign())
const vehicle=analyze(design).vehicle
const pad=launch(vehicle)
const sky=(frame,lang='ru')=>html(h(SpaceSkyReadout,{lang,frame,readout:telemetry(vehicle,frame)}))
const measure=(markup,name)=>Number(markup.match(new RegExp('data-sky-'+name+'[^>]*data-value="([^"]+)"'))?.[1])

test('native disclosure: stationary air is not a vacuum, q is dynamic pressure from live motion',()=>{
  const first=sky(pad)
  assert.match(first,/^<details [^>]*data-space-sky="air"><summary>/)
  assert.doesNotMatch(first,/ open=|data-sky-moon/)
  assert.match(first,/Скоростной напор/)
  assert.equal(measure(first,'earth'),0)
  assert.equal(measure(first,'density'),1.225)
  assert.equal(measure(first,'pressure'),0)
  let f=pad
  for(let i=0;i<400;i++) f=step(vehicle,f,{throttle:1})
  const current=sky(f,'kk')
  assert.match(current,/Динамикалық қысым/)
  const data=telemetry(vehicle,f)
  assert.ok(data.altitude>1000)
  assert.equal(measure(current,'earth'),data.altitude)
  assert.ok(measure(current,'density')<1.225)
  assert.equal(measure(current,'pressure'),data.pressure)
  assert.ok(data.pressure>0)
  assert.ok(measure(current,'horizon')>data.altitude)
})

test('Baikonur identifies the tutorial pad, not every landing or every location',()=>{
  for(const lang of ['ru','kk']){
    const launchView=sky(pad,lang)
    assert.match(launchView,/data-sky-pad=/)
    assert.match(launchView,lang==='ru'?/Байконур · Казахстан/:/Байқоңыр · Қазақстан/)
    const returned=sky({...pad,status:'landed'},lang)
    assert.match(returned,lang==='ru'?/не означает возвращения/:/оралуды білдірмейді/)
    for(const status of ['flight','crashed','landed']){
      const away=sky({...pad,status},lang)
      assert.doesNotMatch(away,/data-sky-pad|Байконур|Байқоңыр/)
    }
  }
})

test('readout shows nonzero thin air until the model cut-off, no fictitious lunar atmosphere or weather',()=>{
  const earth=height=>({...pad,status:'flight',position:{x:0,y:EARTH_RADIUS+height,z:0},velocity:{x:1,y:0,z:0}})
  const thin=sky(earth(ATMOSPHERE-1))
  assert.match(thin,/data-space-sky="air"/)
  assert.match(thin,/data-sky-density[^>]*>[^<]*E-?\d+ кг\/м³/)
  assert.ok(measure(thin,'pressure')>0)
  const edge=sky(earth(ATMOSPHERE))
  assert.match(edge,/data-space-sky="vacuum"/)
  assert.equal(measure(edge,'density'),0)
  assert.equal(measure(edge,'pressure'),0)
  const moon=moonPosition(0)
  for(const altitude of [0,100000]) {
    const position={...moon,y:moon.y+MOON_RADIUS+altitude}
    const f={...pad,status:altitude?'flight':'landed',body:'moon',position}
    const markup=sky(f,'kk')
    assert.match(markup,/data-space-sky="moon"/)
    assert.match(markup,/Жел де, бұлт та жоқ/)
    assert.doesNotMatch(markup,/data-sky-pad|Байқоңыр/)
    assert.equal(measure(markup,'moon'),altitude)
    assert.equal(measure(markup,'earth'),position.y-EARTH_RADIUS)
    assert.equal(measure(markup,'horizon'),Math.sqrt(altitude*(2*MOON_RADIUS+altitude)))
    assert.equal(measure(markup,'density'),0)
    assert.equal(measure(markup,'pressure'),0)
  }
})

test('map credits remain available without a live flight and do not fetch third-party resources',()=>{
  for(const platform of ['web','desktop','mobile']) for(const lang of ['ru','kk']) {
    const text=html(h(SpaceSkyCredits,{lang,platform}))
    assert.match(text,/data-space-sky-credits/)
    assert.match(text,lang==='ru'?/Карты и масштаб/:/Карталар мен масштаб/)
    assert.match(text,lang==='ru'?/Байконура.*Координаты.*не используются/:/Байқоңыр.*координаттары қолданылмайды/)
    const [,,earth,moon]=text.split('</p>')
    assert.match(earth,/Earth Day Map.*INOVE.*CC BY 4\.0/)
    assert.match(moon,/NASA.*LROC\/LOLA.*Ernie Wright.*Noah Petro/)
    assert.doesNotMatch(moon,/CC BY/)
    assert.match(text,/svs\.gsfc\.nasa\.gov\/4720\//)
    assert.doesNotMatch(text,/<img |<script | src=/)
    if(platform==='web') assert.equal((text.match(/rel="noopener noreferrer"/g)??[]).length,3)
    else assert.doesNotMatch(text,/ href=/)
  }
})

test('the result never rounds a failed 1 g limit to 1 g with a zero gap',()=>{
  const goal={name:'',kind:'altitude',altitude:1,reserve:12800.0001,maxLoad:1}
  const a=startAttempt(design,null,'',{goal,predictedFuel:null})
  const idle={throttle:0}
  recordTick(a,idle,step(vehicle,pad,idle))
  const result=replayAttempt(a)
  assert.ok(result.maxLoad>1 && result.maxLoad<1.005)
  for(const lang of ['ru','kk']){
    const markup=html(h(SpaceGoalResults,{result,lang}))
    assert.match(markup,/≤ 1 g<\/th><td data-analysis-load[^>]*data-met="no"[^>]*>1,0014 g<\/td><td>\+0,0014 g/)
    assert.match(markup,/data-analysis-reserve[^>]*data-met="no"[^>]*>[^<]+кг<\/td><td>-0,0001 кг/)
  }
})
