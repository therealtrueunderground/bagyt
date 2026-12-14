import {analyze, fuelBudget, idealDeltaV, PARTS, type Design, type Engineering} from './space-engineering.ts'
import {ATMOSPHERE, EARTH_GRAVITY, EARTH_MU, EARTH_RADIUS, G0} from './space-physics.ts'

// Target altitude above the model Earth (m), fuel left (kg), optional peak
// proper acceleration (multiples of g₀). A target never changes the dynamics.
export type MissionGoal={
  name:string; kind:'altitude'|'orbit'; altitude:number; reserve:number; maxLoad:number|null
}
export const defaultMissionGoal:MissionGoal={name:'',kind:'altitude',altitude:50,reserve:0,maxLoad:null}
const range=(v:unknown,min:number,max:number):v is number=>typeof v==='number' && v>=min && v<=max
export function isMissionGoal(x:unknown):x is MissionGoal {
  if (!x || typeof x!=='object' || Object.getPrototypeOf(x)!==Object.prototype) return false
  const g=x as Record<string,unknown>
  return Object.keys(g).length===5 && Object.keys(defaultMissionGoal).every(k=>Object.hasOwn(g,k)) &&
    typeof g.name==='string' && g.name.length<=80 && !/[\u0000-\u001f\u007f\uD800-\uDFFF]/u.test(g.name) &&
    (g.kind==='altitude' || g.kind==='orbit') && range(g.altitude,1,2_000_000) &&
    (g.kind!=='orbit' || g.altitude>ATMOSPHERE) && range(g.reserve,0,1e6) &&
    (g.maxLoad===null || range(g.maxLoad,.1,100))
}

type Stages=Engineering['stages']
// Sum the ideal stage contributions in burn order. The last kilograms are
// reserved on the upper stages, not double-counted in every tank. Traversing
// the stack in reverse is just bookkeeping for the mass carried by each stage.
function usableDeltaV(stages:Stages,reserve:number,fill?:number) {
  let mass=0, above=0, dv=0
  for(let i=stages.length-1;i>=0;i--){
    const s=stages[i]!, fuel=fill===undefined ? s.fuel : s.usableCapacity*fill
    mass+=s.dryMass+fuel
    const available=Math.max(0,fuel-Math.max(0,reserve-above))
    dv+=idealDeltaV(s.thrust,s.flow,mass,available)
    above+=fuel
  }
  return dv
}

// A reproducible design comparison, not a search for an optimal loadout:
// all tanks feeding engines get the SAME percentage. Filling a passive
// stage's empty tank would make the design invalid. With this restriction
// the stage mass ratios are monotone in the common fraction.
function minimumCharge(a:Engineering,goal:MissionGoal,dv:number,capacity:number) {
  if(!a.canLaunch || !capacity || usableDeltaV(a.stages,goal.reserve,1)<dv) return null
  let low=goal.reserve/capacity, high=1
  for(let i=0;i<44;i++){
    const mid=(low+high)/2
    if(usableDeltaV(a.stages,goal.reserve,mid)<dv) low=mid
    else high=mid
  }
  return high*capacity
}

// Compare fuel burned by each stage, not lost dry mass. For this ideal
// comparison only, drop each spent stage immediately. A retained stage
// still contributes its mass and sets a load limit until then.
function currentBurn(a:Engineering,dv:number,maxLoad:number|null) {
  if(!a.canLaunch) return null
  let used=0, left=dv
  const burns=[]
  for(const [i,s] of a.stages.entries()) {
    const b=fuelBudget(s,left)
    if(!b || b.used===0) continue
    const endMass=s.mass-b.used
    const endLoad=s.thrust/endMass/G0
    const limit=Math.min(...a.stages.slice(i).map(stage=>stage.limit))/G0
    burns.push({stage:i+1,used:b.used,endMass,endLoad,limit,
      overLimit:endLoad>Math.min(limit,maxLoad??Infinity)})
    used+=b.used
    left=b.shortfall
    if(left<1e-8) return {used,burns}
  }
  return null
}

export function missionRequirements(design:Design,goal:MissionGoal) {
  if(!isMissionGoal(goal)) throw new RangeError('Invalid mission goal')
  // OpenStax University Physics I, §§13.3–4. Isolated spherical Earth,
  // non-rotating surface, starts at rest, no air or steering losses.
  // x² = 2(ε + μ/R) ≥ v² for r≥R; dx/dt = v·a_thrust/x ≤ |a_thrust|.
  // Thus x is an energy floor on Δv, not a flight plan or a success flag.
  const r=EARTH_RADIUS+goal.altitude
  const liftEnergy=EARTH_MU*goal.altitude/(EARTH_RADIUS*r) // J/kg
  const circularSpeed=Math.sqrt(EARTH_MU/r)
  const deltaV=Math.sqrt(2*liftEnergy+(goal.kind==='orbit' ? circularSpeed**2 : 0))
  const a=analyze(design)
  const capacity=a.stages.reduce((total,s)=>total+s.capacity,0)
  const usableCapacity=a.stages.reduce((total,s)=>total+s.usableCapacity,0)
  const minimumFuel=minimumCharge(a,goal,deltaV,usableCapacity)
  const burn=currentBurn(a,deltaV,goal.maxLoad)
  const idealBurn=burn?.used??null
  const spendable=Math.max(0,a.fuel-goal.reserve)
  const available=usableDeltaV(a.stages,goal.reserve)
  const stage=a.stages[0]
  // Full power on the pad: the mass must drop strictly below F/g. This
  // estimate is separate from the ideal impulse budget; never add them
  // together (after the pad burn the vehicle is lighter).
  const massMargin=a.thrust/EARTH_GRAVITY-a.mass
  const padCost=Math.max(0,-massMargin)
  const padSeconds=stage?.flow && stage.fuel>padCost ? padCost/stage.flow : null
  const padFuel=padSeconds===null ? null : padCost
  const limit=a.limit/G0
  const weakest=design.parts.find(p=>PARTS[p.kind].limit===a.limit)
  return {
    deltaV,circularSpeed,liftEnergy,available,shortfall:Math.max(0,deltaV-available),
    capacity,minimumFuel,idealBurn,remaining:idealBurn===null ? null : Math.max(0,a.fuel-idealBurn),
    fuel:a.fuel,canLaunch:a.canLaunch,twr:a.twr,massMargin,padSeconds,padFuel,
    usableCapacity,spendable,burns:burn?.burns??[],
    padLoad:EARTH_GRAVITY/G0,loadLimit:limit,startLoad:a.load/G0,weakest:weakest?.kind??null,
    effectiveLimit:Math.min(limit,goal.maxLoad??Infinity),
  }
}
