import type {ReactNode} from 'react'
import {readingPublication,readingRightsSources as refs} from './reading-publication'
import type {BookInfo,ReadingLocale} from './readingCore'
type Props={book:BookInfo;locale:ReadingLocale}
type LinkProps={href:string;children:ReactNode;license?:boolean}
const phrase=(locale:ReadingLocale,ru:string,kk:string)=>locale==='kk'?kk:ru
function Link({href,children,license=false}:LinkProps){
 return <a href={href} target="_blank" rel={license?'license noopener noreferrer':'noopener noreferrer'}>{children}</a>
}

export function PublicationLabel({book,locale}:Props){
 const edition=readingPublication(book)
 return <span data-reading-publication-label={edition.extent}>
  {edition.extent==='complete'?phrase(locale,'Полный текст','Толық мәтін')
   :edition.extent==='excerpt'?phrase(locale,'Учебный отрывок','Оқу үзіндісі')
   :edition.kind==='local'?phrase(locale,'Мой файл · права не проверены','Менің файлым · құқықтары тексерілмеген')
   :phrase(locale,'Сведения не подтверждены','Мәлімет расталмаған')}
 </span>
}

export function PublicationDetails({book,locale}:Props){
 const t=(ru:string,kk:string)=>phrase(locale,ru,kk)
 const edition=readingPublication(book)
 return <div className="bgr-publication" data-reading-publication={edition.kind}>
  <dl>
   <div><dt>{t('Доступ','Қолжетімділік')}</dt><dd><PublicationLabel book={book} locale={locale}/></dd></div>
   {edition.kind==='wikisource'&&<>
    <div><dt>{t('Издание','Басылым')}</dt><dd>{t(
     'Л. Н. Толстой. «Война и мир». Полное собрание сочинений в 90 томах, т. 9–12. Русский оригинал с французскими репликами.',
     'Л. Н. Толстой. «Война и мир». 90 томдық толық шығармалар жинағы, 9–12-томдар. Французша репликалары сақталған орысша түпнұсқа.')}
     {edition.extent==='excerpt'&&<> {t('Здесь только фрагмент: том I, часть I, глава I.','Мұнда тек үзінді берілген: I том, I бөлім, I тарау.')}</>}
    </dd></div>
    <div><dt>{t('Права на оригинал','Түпнұсқа құқықтары')}</dt><dd>{t(
     'Оригинальный текст Толстого в общественном достоянии в Казахстане. Это не отметка о правах на любые переводы или иллюстрации.',
     'Толстойдың түпнұсқа мәтіні Қазақстанда қоғамдық игілікке жатады. Бұл басқа аудармалар мен суреттерге қолданылмайды.')}
     <div className="bgr-row"><Link href={locale==='kk'?refs.kzKk:refs.kzRu}>{t('Закон РК, ст. 28–29','ҚР Заңы, 28–29-баптар')}</Link>
     <Link href={refs.author}>{t('Сведения об авторе','Автор туралы дерек')}</Link></div>
    </dd></div>
    <div><dt>{t('Электронная версия','Электрондық нұсқа')}</dt><dd>{t(
     'Подготовлена участниками русской Викитеки. Электронная редакция и её текстовая адаптация в BAĞYT: ',
     'Орысша Викитека қатысушылары дайындаған. Электрондық басылым мен оның BAĞYT-тағы мәтіндік бейімдеуі: ')}
     <Link href={refs.licence} license>CC BY-SA 4.0</Link>.{' '}
     <Link href={refs.attribution}>{t('Правила атрибуции','Дереккөзді көрсету ережелері')}</Link>
    </dd></div>
    <div><dt>{t('Адаптация','Бейімдеу')}</dt><dd>{edition.extent==='excerpt'?t(
     'Выбран один абзац, исходное написание сохранено.',
     'Бір абзац таңдалды, түпнұсқаның жазылуы сақталды.'):t(
     'Изменена пагинация и разметка. Таблица передана текстом. Иллюстрации и сноски не включены.',
     'Мәтін қайта беттеліп, пішімі өзгертілді. Кесте мәтінмен берілген. Суреттер мен ескертпелер енбеген.')}</dd></div>
    <div><dt>{t('Источники','Дереккөздер')}</dt><dd>
     <div className="bgr-row"><Link href={refs.wikisource}>{edition.extent==='excerpt'
      ?t('Полное издание в Викитеке','Викитекадағы толық басылым')
      :t('Викитека · оглавление','Викитека · мазмұн')}</Link>
      {edition.references.map(part=><Link key={part.id} href={part.url}>{part.part} · {part.id}</Link>)}
     </div>
     <small>{t('Книга доступна локально. Ссылки на источники открываются отдельно в интернете.',
      'Мәтін құрылғыда ашылады. Дереккөз сілтемелері интернетте бөлек ашылады.')}</small>
    </dd></div>
   </>}
   {edition.kind==='bagyt'&&<>
    <div><dt>{t('Издание','Басылым')}</dt><dd>{t('Оригинальный рассказ BAĞYT, редакция','BAĞYT-тың түпнұсқа әңгімесі, басылым')} {edition.release} · {book.language.toUpperCase()}</dd></div>
    <div><dt>{t('Источник и права','Дереккөз бен құқықтар')}</dt><dd>{t(
     'Встроенный учебный материал BAĞYT. Отдельная открытая лицензия для переиздания не заявлена.',
     'BAĞYT-тың кірістірілген оқу материалы. Қайта басып шығару үшін жеке ашық лицензия жарияланбаған.')}</dd></div>
   </>}
   {edition.kind==='local'&&<>
    <div><dt>{t('Источник и права','Дереккөз бен құқықтар')}</dt><dd>{t(
    'Файл с этого устройства. Название и автор взяты из файла, если указаны. BAĞYT не проверял источник, полноту, издание или право на распространение. Книга не публикуется.',
    'Файл осы құрылғыдан алынды. Атауы мен авторы файлда көрсетілсе, сол күйі берілді. BAĞYT бұл файлдың дереккөзін, толықтығын, басылымын және тарату құқығын тексерген жоқ. Кітап жарияланбайды.')}</dd></div>
    {book.localFormat&&<div data-reading-conversion={book.localFormat}><dt>{t('Формат копии','Көшірме пішімі')}</dt><dd>
     {t('Текстовая копия из','Мәтін көшірмесінің пішімі:')} {book.localFormat.toUpperCase()}.{' '}
     {t('Исходная вёрстка и вложенные материалы не перенесены.','Бастапқы бет пішімі мен тіркелген материалдар көшірілмеді.')}{' '}
     {book.textlessParts? t('Не перенесены разделы без текста:','Мәтінсіз бөлімдер көшірілмеді:')+' '+book.textlessParts+'.':null}
    </dd></div>}
   </>}
   {edition.kind==='unknown'&&<div><dt>{t('Источник и права','Дереккөз бен құқықтар')}</dt><dd>{t(
    'Подтверждённых сведений об источнике или правах нет.',
    'Дереккөз бен құқықтар туралы расталған мәлімет жоқ.')}</dd></div>}
  </dl>
 </div>
}
