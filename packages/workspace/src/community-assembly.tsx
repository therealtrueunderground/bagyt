import {useState} from "react";
import {KitPreview} from "./community-preview";
import {appendNode, hasConnections, targetsFor, withoutNodes} from "./community-composition";
import {
  asAssembly, layoutFor, MAX_ASSEMBLY_NODES, nodeType, PACKAGE_PORTS, PRIMITIVES, PRIMITIVE_IDS,
  type CommunityPackage, type CommunityLocale, type KitLayout,
} from "./community-schema";

export function AssemblyEditor({kit,locale,selected,onChange}:{
  kit:CommunityPackage; locale:CommunityLocale; selected:string; onChange:(next:CommunityPackage)=>void;
}) {
  const t = (ru:string,kk:string) => locale === "ru" ? ru : kk;
  const layout = layoutFor(kit);
  const {nodes,wires} = layout;
  const [cursor,setCursor] = useState(0);
  const [pin,setPin] = useState("");
  const [target,setTarget] = useState("");
  const [extra,setExtra] = useState("");
  const active = Math.min(cursor,nodes.length-1);
  const node = nodes[active]!;
  const from = active + 1;
  const kind = nodeType(kit.components,node.ref);
  const outputs = Object.keys(PACKAGE_PORTS[kind].output);
  const output = outputs.includes(pin) ? pin : outputs[0] ?? "";
  const allowed = targetsFor(layout,kit.components,from,output);
  const destination = allowed.find(x => x.to + ":" + x.input === target) ?? allowed[0];
  const update = (next:KitLayout) => onChange(asAssembly(kit,next));
  const refLabel = (ref:string) => kit.components.find(c=>c.componentId === ref)?.title[locale]
    || PRIMITIVES[nodeType(kit.components,ref)].name[locale];
  const label = (id:number) => id + ". " + refLabel(nodes[id-1]!.ref);
  const occupied = (col:number,row:number) => nodes.some((n,i)=>i !== active && n.col===col && n.row===row);
  const linked = hasConnections(layout,new Set([from]));
  const local = nodes.filter(n=>!n.ref.startsWith("@")).length;
  const canDelete = !linked && (node.ref.startsWith("@") || local>1);
  const addRef = extra && (extra.startsWith("@") || kit.components.some(c=>c.componentId === extra)) ? extra : selected;
  function add() {
    const next = appendNode(layout,addRef);
    if (next) { update(next); setCursor(nodes.length); setPin(""); setTarget(""); }
  }
  function move(col:number,row:number) {
    if (!occupied(col,row)) update({...layout, nodes:nodes.map((n,i)=>i===active?{...n,col,row}:n)});
  }
  return <div className="bc-assembly" data-testid="community-assembly">
    <h3>{t("Сборка в проекте","Жобадағы құрастырма")}</h3>
    <p className="bc-muted">{t("Задайте расположение и связи. Входы, выходы и действие задаёт тип компонента. Доступны только совместимые пары.",
      "Орналасуы мен байланыстарын орнатыңыз. Кірістерді, шығыстарды және әрекетті компонент түрі анықтайды. Тек үйлесімді жұптар қолжетімді.")}</p>
    <KitPreview kit={kit} locale={locale} interactive/>
    <div className="bc-pair">
      <label>{t("Что добавить","Қосылатын нысан")}
        <select data-testid="community-place-ref" value={addRef} onChange={e=>setExtra(e.currentTarget.value)}>
          <optgroup label={t("Из этого набора","Осы жинақтан")}>
            {kit.components.map(c=><option key={c.componentId} value={c.componentId}>{c.title[locale] || c.componentId}</option>)}
          </optgroup>
          <optgroup label={t("Базовые элементы лаборатории","Зертхананың негізгі элементтері")}>
            {PRIMITIVE_IDS.map(id=><option value={"@" + id} key={id}>{PRIMITIVES[id].name[locale]}</option>)}
          </optgroup>
        </select>
      </label>
      <button data-testid="community-place" type="button" disabled={nodes.length>=MAX_ASSEMBLY_NODES} onClick={add}>
        + {t("Разместить","Орналастыру")} ({nodes.length} / {MAX_ASSEMBLY_NODES})</button>
    </div>
    <label>{t("Выбранный объект","Таңдалған нысан")}
      <select data-testid="community-node" value={active} onChange={e=>{setCursor(Number(e.currentTarget.value));setPin("");setTarget("");}}>
        {nodes.map((n,i)=><option key={i} value={i}>{label(i+1)} · ({n.col+1}, {n.row+1}){n.ref.startsWith("@") ? " · " + t("основа","негіз") : ""}</option>)}
      </select>
    </label>
    <div className="bc-pair">
      {(["col","row"] as const).map(axis=><label key={axis}>{axis==="col" ? t("Столбец","Баған") : t("Строка","Жол")}
        <select value={node[axis]} data-testid={"community-node-"+axis}
          onChange={e=>axis==="col"?move(Number(e.currentTarget.value),node.row):move(node.col,Number(e.currentTarget.value))}>
          {Array.from({length:axis==="col" ? 10:8},(_,i)=>
            <option key={i} value={i} disabled={axis==="col"?occupied(i,node.row):occupied(node.col,i)}>{i+1}</option>)}
        </select>
      </label>)}
    </div>
    <div className="bc-actions">
      <button type="button" data-testid="community-remove-node" disabled={!canDelete} onClick={()=>{
        if (!canDelete) return;
        update(withoutNodes(layout,new Set([from])));setCursor(0);setPin("");setTarget("");
      }}>{t("Убрать объект","Нысанды алып тастау")}</button>
      {!canDelete && <span className="bc-meta">{linked ? t("Сначала удалите связи объекта.","Алдымен нысан байланыстарын жойыңыз.") :
        t("В сборке нужен хотя бы один объект набора.","Құрастырмада жинақтың кемінде бір нысаны болуы керек.")}</span>}
    </div>
    {output && <>
      <div className="bc-pair">
        <label>{t("Выход","Шығыс")}
          <select data-testid="community-output" value={output} onChange={e=>{setPin(e.currentTarget.value);setTarget("");}}>
            {outputs.map(o=><option key={o} value={o}>{label(from)} · {o}</option>)}
          </select>
        </label>
        <label>{t("Совместимый вход","Үйлесімді кіріс")}
          <select data-testid="community-input" disabled={!destination} value={destination ? destination.to+":"+destination.input : ""}
            onChange={e=>setTarget(e.currentTarget.value)}>
            {!destination && <option value="">{t("Свободных входов нет","Бос кіріс жоқ")}</option>}
            {allowed.map(w=><option key={w.to+":"+w.input} value={w.to+":"+w.input}>{label(w.to)} · {w.input}</option>)}
          </select>
        </label>
      </div>
      <div className="bc-actions"><button type="button" data-testid="community-connect" disabled={!destination} onClick={()=>{
        if (destination) update({...layout,wires:[...wires,destination]});
      }}>{t("Соединить","Жалғау")}</button></div>
    </>}
    {!!wires.length && <ul className="bc-contents" data-testid="community-connections">
      {wires.map((w,index)=><li key={[w.from,w.output,w.to,w.input].join(":")}>
        <span>{label(w.from)} · {w.output} → {label(w.to)} · {w.input}</span>
        <button type="button" aria-label={t("Разъединить","Ажырату") + ": " + label(w.from)+" "+w.output+" → "+label(w.to)+" "+w.input}
          onClick={()=>update({...layout,wires:wires.filter((_,i)=>i!==index)})}>{t("Разъединить","Ажырату")}</button>
      </li>)}
    </ul>}
    {!!kit.meta?.requires.length && <p className="bc-meta">{t("Базовые элементы","Негізгі элементтер")}: {kit.meta.requires.map(x=>PRIMITIVES[x].name[locale]).join(", ")}</p>}
  </div>;
}
