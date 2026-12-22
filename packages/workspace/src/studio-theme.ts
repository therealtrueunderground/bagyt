import {useSyncExternalStore} from 'react'
import './studio-theme.css'

/** The look of the engineering scene on this device. It never enters a project. */
const key='bagyt-studio-theme',watchers=new Set<()=>void>()
let dark=false
try{dark=localStorage.getItem(key)==='dark'}catch{ /* Stays light without storage. */ }
export function setStudioDark(next:boolean){
 dark=next
 try{localStorage.setItem(key,next?'dark':'light')}catch{ /* Lasts until reload. */ }
 for(const changed of watchers)changed()
}
const watch=(changed:()=>void)=>{watchers.add(changed);return()=>{watchers.delete(changed)}}
export const useStudioDark=()=>useSyncExternalStore(watch,()=>dark,()=>false)
export const sceneColours={
 light:{sky:'#eef3f5',floor:'#e6edf0',major:['#a9b8c4','#cfdae1'],minor:['#b7c5cf','#dbe4e9'],outline:'#2f4a60'},
 dark:{sky:'#141d26',floor:'#141c24',major:['#5d7386','#33424f'],minor:['#465969','#25323d'],outline:'#a9c0d2'},
} as const
