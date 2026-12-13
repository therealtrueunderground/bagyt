import assert from 'node:assert/strict'
import test from 'node:test'
import { bookmarkPrefix, earthFrame, forgetView, isEarthBookmark, isEarthFrame, pinchCamera, savedViews, saveView } from '../src/earth-view.ts'
import { earthLandmarks, metreShadow, nearestSolarNoon, earthDaylightIntervals, earthBasis, earthSection, earthSectionRadius, earthRadii, airBandAt, airBandPick,
  airLayer, describeEarth, initialEarth, isEarthState, readEarth, nightBand,
  atmosphereAt, atmosphereLayers, earthLayers, earthObservation, earthSun, EARTH_RADIUS_KM } from '../src/earth-model.ts'

function near(value, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(value - expected) <= tolerance, `${value} vs ${expected} ± ${tolerance}`)
}

test('Greenwich noon, east-positive longitude, hemispheres and polar edge cases', () => {
  assert.deepEqual(earthSun(80, 12), {lat: 0, lon: 0})
  near(earthObservation(0, 90, 80, 6).elevationDeg, 90)
  near(earthObservation(0, -90, 80, 6).elevationDeg, -90)
  near(earthObservation(0, 180, 80, 0).elevationDeg, 90)
  near(earthObservation(0, 180, 80, 24).elevationDeg, 90)
  near(earthObservation(51, 75, 171.25, 7).elevationDeg, 62.44)
  near(earthObservation(51, 75, 353.75, 7).elevationDeg, 15.56)
  for (const lat of [-80, -51, 0, 51, 80]) {
    near(earthObservation(lat, 71.4, 171.25, 8, 0).daylightHours, 12)
    near(earthObservation(lat, 0, 262.5, 0).daylightHours, 12)
  }
  for (const lat of [68, 90]) {
    near(earthObservation(lat, 0, 171.25, 0).daylightHours, 24)
    near(earthObservation(-lat, 0, 171.25, 0).daylightHours, 0)
  }
  assert.deepEqual(earthObservation(90, 112, 262.5, 7), {elevationDeg: 0, daylightHours: 0, horizonAllDay: true})
})

test('daylight agrees with sampling the lit hemisphere at five-minute intervals', () => {
  // Independent rotation: tilt the unit site normal into the orbital plane;
  // at June solstice the Sun is on the positive x axis. Count illuminated samples.
  const rad = Math.PI / 180
  for (const latitude of [-71, -51, -12, 0, 27, 51, 66, 71, 90]) {
    for (const tilt of [0, 23.44, 40]) {
      let lit = 0
      for (let i = 0; i < 288; i++) {
        const angle = ((i + 0.5) / 12 * 15 + 71.4 - 180) * rad
        const x = Math.cos(latitude * rad) * Math.cos(angle)
        const z = Math.sin(latitude * rad)
        if (x * Math.cos(tilt * rad) + z * Math.sin(tilt * rad) > 1e-14) lit++
      }
      near(earthObservation(latitude, 71.4, 171.25, 0, tilt).daylightHours, lit / 12, 5 / 60)
    }
  }
})

test('circular orbit is seasonal, not an ephemeris: compare NOAA at noon over a 365-day year', () => {
  // https://gml.noaa.gov/grad/solcalc/solareqns.PDF, p. 1; compare declination only.
  let maxError = 0
  for (let d = 1; d <= 365; d++) {
    const a = 2 * Math.PI * (d - 1) / 365
    const ref = 0.006918 - 0.399912 * Math.cos(a) + 0.070257 * Math.sin(a)
      - 0.006758 * Math.cos(2*a) + 0.000907 * Math.sin(2*a)
      - 0.002697 * Math.cos(3*a) + 0.00148 * Math.sin(3*a)
    maxError = Math.max(maxError, Math.abs(earthSun(d, 12).lat - ref * 180 / Math.PI))
  }
  assert.ok(maxError < 1.65)
})

