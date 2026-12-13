import { useRef, useState } from 'react';
import { atlasLenses, HomeApproach, HomeField, v1Node } from '@bagyt/workspace';
import type { MobileHomeProps } from '@bagyt/workspace';
import { apollo17 } from '../../../ui/media/apollo17';

const copy = {
  ru: {
    title: 'Куда заглянем?', resume: 'Продолжить', source: 'О снимке',
    space: 'Космос', canyon: 'Чарын', all: 'Все интересы', atlas: 'Ещё в Атласе',
    earth: 'Где здесь остров?', island: 'Мадагаскар', africa: 'Юг Африки', openSpace: 'Космос', globe: 'Открыть глобус',
    zoom: 'Приблизить', reset: 'Вся Земля', size: 'Приблизить остров на снимке вдвое',
    origin: '7 декабря 1972 года. При увеличении показан фрагмент того же снимка.',
    far: {
      guided: 'Справа от Африки остров. Коснись фото, чтобы его разглядеть.',
      compare: 'Приблизь остров справа от Африки. Что исчезнет из кадра?',
      studio: 'Как показать остров и не потерять из виду материк?'
    },
    near: {
      guided: 'В центре теперь остров. Сам остров не вырос, крупнее стала его фотография.',
      compare: 'На экране остров стал вдвое длиннее. А изменилась ли длина берега в природе?',
      studio: 'Фрагмент увеличен вдвое. Можно ли измерить расстояния одной линейкой по всему снимку выпуклой Земли? Сравни с плоским планом.'
    },
    mainland: {
      guided: 'Теперь в центре материк. Найди полоску воды между ним и островом.',
      compare: 'Тот же масштаб, другой центр. Видно ли теперь больше материка?',
      studio: 'Два фрагмента снимка увеличены одинаково. По каким деталям можно совместить их без карты?'
    },
    swap: 'Сравнить', swipe: 'Смахни фото вбок или нажми кнопку сравнения.',
    create: 'Новый проект', missing: 'Не удалось показать снимок.'
  },
  kk: {
    title: 'Қайда көз саламыз?', resume: 'Жалғастыру', source: 'Сурет туралы',
    space: 'Ғарыш', canyon: 'Шарын', all: 'Барлық бағыт', atlas: 'Атластан тағы не табасың?',
    earth: 'Арал қай жерде?', island: 'Мадагаскар', africa: 'Африканың оңтүстігі', openSpace: 'Ғарыш', globe: 'Глобусты ашу',
    zoom: 'Үлкейту', reset: 'Жерді толық көру', size: 'Суретті екі есе үлкейту',
    origin: '1972 жылғы 7 желтоқсан. Үлкейткенде осы суреттің бір бөлігі көрінеді.',
    far: {
      guided: 'Африканың оң жағындағы аралды көру үшін суретті түрт.',
      compare: 'Африканың оң жағындағы аралды үлкейт. Не кадрға сыймай қалды?',
      studio: 'Арал мен материкті бір кадрда қалай көрсетер едің?'
    },
    near: {
      guided: 'Енді ортада арал тұр. Аралдың өзі емес, суреті үлкейді.',
      compare: 'Экрандағы арал екі есе ұзарды. Ал шын өмірде жағалаудың ұзындығы өзгерді ме?',
      studio: 'Суреттің бір бөлігі екі есе үлкейді. Жер шар тәрізді. Суреттің әр тұсындағы арақашықтықты бір масштабпен өлшеуге бола ма? Жазық жоспармен салыстыр.'
    },
    mainland: {
      guided: 'Енді ортада материк тұр. Материк пен аралдың арасындағы суды тап.',
      compare: 'Масштаб бірдей, бірақ суреттің ортасы өзгерді. Енді материктің көбірек бөлігі көріне ме?',
      studio: 'Бір суреттің екі бөлігі бірдей үлкейтілді. Картасыз оларды қандай белгілері арқылы біріктіруге болады?'
    },
    swap: 'Салыстыру', swipe: 'Суретті бір жаққа сырғыт немесе салыстыру батырмасын бас.',
    create: 'Жаңа жоба', missing: 'Сурет ашылмады.'
  }
} as const;

const lenses = ['subject', 'concept', 'profession', 'template'] as const;
type Observation = Pick<MobileHomeProps, 'lang' | 'mode' | 'onSelectNode'>;

