import React, { useState } from 'react';
import {contrastRatio,paper} from './print-model';
import {EngineeringModel,hasEngineeringModel} from './engineering-models.jsx';
import {LessonModel,hasLessonModel} from './lesson-models.jsx';

// Worked examples are deliberately different from graded inputs. Nothing in a
// model writes a draft, increments attempts or exposes an answer key.
export function LessonExperiment({ id, locale }) {
  const t = (ru, kk) => locale === 'kk' ? kk : ru;
  const [value, setValue] = useState(null);
  const [connected, setConnected] = useState(true);
  const fmt = number => new Intl.NumberFormat(locale, { maximumFractionDigits:2 }).format(number);

  if (hasLessonModel(id)) return <LessonModel key={id} id={id} locale={locale}/>;
  if (hasEngineeringModel(id)) return <EngineeringModel key={id} id={id} locale={locale}/>;
  if (id === 'moon-phases') {
    const phase = value ?? 1;
    const labels = [t('Новолуние','Жаңа ай'), t('Первая четверть','Бірінші ширек'), t('Полнолуние','Толған ай')];
    const lit = [
      t('Почти не видно освещённой части диска.','Дискінің жарық түскен бөлігі көрінбейді дерлік.'),
      t('Освещена примерно половина видимого диска.','Дискінің шамамен жартысы жарық болып көрінеді.'),
      t('Диск выглядит почти полностью освещённым.','Диск түгелге жуық жарық болып көрінеді.'),
    ];
    return <>
      <p>{t('Сравни три вида с Земли. Это схема видимого диска, без учёта затмений и отражения света Землёй.',
        'Жерден көрінетін үш күйді салыстыр. Бұл көрінетін дискінің сызбасы; тұтылу мен Жерден шағылған жарық есепке алынбаған.')}</p>
      <div className="lesson-moon-buttons" role="group" aria-label={t('Фаза Луны','Ай фазасы')}>
        {labels.map((name,i)=><button type="button" key={i} data-lesson-moon-select={i} aria-pressed={phase===i}
          onClick={()=>setValue(i)}>{name}</button>)}
      </div>
      <div className="lesson-moon-readout">
        <span className="lesson-moon-disc" data-lesson-moon-disc={phase} aria-hidden="true"/>
        <p role="status">{lit[phase]}</p>
      </div>
    </>;
  }
  if (id === 'cover-contrast') {
    const dark = value === 1;
    const ink = dark ? '#183e54' : '#d0baa3';
    const label = t('Название','Атауы');
    return <>
      <p>{t('Поменяй цвет букв. Фон, положение и размер не меняются.', 'Әріптердің түсін ауыстыр. Фон, орын және өлшем өзгермейді.')}</p>
      <div data-contrast-sample="" aria-hidden="true" style={{color:ink,backgroundColor:paper}}>{label}</div>
      <button type="button" data-contrast-toggle="" aria-pressed={dark} onClick={()=>setValue(dark?0:1)}>
        {t('Использовать тёмные буквы','Қою әріптерді қолдану')}</button>
      <p role="status" data-contrast-value="">{t('Яркостный контраст','Жарықтық контрасты')}: {fmt(contrastRatio(ink,paper))}:1 · {dark?t('тёмные буквы','қою әріптер'):t('светлые буквы','ашық әріптер')}</p>
    </>;
  }
  if (id === 'reading-evidence') {
    const versions = [
      [t('Вера закрыла окно.', 'Вера терезені жапты.'), t('Событие сохранено, но причина пропала.', 'Оқиға сақталды, бірақ себебі жоғалды.')],
      [t('Вера закрыла окно, потому что замёрзла.', 'Тоңғандықтан Вера терезені жапты.'), t('В тексте ничего не сказано о холоде.', 'Мәтінде суық туралы айтылмаған.')],
      [t('Из-за уличного шума Вера закрыла окно.', 'Көшедегі шудан Вера терезені жапты.'), t('Сохранились и действие, и причина.', 'Іс-әрекет те, себеп те сақталды.')],
    ];
    return <>
      <p>{t('«Шум с улицы мешал Вере, поэтому она закрыла окно». Что меняется при пересказе?', '«Көшедегі шу Вераға кедергі келтірді, сондықтан ол терезені жапты». Мазмұндағанда не өзгереді?')}</p>
      <label>{t('Сравни варианты','Нұсқаларды салыстыр')}
        <select value={value ?? 0} onChange={e=>setValue(Number(e.target.value))}>
          {versions.map((_, i)=><option value={i} key={i}>{t('Вариант','Нұсқа')} {i+1}</option>)}
        </select>
      </label>
      <p aria-live="polite"><q>{versions[value ?? 0][0]}</q> {versions[value ?? 0][1]}</p>
    </>;
  }
  if (id === 'sorter-observation') {
    const stage = value ?? 0;
    const options = [
      t('Датчик не видит объект', 'Датчик нысанды көрмейді'),
      t('Объект виден, правило выключено', 'Нысан көрінеді, ереже өшірулі'),
      t('Объект виден, правило включено', 'Нысан көрінеді, ереже қосулы'),
    ];
    return <>
      <p>{t('Правило: при сигнале отправить коробку вправо. Измени одно условие и проследи путь команды.', 'Ереже: белгі келгенде қорапты оңға жіберу. Бір шартты өзгертіп, пәрмен жолын бақыла.')}</p>
      <label>{t('Состояние линии', 'Желі күйі')}
        <select value={stage} onChange={e=>setValue(Number(e.target.value))}>
          {options.map((option, i)=><option value={i} key={i}>{option}</option>)}
        </select>
      </label>
      <p aria-live="polite">{stage ? t('Есть сигнал','Белгі бар') : t('Нет сигнала','Белгі жоқ')} → {stage === 2
        ? t('Команда выдана → коробка уходит вправо','Пәрмен берілді → қорап оңға кетеді')
        : t('Нет команды → коробка едет прямо','Пәрмен жоқ → қорап тура жүреді')}</p>
    </>;
  }

  let label, prompt, min, max, initial, step = 1, unit = '', result;
  switch (id) {
    case 'station-scale':
      label = t('Масштабный множитель', 'Масштаб көбейткіші'); min = 5; max = 40; initial = 10; step = 5;
      prompt = t('На макете прямоугольник 3 × 2 см. Удвой масштабный множитель. Во сколько раз выросла площадь?', 'Макетте 3 × 2 см тік төртбұрыш бар. Масштаб көбейткішін екі еселе. Аудан неше есе өсті?');
      result = x => fmt(3*x) + ' см × ' + fmt(2*x) + ' см = ' + fmt(6*x*x) + ' см²';
      break;
    case 'station-volume':
      label = t('Высота', 'Биіктік'); min = 1.5; max = 4; initial = 2; step = .5; unit = 'м';
      prompt = t('Пол комнаты 3 × 2 м. Мебель занимает 2 м³. Проверь, сколько свободного места добавит полметра высоты.', 'Еден өлшемі 3 × 2 м. Жиһаз 2 м³ орын алады. Биіктікті жарты метрге арттырғанда қанша бос орын қосылатынын тексер.');
      result = x => '6 м² × ' + fmt(x) + ' м − 2 м³ = ' + fmt(6*x-2) + ' м³';
      break;
    case 'station-resources':
      label = t('Резерв жетонов','Жетон қоры'); min = 0; max = 20; initial = 8;
      prompt = t('Есть 20 жетонов. Телескоп расходует 4 в час. Как резерв меняет время наблюдения?', '20 жетон бар. Телескоп сағатына 4 жетон жұмсайды. Қор бақылау уақытын қалай өзгертеді?');
      result = x => '(20 − ' + x + ') ÷ 4 = ' + fmt((20-x)/4) + t(' ч',' сағ');
      break;
    case 'signal-delay':
      label = t('Расстояние','Қашықтық'); min = 30000; max = 600000; initial = 150000; step = 30000; unit = 'км';
      prompt = t('Измени расстояние вдвое. Как изменится время пути светового сигнала в одну сторону?', 'Қашықтықты екі еселе. Жарық белгісінің бір бағыттағы жол уақыты қалай өзгереді?');
      result = x => fmt(x) + ' км ÷ ' + fmt(300000) + ' км/с = ' + fmt(x/300000) + ' с';
      break;
    case 'observation-data':
      label = t('Пятый замер','Бесінші өлшем'); min = 0; max = 60; initial = 12;
      prompt = t('Первые четыре замера: 8, 9, 10 и 11. Что сильнее изменится при резком скачке последнего значения?', 'Алғашқы төрт өлшем: 8, 9, 10 және 11. Соңғы мән күрт артқанда қай көрсеткіш көбірек өзгереді?');
      result = x => {
        const ordered = [8, 9, 10, 11, x].sort((a,b)=>a-b);
        return ordered.join(' · ') + ' → медиана: ' + ordered[2] + t(', среднее: ', ', орташа мән: ') + fmt((38+x)/5);
      };
      break;
    case 'logic-condition':
      label = t('Входное число x', 'Кіріс саны x'); min = 2; max = 8; initial = 4;
      prompt = t('Пропусти число через два условия. Найди точку, где результаты различаются.', 'Санды екі шарттан өткіз. Нәтижелері әртүрлі болатын нүктені тап.');
      result = x => {
        const yes = t('да','иә'), no = t('нет','жоқ');
        return 'x > 5: ' + (x > 5 ? yes : no) + ' · x ≥ 5: ' + (x >= 5 ? yes : no);
      };
      break;
    case 'conveyor-motion':
      label = t('Скорость ленты','Таспа жылдамдығы'); min = 1; max = 6; initial = 2; unit = 'м/с';
      prompt = t('Измени скорость и сравни путь за неизменные 3 секунды.','Жылдамдықты өзгерт те, бірдей 3 секундтағы жолды салыстыр.');
      result = x => fmt(x) + ' м/с × 3 с = ' + fmt(3*x) + ' м';
      break;
    case 'virtual-circuit':
      label = t('Сопротивление','Кедергі'); min = 2; max = 16; initial = 8; step = 2; unit = 'Ом';
      prompt = t('Идеальный источник даёт 4 В. Сравни показания при замкнутом и разомкнутом выключателе.', 'Идеал көз 4 В береді. Қосқыш тұйық және ашық болғандағы көрсеткіштерді салыстыр.');
      result = x => connected ? 'I = 4 В ÷ ' + x + ' Ом ≈ ' + fmt(4/x) + ' А' : 'I = 0 А';
      break;
    default: return null;
  }
  const current = value ?? initial;
  return <>
    <p>{prompt}</p>
    {id === 'virtual-circuit' && <label><input type="checkbox" checked={connected} onChange={e=>setConnected(e.target.checked)}/>
      {t('Цепь замкнута','Тізбек тұйық')}</label>}
    <label htmlFor="lesson-parameter">{label}: <strong>{fmt(current)} {unit}</strong></label>
    <input id="lesson-parameter" type="range" min={min} max={max} step={step} value={current}
      aria-valuetext={(fmt(current) + ' ' + unit).trim()} onChange={e=>setValue(e.target.valueAsNumber)}/>
    <output htmlFor="lesson-parameter">{result(current)}</output>
  </>;
}
