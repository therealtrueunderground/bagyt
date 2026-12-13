import { useId, useLayoutEffect, useRef, useState } from 'react';
import { mount, zoomStops, type PlanCanvasProps } from './controller';
import { viewOf, type Placement } from './geometry';
import { paint } from './draw';
import './scene.css';

export type { PlanCanvasProps } from './controller';

/** Render the actual plan at fit-to-page, without transient selections or handles. */
export function paintPlanPreview(ctx: CanvasRenderingContext2D, project: PlanCanvasProps['project']) {
  const {width,height} = ctx.canvas;
  paint(ctx,width,height,viewOf(project.room,width,height),project,null,null);
}

const labels = {
  ru: { group: 'Масштаб плана', out: 'Уменьшить', in: 'Увеличить', fit: 'Вписать',
    drag: 'При перетаскивании', edges: 'По краям предметов',
    pan: 'Сдвиг увеличенного плана: средняя кнопка мыши или стрелки на клавиатуре.' },
  kk: { group: 'Жоспар масштабы', out: 'Кішірейту', in: 'Үлкейту', fit: 'Сыйғызу',
    drag: 'Сүйрегенде', edges: 'Заттардың шетімен',
    pan: 'Үлкейтілген жоспарды тінтуірдің ортаңғы түймесімен немесе пернетақтадағы көрсеткілермен жылжытыңыз.' }
};

export function PlanCanvas(props: PlanCanvasProps) {
  const caption = props.desktopCamera && labels[props.desktopCamera];
  const placementLabel = props.language && labels[props.language];
  const hint = useId();
  const choice = useId();
  const [placement, setPlacement] = useState<Placement>('grid');
  const [percent, showZoom] = useState<number>(zoomStops[0]);
  const node = useRef<HTMLCanvasElement>(null);
  const stage = useRef<ReturnType<typeof mount> | null>(null);
  useLayoutEffect(() => {
    if (!node.current) return;
    const live = mount(node.current, props, paint, showZoom);
    stage.current = live;
    return () => { live.dispose(); stage.current = null; };
  }, []);
  useLayoutEffect(() => {
    stage.current?.update(props);
    stage.current?.setPlacement(placementLabel ? placement : 'grid');
  });
  return <>
    {caption && <div className="bagyt-plan-camera" data-plan-camera="" role="group" aria-label={caption.group}>
      <button type="button" data-camera="out" disabled={percent === zoomStops[0]} aria-label={caption.out}
        title={caption.out} onClick={() => stage.current?.zoom('out')}>−</button>
      <output data-zoom="" aria-label={caption.group}>{percent}%</output>
      <button type="button" data-camera="in" disabled={percent === zoomStops.at(-1)} aria-label={caption.in}
        title={caption.in} onClick={() => stage.current?.zoom('in')}>+</button>
      <button type="button" data-camera="fit" onClick={() => stage.current?.zoom('fit')}>{caption.fit}</button>
      <span id={hint}>{caption.pan}</span>
    </div>}
    {placementLabel && <div className="bagyt-plan-placement" role="radiogroup" aria-labelledby={choice}>
      <span id={choice}>{placementLabel.drag}</span>
      <div>{(['unit', 'grid', 'edges'] as const).map(mode =>
        <label key={mode}>
          <input type="radio" name={choice} data-placement={mode} value={mode}
            checked={placement === mode} onChange={() => setPlacement(mode)}/>
          <span>{mode === 'edges' ? placementLabel.edges : mode === 'grid' ? '5 см' : '1 см'}</span>
        </label>
      )}</div>
    </div>}
    <canvas className="bagyt-plan" ref={node} data-plan="" data-selected={props.selected ?? ''}
      data-route={props.route?.status} tabIndex={caption ? 0 : undefined} aria-describedby={caption ? hint : undefined}
      role="img" aria-label={props.label}>{props.label}</canvas>
  </>;
}