test('U.S. Standard Atmosphere 1976, Table I: geometric heights, not geopotential heights', () => {
  // https://ntrs.nasa.gov/citations/19770009539, Part 4: Z (km), °C, mb (= hPa).
  // One unit of the last displayed pressure digit: the 10 and 80 km rows
  // are truncated (264.99 and 0.010524), not rounded to nearest.
  for (const [z, temp, pressure, step] of [[0, 15, 1013.25, 1e-10], [10, -49.898, 264.99, 0.01],
      [25, -51.598, 25.492, 0.001], [50, -2.5, 0.79779, 0.00001], [80, -74.511, 0.010524, 0.000001]]) {
    const result = atmosphereAt(z)
    near(result.temperatureC, temp, 0.001)
    near(result.pressureHpa, pressure, step)
  }
  for (let i = 1; i <= 800; i++) assert.ok(atmosphereAt(i / 10).pressureHpa < atmosphereAt((i - 1) / 10).pressureHpa)
})

test('161 selectable altitudes agree with a metre-by-metre hydrostatic integration', () => {
  // Independent of the layer power laws in atmosphereAt: sample g and the
  // tabulated 1976 temperature profile at the midpoint of each geometric metre.
  let pressure=1013.25
  near(atmosphereAt(airBandPick(airBandAt(0)).alt).pressureHpa,pressure)
  for (let metre=1;metre<=80000;metre++) {
    const r=6356766/(6356766+metre-.5), h=(metre-.5)*r/1000
    const kelvin=h<11 ? 288.15-6.5*h : h<20 ? 216.65 : h<32 ? 196.65+h :
      h<47 ? 228.65+2.8*(h-32) : h<51 ? 270.65 : h<71 ? 270.65-2.8*(h-51) : 214.65-2*(h-71)
    pressure*=Math.exp(-9.80665*r*r*28.9644/(8314.32*kelvin))
    if (metre%500===0)
      near(atmosphereAt(airBandPick(airBandAt(metre/1000)).alt).pressureHpa,pressure,pressure*1e-8)
  }
})

test('depth and altitude are not interchangeable; no invented shell or extrapolation', () => {
  assert.equal(earthLayers[0].topKm, 0)
  assert.equal(earthLayers.at(-1).bottomKm, EARTH_RADIUS_KM)
  assert.equal(EARTH_RADIUS_KM - earthLayers.at(-1).topKm, 1221)
  for (let i = 1; i < earthLayers.length; i++) assert.equal(earthLayers[i - 1].bottomKm, earthLayers[i].topKm)
  assert.equal(atmosphereLayers.length, 5)
  assert.ok(atmosphereLayers.some(({id, bottomKm, topKm}) => id === 'stratosphere' && bottomKm < 15 && topKm > 35))
  for (let i = 1; i < atmosphereLayers.length; i++) assert.equal(atmosphereLayers[i - 1].topKm, atmosphereLayers[i].bottomKm)
  for (const bad of [-1, 81, null, '5', NaN, Infinity]) assert.throws(() => atmosphereAt(bad), RangeError)
  for (const args of [[91, 0, 80, 12], [0, -181, 80, 12], [0, 0, NaN, 0], [0, 0, 80, 25], [0, 0, 1, 0, 91]]) {
    assert.throws(() => earthObservation(...args), RangeError)
  }
})

