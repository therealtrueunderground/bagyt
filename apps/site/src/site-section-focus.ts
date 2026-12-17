// Real in-page jumps sometimes resolve after React mounts. Do not steal focus
// from a descendant when the browser already landed in the requested section.
export function focusSiteSection(){
  const hash=location.hash;
  const section=document.getElementById(hash.slice(1));
  if(!section || section.contains(document.activeElement))return;
  if(!section.hasAttribute('data-section-focus')&&!['#idea','#family','#workspaces','#earth'].includes(hash))return;
  section.focus({preventScroll:true});
  section.scrollIntoView();
}
