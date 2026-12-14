import {test} from 'node:test'
import assert from 'node:assert/strict'
import {flightEnvironment,horizonProfile} from '../src/space-environment.ts'
import {addPart,analyze,emptyDesign} from '../src/space-engineering.ts'
import {ATMOSPHERE,EARTH_RADIUS,MOON_RADIUS,launch,moonPosition,step,telemetry} from '../src/space-physics.ts'

const vehicle = analyze(['command','tank','engine'].reduce((d,k)=>addPart(d,k),emptyDesign())).vehicle
const pad = launch(vehicle)
const at = (x,y,z=0)=>flightEnvironment({time:0,body:'earth',position:{x,y,z}})
const above = h=>at(0,EARTH_RADIUS+h)
const close = (actual,expected,tolerance=1e-8)=>{
  assert.ok(Math.abs(actual-expected)<tolerance,actual+' vs '+expected)
}
const rgb = css=>{
  assert.match(css,/^#[0-9a-f]{6}$/)
  return [1,3,5].map(i=>parseInt(css.slice(i,i+2),16))
}

test('preview and launch share the local horizon; rendering does not advance time or alter energy',()=>{
  const before = structuredClone(pad)
  const env = flightEnvironment(pad)
  assert.deepEqual(env,flightEnvironment(null))
  assert.equal(env.body,'earth')
  for (const key of ['altitude','earthAltitude','latitude','longitude','horizonDip','horizonDistance','stars'])
    assert.equal(env[key],0)
  assert.equal(env.air,1)
  assert.equal(env.sunLight,1)
  close(env.sunElevation,Math.PI/2)
  assert.equal(env.sunVisible,true)
  const profile = horizonProfile(env,800,470)
  assert.equal(profile.curvature,0)
  assert.equal(profile.limbRadius,null)
  assert.equal(profile.limbY(130),profile.horizonY)
  assert.deepEqual(pad,before)
  // The optical backdrop does not decide actual photovoltaic energy.
  const withSolar = {...vehicle,stages:vehicle.stages.map(s=>({...s,solar:700}))}
  assert.equal(step(withSolar,launch(withSolar),{throttle:0}).generation,0)
})

test('Earth density follows the same height profile and cutoff as measured dynamic pressure',()=>{
  const speed = 200
  for (const h of [0,7400,16000,40000,ATMOSPHERE-1,ATMOSPHERE,400000]) {
    const trial = {...pad,status:'flight',position:{x:0,y:EARTH_RADIUS+h,z:0},velocity:{x:speed,y:0,z:0}}
    const env = flightEnvironment(trial), t = telemetry(vehicle,trial)
    assert.equal(env.earthAltitude,t.altitude)
    close(env.density,2*t.pressure/(speed*speed),1e-12)
  }
  close(above(7400).air,1/Math.E)
  assert.equal(above(ATMOSPHERE).density,0)
})

test('spherical tangent geometry and projected circular limb are consistent across scales',()=>{
  const orbit = above(400000)
  close(orbit.horizonDip*180/Math.PI,19.7926,1e-4)
  close(orbit.horizonDistance,2292771.249,.001)
  const half = 400, p = horizonProfile(orbit,800,470)
  assert.equal(p.limbY(half),p.horizonY)
  assert.equal(p.limbY(0),p.limbY(800))
  assert.equal(p.limbY(0)-p.horizonY,p.curvature)
  assert.ok(p.curvature>horizonProfile(above(2000),800,470).curvature)
  // All sampled points, not just the edges, lie on the same projected circle.
  const radius = (half**2+p.curvature**2)/(2*p.curvature)
  close(p.limbRadius,radius)
  for (const x of [0,69,127,400,523,697,800])
    close(Math.hypot(x-half,p.limbY(x)-p.horizonY-radius),radius)
  for (const h of [1e-6,200,16000,400000,250000000]) {
    const e = above(h)
    close(Math.hypot(e.horizonDistance,e.radius),e.radius+h,1e-6)
    close(Math.cos(e.horizonDip),e.radius/(e.radius+h))
    for (const [w,height] of [[320,460],[1440,810],[1200,230]]) {
      const a = horizonProfile(e,w,height)
      assert.ok(a.curvature>0 && a.horizonY>height/2 && a.limbY(0)<height)
      assert.ok(a.airBand>0 && a.airBand<a.horizonY)
    }
  }
})

test('air mass is finite at sunset, reddens direct light and can traverse the limb from vacuum',()=>{
  const noon = above(0), dusk = at(EARTH_RADIUS,0), night = at(0,-EARTH_RADIUS)
  close(noon.airMass,1,.0001)
  // Independent large-radius tangent estimate: h≈s²/(2R), so the outgoing
  // half-column is a Gaussian integral with length sqrt(π R H / 2).
  close(dusk.airMass,Math.sqrt(Math.PI*EARTH_RADIUS/(2*7400)),.025)
  assert.ok(rgb(dusk.sunColor)[2]<rgb(noon.sunColor)[2])
  const [r,g,b] = rgb(dusk.skyHorizon)
  assert.ok(r>g && g>b)
  assert.ok(night.sunLight<dusk.sunLight && dusk.sunLight<noon.sunLight)
  assert.equal(night.sunVisible,false)
  assert.equal(night.stars,1)
  const grazing = at(EARTH_RADIUS+5000,-2000000)
  assert.equal(grazing.air,0)
  assert.ok(grazing.sunElevation<0 && grazing.sunVisible && grazing.airMass>1)
  assert.equal(at(EARTH_RADIUS-100,-2000000).sunVisible,false)
  assert.equal(above(400000).airMass,0)
})

test('daylight fades overhead with altitude but a thin illuminated rim survives in Earth orbit',()=>{
  const low = above(0), middle = above(35000), orbit = above(400000)
  const blue = e=>rgb(e.skyTop)[2]
  assert.ok(blue(low)>rgb(low.skyTop)[0] && blue(low)>blue(middle) && blue(middle)>blue(orbit))
  assert.equal(orbit.skyTop,'#000000')
  assert.equal(orbit.skyHorizon,'#000000')
  assert.ok(low.stars<middle.stars && middle.stars<orbit.stars)
  assert.ok(orbit.limbOpacity>0 && orbit.limbColor!=='#000000')
  assert.ok(horizonProfile(orbit,800,470).airBand<horizonProfile(low,800,470).airBand)
})

test('the limb width corresponds to the same slant optical depth on ascent and in orbit',()=>{
  for (const h of [2000,16000,29600,71060,119999,120001,178650,400000]) {
    const e = above(h)
    const {limbRadius,airBand} = horizonProfile(e,872,680)
    const focal = limbRadius*Math.tan(e.horizonDip)
    const elevation = 2*Math.atan(airBand/(2*focal))-e.horizonDip
    // Independent midpoint integration from the eye along the projected ray,
    // including any initial vacuum before the near atmosphere crossing.
    const r = EARTH_RADIUS+h, s = Math.sin(elevation), c = Math.cos(elevation)
    const end = Math.sqrt((EARTH_RADIUS+ATMOSPHERE)**2-(r*c)**2)-r*s
    const n = 4096
    let column = 0
    for (let i=0;i<n;i++) {
      const d = end*(i+.5)/n
      const height = Math.hypot(r+d*s,d*c)-EARTH_RADIUS
      if (height<ATMOSPHERE) column += Math.exp(-height/7400)*end/n
    }
    close(.1*(550/450)**4*column/7400,.5,.001)
  }
})

test('no optical step at the drag cutoff or former four-scale-height shell',()=>{
  const band = h=>horizonProfile(above(h),872,680).airBand
  const before = above(ATMOSPHERE-1), after = above(ATMOSPHERE+1)
  assert.ok(before.density>0 && after.density===0)
  for (const key of ['skyTop','skyMiddle','skyHorizon']) assert.equal(before[key],after[key])
  for (const key of ['stars','limbOpacity']) close(before[key],after[key],.00001)
  close(band(ATMOSPHERE-1),band(ATMOSPHERE+1),.002)
  close(band(29600),(band(29500)+band(29700))/2,.01)
  let previous = Infinity
  for (const h of [0,2000,16000,29600,71060,120000,178650,400000]) {
    const e = above(h), width = band(h)
    assert.ok(width>0 && width<previous)
    previous = width
    const [top,middle,horizon] = [e.skyTop,e.skyMiddle,e.skyHorizon].map(rgb)
    assert.ok(middle.every((value,i)=>top[i]<=value && value<=horizon[i]))
    assert.ok(rgb(e.limbOuterColor)[2]>rgb(e.limbOuterColor)[0])
  }
})

test('Moon-relative angles track its moving centre; no blue sky or haze even in full daylight',()=>{
  for (const time of [0,175321,539120]) {
    const m = moonPosition(time)
    for (const h of [0,2000,100000,23000000]) {
      const d = MOON_RADIUS+h
      const env = flightEnvironment({time,body:'moon',position:{x:m.x+d*.5,y:m.y+d*.5,z:d/Math.sqrt(2)}})
      close(env.altitude,h,1e-6)
      close(env.latitude,Math.PI/4)
      close(env.longitude,Math.PI/4)
      assert.ok(env.earthAltitude>300000000 && env.sunVisible && env.sunLight>0)
      for (const key of ['air','density','airMass','limbOpacity']) assert.equal(env[key],0)
      for (const key of ['skyTop','skyMiddle','skyHorizon','limbColor','limbOuterColor']) assert.equal(env[key],'#000000')
      assert.equal(horizonProfile(env,800,470).airBand,0)
      if (h>0) assert.ok(env.horizonDip>above(h).horizonDip)
    }
  }
})