// Persist only model inputs. A stale/forged result must not survive replay.
test('Earth v1: replay preserves the chosen view, not derived values or arbitrary extensions', () => {
  const base = initialEarth('atmosphere')
  const good = { ...base, latitude: -45, longitude: 180, day: 353.75, hour: 23.5, alt: 50, air: 2 }
  const before = JSON.stringify(good)
  const replay = JSON.parse(before)
  assert.equal(isEarthState(replay), true)
  near(readEarth(replay).airReading.pressureHpa, 0.79779, 0.00001)
  assert.equal(JSON.stringify(replay), before)
  for (const invalid of [null, {}, [], 1, 'v1', { ...good, version:2 }, { ...good, mode:'forecast' },
    { ...good, alt:undefined }, { ...good, air:1 }, { ...good, alt:81, air:3 },
    { ...good, alt:79.75 }, { ...good, air:4 }, { ...good, interior:-1 }, { ...good, interior:4 },
    { ...good, tilt:10 }, { ...good, hour:24 }, { ...good, day:353.7 }, { ...good, longitude:181 },
    { ...good, latitude:NaN }, { ...good, airReading:{pressureHpa:1} }, { ...good, daylightHours:24 }
  ]) {
    assert.equal(isEarthState(invalid),false)
    assert.throws(()=>readEarth(invalid), RangeError)
  }
  assert.deepEqual([0,11.5,12,49.5,50,79.5,80].map(airLayer),[0,0,1,1,2,2,3])
  const high = {...base, air:4, alt:80}
  assert.equal(readEarth(high).airReading,undefined)
  assert.equal(readEarth(high).layer.id,'exosphere')
  for (const lang of ['ru','kk']) {
    assert.doesNotMatch(describeEarth(high,lang),/гПа|°C/)
    assert.match(describeEarth({...base,alt:0},lang),/1013,25|1\s013,25/)
    const core = describeEarth({...base,mode:'interior',interior:2},lang)
    assert.match(core,/2900–5150 км/)
    assert.match(core,lang==='ru'?/жидк/:/сұйық/)
    assert.match(describeEarth({...base,mode:'surface'},lang),/Астана/)
  }
})

test('paired 45° sites: swap seasons, not clocks; no fake polar day in Guide captions', () => {
  const north = {...initialEarth('motion'), latitude:45, longitude:0, hour:12}
  const south = {...north, latitude:-45}
  // June solstice: altitude at noon is 90 minus angular distance
  // from the subsolar point; the southern arc complements the northern arc.
  near(readEarth(north).observed.elevationDeg,68.44)
  near(readEarth(south).observed.elevationDeg,21.56)
  near(readEarth(north).observed.daylightHours + readEarth(south).observed.daylightHours,24)
  near(readEarth({...north,day:353.75}).observed.daylightHours, readEarth(south).observed.daylightHours)
  near(readEarth({...north,hour:0}).observed.daylightHours,readEarth(north).observed.daylightHours)
  near(readEarth({...north,tilt:0}).observed.daylightHours,12)
  assert.match(describeEarth({...south,hour:23.5},'ru'),/23:30/)
  assert.match(describeEarth({...north,latitude:90,day:80},'kk'),/көкжиекте/)
})

test('flat-map night shading crosses the date line and agrees with rotated globe normals', () => {
  const rad = Math.PI/180
  // Independent geometric test: dot product of projected point and Sun.
  for (const dec of [-23.44,0,23.44]) for (const meridian of [-180,-30,0,172.5,180]) {
    const x = Math.cos(dec*rad)*Math.cos(meridian*rad)
    const y = Math.cos(dec*rad)*Math.sin(meridian*rad)
    const z = Math.sin(dec*rad)
    for (const lat of [-85,-45,0,45,85]) {
      const {left,width} = nightBand(lat,dec,meridian)
      for (let lon=-179.5; lon<180; lon+=2) {
        const incidence = Math.cos(lat*rad)*(x*Math.cos(lon*rad)+y*Math.sin(lon*rad)) + z*Math.sin(lat*rad)
        const u = (lon+180)/360
        if (Math.abs(incidence)<1e-12) continue // boundary
        assert.equal([u-1,u,u+1].some(px=>px>=left && px<left+width),incidence<0)
      }
    }
  }
})

