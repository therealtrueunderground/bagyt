import type {ReactNode,Ref} from 'react'

export type ShelfItem={
 id:string;label:string;run:()=>void;icon:ShelfIcon;keys?:string
 pressed?:boolean;expanded?:boolean;disabled?:boolean;hint?:string;data:Record<`data-${string}`,string>;buttonRef?:Ref<HTMLButtonElement>
}
const icons={
 select:<path d="M5.2 3.2 15.4 9l-4.5 1.4-2 4.4z"/>,
 marquee:<rect x="3.2" y="3.2" width="13.6" height="13.6" rx="1" strokeDasharray="3.1 2.3"/>,
 translate:<path d="M10 2.6v14.8M2.6 10h14.8M7.9 4.7 10 2.6l2.1 2.1M7.9 15.3l2.1 2.1 2.1-2.1M4.7 7.9 2.6 10l2.1 2.1M15.3 7.9l2.1 2.1-2.1 2.1"/>,
 rotate:<path d="M15.7 7.4a6.4 6.4 0 1 0 .7 3.6M16.3 3.4v4.2h-4.2"/>,
 scale:<path d="M3.4 8.6v8h8M3.4 16.6 16.6 3.4M11.2 3.4h5.4v5.4"/>,
 measure:<path d="M2.7 12.8 12.8 2.7l4.5 4.5L7.2 17.3zM5.8 9.7l1.8 1.8M8.2 7.3l2.6 2.6M10.6 4.9l1.8 1.8"/>,
 ports:<path d="M8 6.2H5.9a3.8 3.8 0 0 0 0 7.6H8M12 6.2h2.1a3.8 3.8 0 0 1 0 7.6H12M7.2 10h5.6"/>,
 add:<path d="M10 3.6v12.8M3.6 10h12.8"/>,
 group:<path d="M3.2 3.2h5.6v5.6H3.2zM11.2 11.2h5.6v5.6h-5.6zM12 4.6h3.4V8M8 15.4H4.6V12"/>,
 component:<path d="M10 2.7 16.4 6.2v7.6L10 17.3l-6.4-3.5V6.2zM3.8 6.4 10 9.8l6.2-3.4M10 9.8v7.3"/>,
 duplicate:<path d="M7.2 7.2h9.4v9.4H7.2zM12.8 7.2V3.4H3.4v9.4h3.8"/>,
 delete:<path d="M3.8 5.6h12.4M7.8 5.6V3.4h4.4v2.2M5.4 5.6l.7 11h7.8l.7-11M8.5 8.6v5M11.5 8.6v5"/>,
} satisfies Record<string,ReactNode>
export type ShelfIcon=keyof typeof icons

/** The tools of the scene in one column by its left edge. On a phone the same buttons form a row with captions. */
export function SpatialShelf({label,groups}:{label:string;groups:readonly (readonly ShelfItem[])[]}){
 return <div className="sp-shelf" role="group" aria-label={label} data-sp-shelf>
  {groups.map((items,i)=><div key={i}>{items.map(({id,label,run,icon,keys,pressed,expanded,disabled,hint,data,buttonRef})=>
   <button key={id} type="button" {...data} ref={buttonRef} aria-pressed={pressed} aria-expanded={expanded} disabled={disabled}
    title={(hint??label)+(keys?' · '+keys:'')} onClick={run}>
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{icons[icon]}</svg>
    <span>{label}</span>
   </button>)}</div>)}
 </div>
}
