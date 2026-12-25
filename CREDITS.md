# BAĞYT · источники и права на материалы

Здесь перечислены чужие материалы внутри BAĞYT 1.1.0, их авторы, лицензии и то, что я в них изменил. Краткий список на английском лежит в [NOTICE](NOTICE), лицензии библиотек собраны в [`ui/licenses.txt`](ui/licenses.txt).

В сценах полёта используются две локальные карты из Атласа. Их JPEG-файлы не изменены: 13.12.2026 проверено совпадение SHA‑256 с оригиналами. При отрисовке меняются проекция, масштаб и освещение.

## Земля

[Earth Day Map · Solar System Scope / INOVE](https://www.solarsystemscope.com/textures/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Оригинал `2k_earth_daymap.jpg`](https://www.solarsystemscope.com/textures/download/2k_earth_daymap.jpg) → [`earth-daymap.webp`](packages/journeys/src/earth-daymap.webp), 2048 × 1024, пересжата в WebP с качеством 84 без других изменений.
SHA‑256 оригинала: `767ee1dc6eb3802699bfccf6f264880f8acd0b80de3191cd24984fe279b07b7c`, файла в проекте: `e16c80382f2aeb2854996760de991502397dde84928e224667b0e63b47826e9e`.

## Луна

[CGI Moon Kit · NASA’s Scientific Visualization Studio](https://svs.gsfc.nasa.gov/4720/), цветовая карта 2019 года. Визуализация: Ernie Wright; научная работа: Noah Petro. Данные: LRO, камеры LROC и альтиметр LOLA. [Оригинал `lroc_color_poles_1k.jpg`](https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_poles_1k.jpg) → [`lunar-lroc.jpg`](packages/journeys/src/media/lunar-lroc.jpg), 1024 × 512.
SHA‑256: `b246064f217f8d479df78c49c7c8595a8f5fbda008a72fd539978d2e121e0109`.

Учебное использование по [правилам NASA](https://www.nasa.gov/nasa-brand-center/images-and-media/). Лицензия земной карты на лунную не распространяется. Указание источника не означает одобрения BAĞYT со стороны NASA.

### Место посадки в смене «Посадка на Луну»

Долина Таурус-Литтров, 20,14° с. ш., 30,81° в. д. Высоты с шагом 5 м: [`NAC_DTM_APOLLO17`](https://pds.lroc.im-ldi.com/data/LRO-L-LROC-5-RDR-V1.0/LROLRC_2001/DATA/SDP/NAC_DTM/APOLLO17/NAC_DTM_APOLLO17.TIF), NASA/GSFC/Arizona State University, камера LROC NAC. Общая яркость грунта: [мозаика LROC WAC, 100 м](https://planetarymaps.usgs.gov/mosaic/Lunar_LRO_LROC-WAC_Mosaic_global_100m_June2013.tif), NASA/GSFC/Arizona State University, публикация USGS.
Из них [`scripts/moon/bake.py`](scripts/moon/bake.py) считает сетку высот, освещение склонов и тени гор: [`media/moon`](packages/workspace/src/media/moon). Участки без съёмки на юге долины сглажены. Камни, песок и кратеры меньше нескольких метров нарисованы программой, это не снимок.

### Шар Луны

[CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit/), карта 2025 года `lroc_color_2k.jpg` и высоты `ldem_16_uint.tif`. Файлы: [`globe-colour.webp`, `globe-slopes.webp`](packages/workspace/src/media/moon), заставка [`media/home/moon.webp`](packages/workspace/src/media/home/moon.webp) снята с этого же шара. Склоны на шаре усилены в 3,2 раза, чтобы кратеры читались на маленьком экране.

## Карта Казахстана в сменах

Границы областей: [Kazakhstan - Subnational Administrative Boundaries](https://data.humdata.org/dataset/afb05759-c3da-44f4-93a1-6bd2d8bcd431), UNHCR и OCHA по данным OpenStreetMap, 20 областей и городов по делению 2022 года, лицензия [CC BY-IGO](https://creativecommons.org/licenses/by/3.0/igo/).
Каспий, озёра и реки: [Natural Earth](https://www.naturalearthdata.com/), общественное достояние. Линии упрощены, море вычтено из контура областей.
Файл: [`kz-map-shape.ts`](packages/workspace/src/kz-map-shape.ts), его собирает [`scripts/map/bake.py`](scripts/map/bake.py). Карта учебная, для определения границ не годится. Огни городов нарисованы.

## Марс

[Карта Марса · NASA/JPL-Caltech](https://science.nasa.gov/3d-resources/mars/), снимки Viking, обработка USGS. [Оригинал `Mars.jpg`](https://assets.science.nasa.gov/content/dam/science/cds/3d/resources/image/mars/Mars.jpg), в проекте копия 1024 × 512 с сервера NASA без правок: [`mars-viking-nasa.jpg`](packages/journeys/src/media/mars-viking-nasa.jpg).
SHA‑256: `4a0b23c0da1a43a36e9ccb20c3e8bce9b1166fb5a679a50a651b12a976d2d81a`.

## Фотографии

- **Чарынский каньон:** [kalpaktravel, 2019](https://commons.wikimedia.org/wiki/File:Kazakhstan,_Charyn_Canyon.jpg), [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). Уменьшенная копия Wikimedia, в интерфейсе кадрируется.
- **Следы звёзд над Параналем:** [ESO/F. Kamphues](https://www.eso.org/public/images/potw2040a/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Копия 1280 × 852; для обложки курса уменьшена и обрезана.
- **Земля с Apollo 17:** [NASA Johnson Space Center, AS17-148-22727](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-from-apollo-17-1133/), 7 декабря 1972 года.

## Рисунки

Барс и зимняя степь созданы для BAĞYT. Обложки курсов и ракета на главной — сгенерированные иллюстрации, а не фотографии и не доказательства. Обложка урока о конвейере снята с модели BAĞYT.

## Шрифты

[Montserrat](https://github.com/JulietaUla/Montserrat) и [Inter](https://github.com/rsms/inter), SIL Open Font License 1.1. Оставлены только нужные буквы и знаки. Тексты лицензий: [`montserrat.LICENSE.txt`](ui/fonts/montserrat.LICENSE.txt), [`inter.LICENSE.txt`](ui/fonts/inter.LICENSE.txt).

## Как читать сцену

Карты задают цвет поверхности, а не её высоту. Небо, свет и ближний рельеф строятся программно. Это не съёмка конкретной местности, не прогноз погоды и не модель точной видимости на заданную дату. Движение и контакт рассчитываются учебной моделью, а не по пикселям.

Для визуального сравнения просмотрены [дневной горизонт с МКС](https://science.nasa.gov/earth/earth-observatory/thunderstorms-on-the-brazilian-horizon-41052/), [граница атмосферы на закате](https://science.nasa.gov/earth/earth-observatory/viewing-earths-limb-3338/) и [поверхность Луны на снимке Apollo 15](https://science.nasa.gov/resource/apollo-15-on-the-moon/). Эти фотографии в сцены не включены.

Для земного старта ориентиры — [Байконур и полупустынный ландшафт · NASA Earth Observatory](https://science.nasa.gov/earth/earth-observatory/baikonur-kazakhstan-88385/) и [космодром в казахстанской степи · ESA](https://www.esa.int/media/countdown-in-baikonur-impressions-from-a-cosmic-place). Площадка и сооружения нарисованы программно; это художественная интерпретация, не съёмка и не схема действующего комплекса. Фото и видео источников не входят в приложение.

Другие разделы: [материалы сайта](apps/site/public/credits.txt) и [дополнительные атрибуции](NOTICE). Корневой MIT LICENSE относится к коду проекта; права на сторонние медиа и данные указаны отдельно.

## Видео в уроках

- «Почему меняется вид Луны?» — [NASA eClips · Moon Phases and Shadows](https://science.nasa.gov/eclips/videos/moon-phases-and-shadows/), Arizona State Preparatory Academy. Плеер загружает опубликованные NASA MP4 и английский VTT только после выбора. Фрагменты: 0:17–1:08 и 1:08–2:33. Доступ к записи из [старого учебного листа](https://assets.science.nasa.gov/content/dam/science/cds/eclips/assets/documents/nasa-spotlite-interactive-lesson-moon-phases-and-shadows-student.pdf#page=4) ограничен, её не встраиваем. Обложка использует карту LROC, авторы указаны выше.
- Отдельный пример для Web: [NASA Goddard · Moon Phase and Libration, 2026](https://science.nasa.gov/svs/moon-phase-and-libration-2026/), [0:12–0:42](https://www.youtube.com/watch?v=u1oZ_2wMtzA&t=12s). Официальный плеер YouTube в режиме повышенной конфиденциальности открывается только по явному запросу. Копий этих двух фильмов NASA в проекте нет.
- «Почему сменяются времена года?» — [Changing Solar Insolation](https://svs.gsfc.nasa.gov/20063/), NASA/Goddard Space Flight Center Conceptual Image Lab, Walt Feimer (HTSI). Файл NASA без изменений: `packages/journeys/src/media/seasons.webm`, SHA-256 `19362a289d34d2e47f16b85d646103bde76814fd94da6bc08b6e375ca196432c`. Показывается фрагмент 0:07–0:19; кадры `seasons-june.jpg` и `seasons-december.jpg` взяты из него.
- «Что скрывает поверхность Земли?» — [USGS · Shadow Zone](https://www.usgs.gov/media/videos/shadow-zone), Steve Dutch, University of Wisconsin–Green Bay. Public Domain. Фильм без звука, пояснения BAĞYT на русском и казахском. Исходник — тот же `packages/journeys/src/media/shadowzone.mp4`, что в Атласе (SHA-256 `4326f7860a439625b1d74e448c41f53e58c72fbcbcffa0264a6a1d1354cc3b45`). Для Desktop без H.264 добавлена копия Theora 960×540, длина сохранена (9,067 с), SHA-256 `48baf8ba5a6caca92eac45cfef5cc6edea1f10de806a9d79f8d6230e40e7ae25`.

Воспроизведение конвертации в каталоге без готовой копии (команда не перезаписывает существующий файл):

```sh
ffmpeg -nostdin -n -loglevel error -threads 1 -i packages/journeys/src/media/shadowzone.mp4 -map_metadata -1 -an -vf scale=960:540 -c:v libtheora -q:v 7 -pix_fmt yuv420p -fflags +bitexact -flags:v +bitexact -f ogg packages/journeys/src/media/shadowzone.ogv
```

## Ролики в BAĞYT Guide

- NASA Goddard Space Flight Center, Кэти Джепсон, [The Geocenter of the Earth Is Changing (And Why That Matters)](https://svs.gsfc.nasa.gov/14121/), 2022. [01:31–01:49](https://www.youtube.com/watch?v=54AgCRhdwvo&t=91s): зачем при наблюдении движения указывать центр отсчёта. Таймкод сверён по [субтитрам NASA](https://svs.gsfc.nasa.gov/vis/a010000/a014100/a014121/script_32607_00.html).
- NASA Goddard Space Flight Center, Райан Фитцгиббонс, [Leaders in Lidar | Chapter 3: Take the Next Steps](https://svs.gsfc.nasa.gov/14261/), 2023. [08:08–08:23](https://www.youtube.com/watch?v=nIpyy3uDc5Q&t=488s): как прибор LOLA получает отдельные измерения поверхности. Таймкод сверён по [описанию кадров NASA](https://svs.gsfc.nasa.gov/vis/a010000/a014200/a014261/script_33792_01.html).

Включены ссылки, а не видеоматериалы: в BAĞYT нет скопированных кадров, дорожек, фрагментов или автоматической загрузки этих страниц. Произведения, указанные NASA, могут содержать материалы с отдельными правами. Пояснения и задачи BAĞYT работают без видео.

## BAĞYT Reading: «Война и мир»

Лев Николаевич Толстой, «Война и мир». [Оригинальный текст и сведения об издании](https://ru.wikisource.org/wiki/Война_и_мир_(Толстой)), электронная подготовка участниками Викитеки по полному собранию сочинений, т. 9–12. Закреплённые редакции: [том 1](https://ru.wikisource.org/w/index.php?oldid=5138219), [том 2](https://ru.wikisource.org/w/index.php?oldid=5138221), [том 3](https://ru.wikisource.org/w/index.php?oldid=5138220), [том 4](https://ru.wikisource.org/w/index.php?oldid=5138218), [эпилог](https://ru.wikisource.org/w/index.php?oldid=5138217). Авторский текст Толстого в общественном достоянии в Казахстане (вывод для этого оригинала по [ст. 28–29 закона РК](https://www.gov.kz/org/adilet-bko/documents/details/477104?lang=ru) и [биографии автора](https://tolstoymuseum.ru/news/2023/11/22/70795/)); электронная разметка и адаптация текста распространяются на условиях [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.ru) по [условиям Wikimedia](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use#7._Licensing_of_Content), без распространения этой лицензии на код продукта.

Включены 360 глав из пяти закреплённых редакций, без иллюстраций, пагинации и примечаний электронной редакции. Форматирование нормализовано, сохранены французские вставки, стихи и основной текст эпилога. Первая глава второй части тома 2 обозначена номером 1 в навигации, хотя заголовок в источнике отсутствует. Внешних запросов при чтении нет. Данные отделены от кода в `packages/workspace/src/reading-corpus-*.ts`. Карточки прав привязаны к отпечаткам этих читаемых редакций; изменённый текст не наследует атрибуцию только из-за того же ID. Воспроизведение: сохранить HTML по ссылкам выше под именем `<oldid>.html` и запустить `python3 scripts/import-reading-wikisource.py <каталог HTML> packages/workspace/src` с `lxml`.

## Другие материалы

- Фрагмент [Mars in a Minute: How Long is a Year on Mars?](https://www.jpl.nasa.gov/videos/mars-in-a-minute-how-long-is-a-year-on-mars/) — Courtesy NASA/JPL-Caltech. Укорочен, перекодирован, без звука; кредит показан в интерфейсе. Применяется [политика использования JPL](https://www.jpl.nasa.gov/jpl-image-use-policy/). Использование не означает поддержку продукта NASA, JPL или Caltech.
- Две локальные схемы в `packages/workspace/src/learning-original-media/` — оригинальные материалы BAĞYT о фотометрии и выборках. Каталог содержит собственные MP4, исходные схемы, проверяемые карточки и субтитры RU/KK. В роликах нет внешних видеокадров или звуковых дорожек.
- Снимки в `apps/site/public/workspaces/` сделаны в BAĞYT Web на учебных проектах, без личных записей.
- Уведомления библиотек: [Three.js](ui/three.LICENSE.txt), [cannon-es](ui/cannon-es.LICENSE.txt), [Radix Primitives](ui/radix-primitives.LICENSE.txt).