test('a section stays fixed to the planet, not to the glass, including when hidden', () => {
  const anchor = earthBasis(0,0)
  const headOn = earthSection(anchor,anchor)
  near(earthSectionRadius(headOn,.72,0),.72)
  near(earthSectionRadius(headOn,-.1,0),Math.hypot(.1,.1/.43))
  assert.equal(earthSectionRadius(headOn,-.8,0),undefined)
  // A point on the second exposed plane, (x,y,z)=(.72,.1,0),
  // must follow the geographic longitude under orthographic projection.
  // The old screen-fixed cut gave radius .374, not .727, at 60°.
  for (const angle of [0,12,35,60,85]) {
    const view = earthBasis(0,angle)
    const projected = .72*Math.cos(angle*Math.PI/180)
    near(earthSectionRadius(earthSection(view,anchor),projected,.1),Math.hypot(.72,.1))
  }
  const reverse = earthSection(earthBasis(0,180),anchor)
  assert.equal(earthSectionRadius(reverse,0,0),undefined)
  assert.equal(earthSectionRadius(reverse,.5,.1),undefined)
  // A sightline entirely within a rotated void has no selectable layer.
  assert.equal(earthSectionRadius(earthSection(earthBasis(0,-60),anchor),.95,0),undefined)
})

test('rotated cut: bisect 4000 world-space rays without using projected face normals', () => {
  let seed=183996, contacts=0
  const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
  const angle=()=>random()*360-180
  for (let i=0;i<4000;i++) {
    const lat=angle()/2, lon=angle(), anchorLat=angle()/2, anchorLon=angle()
    const a=lat*Math.PI/180, b=(lon-anchorLon)*Math.PI/180, c=anchorLat*Math.PI/180
    const r=Math.sqrt(random()), theta=angle()*Math.PI/180
    const x=r*Math.cos(theta), y=r*Math.sin(theta), front=Math.sqrt(1-r*r)
    // Rotate the sample into the anchor's local meridian. The observer
    // travels from the front of the sphere to the back along this ray.
    function removed(z) {
      const north=y*Math.cos(a)+z*Math.sin(a)
      const radial=z*Math.cos(a)-y*Math.sin(a)
      const east=x*Math.cos(b)+radial*Math.sin(b)
      const forward=(radial*Math.cos(b)-x*Math.sin(b))*Math.cos(c)+north*Math.sin(c)
      return forward>0 && east+.43*forward>0
    }
    const faces=earthSection(earthBasis(lat,lon),earthBasis(anchorLat,anchorLon))
    const measured=earthSectionRadius(faces,x,y)
    if (!removed(front)||removed(-front)) {
      assert.equal(measured,undefined)
      continue
    }
    let lo=-front, hi=front
    for (let j=0;j<45;j++) {
      const mid=(lo+hi)/2
      if (removed(mid)) hi=mid
      else lo=mid
    }
    near(measured,Math.hypot(x,y,lo),1e-9)
    contacts++
  }
  assert.ok(contacts>500 && contacts<3500)
})

test('inclined and polar sections recover radius on both sides of the date line', () => {
  for (const [lat,lon] of [[51.17,71.43],[-89.9,97],[90,-180],[-40,179.9]]) {
    const camera=earthBasis(lat,lon)
    const faces=earthSection(camera,camera)
    for (const face of faces) near(Math.hypot(...face),1)
    near(earthSectionRadius(faces,.25,.6),.65)
    const back=earthSection(earthBasis(-lat,lon>0?lon-180:lon+180),camera)
    assert.equal(earthSectionRadius(back,0,0),undefined)
  }
  const [crust,...other]=earthRadii(true)
  near((1-crust)*EARTH_RADIUS_KM,30)
  near(earthRadii(false)[0],.96)
  assert.deepEqual(earthRadii(false).slice(1),other)
})

