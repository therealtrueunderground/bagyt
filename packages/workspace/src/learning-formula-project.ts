import {readFormulaExample} from './learning-formula-model.mjs'
import {emptyAstronomy} from './astronomy-domain'
import {emptyPhotometry,photometryRead} from './astronomy-photometry-domain'
import {emptyIntelligence} from './intelligence-domain'
import {newStudy,sampleStudy} from './intelligence-experiments'

/** A validated classroom configuration starts a distinct author-owned copy.
 * Never modify the current document, evaluate a formula string, or accept
 * a route from lesson content. */
export function formulaLessonProject(input:unknown,language:'ru'|'kk'){
 const e=readFormulaExample(input)
 if(!e)return
 if(e.kind==='photometry-pair'){
  const setup={a:{distance:e.distanceA,luminosity:e.luminosity},b:{distance:e.distanceB,luminosity:e.luminosity},
   background:e.background,subtract:true}
  if(Math.abs(photometryRead(setup).sourceRatio-e.expected)>1e-9)return
  return {kind:'astro-research' as const,tool:'photometry' as const,
   title:language==='ru'?'Сравнение света · по формуле':'Жарықты формула бойынша салыстыру',
   value:{...emptyAstronomy(),photometry:{...emptyPhotometry(),setup}}}
 }
 const p=emptyIntelligence(),study={...newStudy(),size:e.size,seed:e.seed}
 const measurements=sampleStudy(e.values,study)
 if(!measurements||Math.abs(measurements.full-e.expected)>1e-9)return
 return {kind:'int-research' as const,tool:'study' as const,
  title:language==='ru'?'Сравнение средних · по формуле':'Орташа мәндерді формула бойынша салыстыру',
  value:{...p,study,data:{...p.data,rows:e.values.map(x=>({x,y:0}))}}}
}
