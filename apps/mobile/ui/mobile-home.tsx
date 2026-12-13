import { useState } from 'react';
import { atlasLenses, HomeApproach, HomeField, v1Node } from '@bagyt/workspace';
import type { MobileHomeProps } from '@bagyt/workspace';
import { apollo17 } from '../../../ui/media/apollo17';

const copy = {
  ru: {
    title: 'Куда заглянем?', resume: 'Продолжить', source: 'О снимке',
    space: 'Космос', canyon: 'Чарын', all: 'Все интересы', atlas: 'Ещё в Атласе',
    earth: 'Земля из космоса', island: 'Мадагаскар', openSpace: 'Исследовать космос', globe: 'Открыть глобус',
    zoom: 'Приблизить', reset: 'Вся Земля', size: 'Приблизить остров на снимке вдвое',
    origin: '7 декабря 1972 года. При увеличении показан фрагмент того же снимка.',
    far: {
      guided: 'Справа от Африки остров. Коснись фото, чтобы его разглядеть.',
      compare: 'Приблизь остров справа от Африки. Что исчезнет из кадра?',
      studio: 'Как показать остров и не потерять его положение относительно Африки? Сравни два кадра.'
    },
    near: {
      guided: 'В центре теперь остров. Сам остров не вырос, крупнее стала его фотография.',
      compare: 'Остров на экране стал вдвое длиннее. Теперь видно меньше океана. А изменилась ли длина берега в природе?',
      studio: 'Фрагмент увеличен вдвое. Можно ли измерить расстояния одной линейкой по всему снимку выпуклой Земли? Сравни с плоским планом.'
    },
    create: 'Новый проект', missing: 'Не удалось показать снимок.'
  },
  kk: {
    title: 'Қайда көз саламыз?', resume: 'Жалғастыру', source: 'Сурет туралы',
    space: 'Ғарыш', canyon: 'Шарын', all: 'Барлық бағыт', atlas: 'Атластан тағы не табасың?',
    earth: 'Жердің ғарыштан көрінісі', island: 'Мадагаскар', openSpace: 'Ғарышты зерттеу', globe: 'Глобусты ашу',
    zoom: 'Үлкейту', reset: 'Жерді толық көру', size: 'Суретті екі есе үлкейту',
    origin: '1972 жылғы 7 желтоқсан. Үлкейткенде осы суреттің бір бөлігі көрінеді.',
    far: {
      guided: 'Африканың оң жағындағы аралды көру үшін суретті түрт.',
      compare: 'Африканың оң жағындағы аралды үлкейт. Не кадрға сыймай қалды?',
      studio: 'Аралды да, оның Африкаға қатысты орнын да қалай көрсетер едің? Екі көріністі салыстыр.'
    },
    near: {
      guided: 'Енді ортада арал тұр. Аралдың өзі емес, суреті үлкейді.',
      compare: 'Экрандағы арал екі есе ұзарды. Мұхиттың енді аз бөлігі көрінеді. Ал шын өмірде жағалаудың ұзындығы өзгерді ме?',
      studio: 'Суреттің бір бөлігі екі есе үлкейді. Жер шар тәрізді. Суреттің әр тұсындағы арақашықтықты бір масштабпен өлшеуге бола ма? Жазық жоспармен салыстыр.'
    },
    create: 'Жаңа жоба', missing: 'Сурет ашылмады.'
  }
} as const;

const lenses = ['subject', 'concept', 'profession', 'template'] as const;
type Observation = Pick<MobileHomeProps, 'lang' | 'mode' | 'onSelectNode'>;

function Earth({ lang, mode, onSelectNode }: Observation) {
  const t = copy[lang];
  const [near, zoom] = useState(false);
  const [failed, fail] = useState(false);
  const scale = near && mode !== 'guided' && v1Node('concept:plan', lang);
  return <section aria-label={t.earth}>
    <div className="pocket-earth">
      {failed ? <p role="status">{t.missing} {apollo17.alt[lang]}</p> :
        <button type="button" className="pocket-view" aria-label={t.size} aria-pressed={near}
          aria-describedby="pocket-view-alt" onClick={() => zoom(!near)}>
          <img src={apollo17.src} alt={apollo17.alt[lang]} width={apollo17.width} height={apollo17.height}
            id="pocket-view-alt" fetchPriority="high" onError={() => { zoom(false); fail(true); }}/>
          <span>{near ? '− ' + t.reset : '+ ' + t.zoom}</span>
        </button>}
      <div className="pocket-caption">
        {!failed && <div aria-live="polite" aria-atomic="true">
          <h2>{near ? t.island : t.earth}</h2>
          <p>{(near ? t.near : t.far)[mode]}</p>
        </div>}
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
      <button type="button" className="pocket-globe-link" data-mobile-globe onClick={()=>onSelectNode('phenomenon:space-earth')}>
        {t.globe} <span aria-hidden="true">→</span>
      </button>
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
    <h1 id="pocket-heading">{t.title}</h1>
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
      disabled={disabled} navigate={navigate}/>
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