test('ozone, pointer height and recalculated samples agree at every restorable altitude', () => {
  near(airBandAt(15),1+3/38)
  near(airBandAt(35),1+23/38)
  for (let alt=0;alt<=80;alt+=.5) {
    const sample=airBandPick(airBandAt(alt))
    assert.deepEqual(sample,{alt,air:airLayer(alt)})
    assert.equal(isEarthState({...initialEarth('atmosphere'),...sample}),true)
  }
  for (const band of [-.01,5,Infinity,NaN]) assert.equal(airBandPick(band),undefined)
  assert.deepEqual(airBandPick(2.999),{air:2,alt:79.5})
  const exosphere={...initialEarth('atmosphere'),...airBandPick(4.5)}
  assert.equal(readEarth(exosphere).airReading,undefined)
})

test('the daylight ruler wraps at midnight, matches solar altitude and never invents polar daylight',()=>{
  for (const latitude of [90,79,51.17,0,-33.92,-90]) for (const longitude of [-180,-154,0,71.43,180]) {
    for (const day of [80,171.25,353.75]) {
      const {daylightHours}=earthObservation(latitude,longitude,day,0)
      const intervals=earthDaylightIntervals(longitude,daylightHours)
      near(intervals.reduce((sum,[a,b])=>sum+b-a,0),daylightHours)
      for (let h=.25;h<24;h+=.5) {
        const above=earthObservation(latitude,longitude,day,h).elevationDeg>0
        assert.equal(intervals.some(([a,b])=>h>a && h<b),above)
      }
    }
  }
})

