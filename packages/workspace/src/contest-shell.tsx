import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import './contest-shell.css';

export const contestSections = ['engineering', 'intelligence', 'community', 'reading'] as const;
export type ContestSection = typeof contestSections[number];
type Locale = 'ru' | 'kk';

export function isContestSection(value: string): value is ContestSection {
  return contestSections.some(section => section === value);
}

const copy = {
  ru: {
    nav: 'Учебные лаборатории', home: 'Все инструменты', projects: 'Мои проекты', subjects: 'Атлас знаний', roles: 'Профессии', related: 'Связанные разделы',
    guide: 'Спросить наставника', close: 'Закрыть подсказки',
    engineering: ['Инженерная лаборатория', 'Собери механизм и проверь, как он работает.'],
    intelligence: ['Алгоритмы и данные', 'Напиши правило, проверь его на данных и объясни результат.'],
    community: ['Библиотека компонентов', 'Подключай проверенные учебные наборы и создавай свои компоненты.'],
    reading: ['Чтение', 'Читай в своём темпе, отмечай важное и обосновывай своё мнение.'],
  },
  kk: {
    nav: 'Оқу зертханалары', home: 'Барлық құралдар', projects: 'Менің жобаларым', subjects: 'Білім атласы', roles: 'Мамандықтар', related: 'Байланысты бөлімдер',
    guide: 'Тәлімгерден сұрау', close: 'Кеңесті жабу',
    engineering: ['Инженерлік зертхана', 'Механизм құрастырып, оның қалай жұмыс істейтінін тексер.'],
    intelligence: ['Алгоритмдер мен деректер', 'Ереже жаз, оны деректермен тексер және нәтижені түсіндір.'],
    community: ['Компоненттер кітапханасы', 'Тексерілген оқу жинақтарын қосып, өз компоненттеріңді жаса.'],
    reading: ['Оқу', 'Өз қарқыныңмен оқы, маңызды тұстарды белгіле және пікіріңді дәлелде.'],
  },
} as const;

export function ContestLinks({ locale, section }: { locale: Locale; section?: ContestSection }) {
  const t = copy[locale];
  return <nav className="contest-shell__nav" aria-label={t.nav}>
    {contestSections.map(id => <a key={id} href={'#' + id} aria-current={id === section ? 'page' : undefined}>
      {t[id][0]}
    </a>)}
  </nav>;
}

export function ContestHelp({ locale, children }: { locale: Locale; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) panel.current?.focus(); }, [open]);
  const t = copy[locale];
  return <div className="contest-shell__guide" data-guide-open={open} onKeyDown={event => {
    if (open && event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      setOpen(false);
      toggle.current?.focus();
    }
  }}>
    <button ref={toggle} className="v1-btn" data-testid="guide-toggle" type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(v => !v)}>
      {open ? t.close : t.guide}
    </button>
    <div id={id} ref={panel} tabIndex={-1} hidden={!open}>{open && children}</div>
  </div>;
}

export function ContestShell({ locale, section, children, guide, onExplore, embedded=false }: {
  locale: Locale; section: ContestSection; children: ReactNode; guide: ReactNode; embedded?:boolean; onExplore: (catalog: 'subject' | 'profession') => void;
}) {
  const t = copy[locale];
  const related = (
      <details className="contest-shell__related">
        <summary>{t.related}</summary>
        <div className="contest-shell__nav">
          <a href="#projects">{t.projects}</a>
          <button className="v1-btn" type="button" onClick={() => onExplore('subject')}>{t.subjects}</button>
          <button className="v1-btn" type="button" onClick={() => onExplore('profession')}>{t.roles}</button>
        </div>
      </details>
  );
  if (embedded && section === 'reading') {
    return <section className="v1-local contest-shell" data-contest-section={section}>
      <div className="contest-shell__content">{children}</div>
      <footer className="bgr-return">
        <a className="contest-shell__back" href="#learn">← {locale === 'kk' ? 'Сабақтарға' : 'К урокам'}</a>
        {related}
      </footer>
    </section>;
  }
  return <section className="v1-local contest-shell" data-contest-section={section}>
    <header className="contest-shell__header">
      <div className="contest-shell__header-body">
        <a className="contest-shell__back" href={embedded?(section==='reading'?'#learn':'#studio'):'#workshop'}>← {t.home}</a>
        <h1>{t[section][0]}</h1>
        <p>{t[section][1]}</p>
      </div>
      {related}
    </header>
    {!embedded&&<ContestLinks locale={locale} section={section}/>}
    <div className="contest-shell__layout">
      {!embedded&&<ContestHelp locale={locale}>{guide}</ContestHelp>}
      <div className="contest-shell__content">{children}</div>
    </div>
  </section>;
}