function Earth({ lang, mode, onSelectNode }: Observation) {
  const t = copy[lang];
  const [view, setView] = useState<'whole'|'island'|'africa'>('whole');
  const near = view !== 'whole';
  const swipe = useRef<{id:number; x:number; y:number} | null>(null);
  const moved = useRef(false);
  const other = view === 'island' ? 'africa' : 'island';
  const [failed, fail] = useState(false);
  const scale = near && mode !== 'guided' && v1Node('concept:plan', lang);
  return <section aria-label={t.earth}>
    <div className="pocket-earth">
      {failed ? <p role="status">{t.missing} {apollo17.alt[lang]}</p> :
        <button type="button" className="pocket-view" aria-label={near ? t.reset : t.size} data-photo-view={view}
          aria-pressed={near} aria-describedby="pocket-view-alt"
          onPointerDown={e => {
            moved.current = false;
            swipe.current = e.isPrimary && e.button === 0
              ? { id:e.pointerId, x:e.clientX, y:e.clientY } : null;
          }}
          onPointerCancel={() => { swipe.current = null; }}
          onPointerUp={e => {
            const start = swipe.current;
            swipe.current = null;
            if (!start || start.id !== e.pointerId) return;
            const dx = e.clientX - start.x;
            if (Math.abs(dx) < Math.max(36, 1.5 * Math.abs(e.clientY - start.y))) return;
            moved.current = true;
            setView(dx > 0 ? 'africa' : 'island');
          }}
          onClick={e => {
            // A horizontal drag can also generate a click. Keyboard activation has detail 0.
            if (!moved.current || !e.detail) setView(near ? 'whole' : 'island');
            moved.current = false;
          }}>
          <img src={apollo17.src} alt={apollo17.alt[lang]} width={apollo17.width} height={apollo17.height}
            id="pocket-view-alt" draggable={false} fetchPriority="high" onError={() => { setView('whole'); fail(true); }}/>
          <span>{near ? '− ' + t.reset : '+ ' + t.zoom}</span>
        </button>}
      <div className="pocket-caption">
        {!failed && <div aria-live="polite" aria-atomic="true">
          <h2>{view === 'whole' ? t.earth : t[view]}</h2>
          <p>{(view === 'africa' ? t.mainland : near ? t.near : t.far)[mode]}</p>
        </div>}
        {near && <>
          <p className="pocket-gesture">{t.swipe}</p>
          <button type="button" data-photo-compare={other} onClick={() => setView(other)}>
            {t.swap}: {t[other]} <span aria-hidden="true">{other === 'island' ? '←' : '→'}</span>
          </button>
        </>}
        <button type="button" data-mobile-globe onClick={()=>onSelectNode('phenomenon:space-earth')}>
          {t.globe} <span aria-hidden="true">→</span>
        </button>
        <button type="button" data-home-interest="interest:space" onClick={() => onSelectNode('interest:space')}>
          {t.openSpace} <span aria-hidden="true">→</span>
        </button>
        {scale && <button type="button" data-mobile-scale onClick={() => onSelectNode(scale.id)}>
          {scale.title} <span aria-hidden="true">→</span>
        </button>}
      </div>
    </div>
    <div className="v1-field-foot">
      <span>NASA · Apollo 17</span>
      <details>
        <summary>{t.source}</summary>
        <p>{apollo17.credit} · {t.origin}</p>
        <p><a href={apollo17.source} target="_blank" rel="noopener noreferrer">{apollo17.source}</a></p>
      </details>
    </div>
  </section>;
}

// Switching a lens is local view state, not a new project or a saved interest.
// Resume only points at a committed revision and uses Workspace's normal guard.
export function MobileHome({ lang, mode, onMode, onStart, resume, recent, disabled, onSelectNode, navigate }: MobileHomeProps) {
  const t = copy[lang];
  const [scene, choose] = useState<'space' | 'canyon'>('space');
  const saved = resume ?? recent?.[0];
  return <div className="pocket-home" data-experience={mode}>
    {saved && <button type="button" className="pocket-resume" data-mobile-resume onClick={saved.open} disabled={disabled}>
      <span>{t.resume}</span><strong dir="auto">{saved.title}</strong><span aria-hidden="true">→</span>
    </button>}
    <h1 className="visually-hidden" id="pocket-heading">{t.title}</h1>
    <div className="pocket-choice" role="group" aria-labelledby="pocket-heading">
      {(['space', 'canyon'] as const).map(id =>
        <button key={id} type="button" aria-pressed={id === scene} data-mobile-scene={id}
          onClick={() => choose(id)}>{t[id]}</button>)}
      <button type="button" data-home-catalog="interest" onClick={() => onSelectNode('catalog:interest')}>
        {t.all} <span aria-hidden="true">→</span>
      </button>
    </div>
    {scene === 'space' ? <Earth lang={lang} mode={mode} onSelectNode={onSelectNode}/> :
      <HomeField lang={lang} mode={mode} onSelectNode={onSelectNode}/>}
    <HomeApproach lang={lang} mode={mode} onMode={onMode} onSelectNode={onSelectNode} onStart={onStart}
      disabled={disabled} navigate={navigate} resume={resume} recent={recent} mobileScene={scene}/>
    <section className="pocket-links">
      <h2>{t.atlas}</h2>
      {lenses.map(id =>
        <button key={id} type="button" data-home-catalog={id} onClick={() => onSelectNode('catalog:' + id)}>
          {atlasLenses[lang][id]} <span aria-hidden="true">→</span>
        </button>)}
    </section>
    {mode === 'studio' && <button className="v1-btn v1-primary" type="button" onClick={() => navigate('workshop')}>{t.create}</button>}
  </div>;
}