test('the noon shortcut is the brightest half-hour at every longitude, including across midnight',()=>{
  for (const longitude of [-180,-179.9,-154,-78.47,0,18.42,71.43,179,180]) {
    const noon=nearestSolarNoon(longitude)
    assert.ok(Number.isInteger(noon*2) && noon>=0 && noon<=23.5)
    for (const day of [80,171.25,353.75]) {
      const altitude=hour=>earthObservation(51.17,longitude,day,hour).elevationDeg
      const manual=Math.max(...Array.from({length:48},(_,i)=>altitude(i/2)))
      near(altitude(noon),manual)
    }
  }
  assert.equal(nearestSolarNoon(-180),0)
  assert.equal(nearestSolarNoon(180),0)
  assert.equal(nearestSolarNoon(71.43),7)
  assert.throws(()=>nearestSolarNoon(181),RangeError)
  // Side view of a right triangle: the 1 m stick at 45° casts exactly 1 m.
  near(metreShadow(45),1)
  near(metreShadow(30),Math.sqrt(3))
  near(metreShadow(60),1/Math.sqrt(3))
  assert.equal(metreShadow(90),0)
  assert.equal(metreShadow(-10),'dark')
  assert.equal(metreShadow(0),'dark')
  assert.equal(metreShadow(.2),'low')
  assert.throws(()=>metreShadow(NaN),RangeError)
  for (const {place:[latitude,longitude,ru,kk],source} of earthLandmarks) {
    const state={...initialEarth('surface'),latitude,longitude}
    assert.equal(readEarth(state).place[2],ru)
    assert.ok(describeEarth(state,'kk').includes(kk))
    assert.match(source,/^https:\/\/science\.nasa\.gov\//)
  }
})

test('an off-centre pinch keeps the surface under the midpoint without moving the observation',()=>{
  const from={x:24,y:12,distance:80}, to={x:31,y:16,distance:160}
  // Independently transform both midpoint rays into world coordinates.
  function normal({lat,lon,zoom},span) {
    const x=span.x/(100*zoom), y=span.y/(100*zoom), z=Math.sqrt(1-x*x-y*y)
    const basis=earthBasis(lat,lon)
    return [0,1,2].map(i=>x*basis[i]+y*basis[3+i]+z*basis[6+i])
  }
  for (const lat of [-72,0,51.17,78]) for (const lon of [-179,0,179]) {
    const start=Object.freeze({lat,lon,zoom:1})
    const next=pinchCamera('surface',start,100,from,to)
    assert.equal(next.zoom,2)
    assert.ok(next.lon>=-180 && next.lon<=180)
    const a=normal(start,from), b=normal(next,to)
    for (let i=0;i<3;i++) near(a[i],b[i])
  }
  const start={lat:90,lon:180,zoom:1}
  assert.equal(pinchCamera('motion',start,100,{...from,distance:0},to),start)
  assert.deepEqual(pinchCamera('atmosphere',start,100,from,to),{...start,zoom:1.45})
  assert.deepEqual(pinchCamera('interior',start,100,from,{...to,distance:400}),{...start,zoom:3.5})
  assert.deepEqual(pinchCamera('surface',start,100,{...from,x:200},{...to,distance:3}),{...start,zoom:.8})
})

test('camera and lighting follow the selected planet, never become a Guide field or a forged reading',()=>{
  const state=initialEarth('interior')
  const frame={...earthFrame(state),camera:{lat:37,lon:-179,zoom:3},actualCrust:true,sunlight:true}
  const view={version:1,state,frame}
  assert.ok(isEarthBookmark(JSON.parse(JSON.stringify(view))))
  assert.equal(isEarthState({...state,frame}),false)
  assert.equal(earthFrame({...state,interior:3},frame),frame)
  const air=earthFrame({...state,mode:'atmosphere'},frame)
  assert.deepEqual(air.camera,{...frame.camera,zoom:1})
  assert.equal(air.actualCrust,true)
  assert.equal(air.sunlight,true)
  assert.deepEqual(earthFrame({...state,latitude:-10,longitude:12},frame).camera,{lat:-10,lon:12,zoom:3})
  for (const bad of [
    null,{},[],{...frame,version:2},{...frame,sunlight:0},{...frame,other:1},
    {...frame,mode:'atmosphere'}, {...frame,camera:{lat:90,lon:0,zoom:NaN}},
    {...frame,camera:{...frame.camera,alt:0}},{...frame,camera:{...frame.camera,lon:-181}},
  ]) assert.equal(isEarthFrame(bad),false)
  for (const bad of [
    null,[],{...view,version:2},{...view,daylightHours:3},{...view,state:{...state,air:1}},
    {...view,frame:{...frame,latitude:12}},{...view,frame:{...frame,mode:'surface'}},
  ]) assert.equal(isEarthBookmark(bad),false)
})

test('private bookmark writes require readback; unknown data and other tabs survive add/remove',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const future=bookmarkPrefix+'future'
  const bytes=new Map([[future,'{"version":2}'],['unrelated','ignore']])
  const mock={
    get length(){return bytes.size},
    key:i=>[...bytes.keys()][i]??null,
    getItem:key=>bytes.get(key)??null,
    setItem:(key,value)=>bytes.set(key,value),
    removeItem:key=>bytes.delete(key),
  }
  Object.defineProperty(globalThis,'localStorage',{value:mock,configurable:true})
  try {
    const state=initialEarth('motion')
    const view={version:1,state,frame:earthFrame(state)}
    assert.equal(saveView(view),'saved')
    assert.equal(saveView(view),'duplicate')
    assert.equal(savedViews().status,'unsupported')
    const [entry]=savedViews().entries
    assert.deepEqual(entry.view,view)
    bytes.set(entry.key,'new owner')
    assert.equal(forgetView(entry),false)
    assert.equal(bytes.get(entry.key),'new owner')
    assert.equal(saveView(view),'saved')
    assert.equal(forgetView(savedViews().entries[0]),true)
    assert.equal(bytes.get(future),'{"version":2}')
    assert.equal(bytes.get('unrelated'),'ignore')
    mock.setItem=()=>{}
    assert.equal(saveView(view),'failed')
    mock.getItem=()=>{throw new Error('denied')}
    assert.equal(saveView(view),'failed')
    assert.equal(savedViews().status,'unavailable')
  } finally {
    if (original) Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  }
})
