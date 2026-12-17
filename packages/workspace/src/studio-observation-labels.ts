/** Stable column IDs remain in exported tables; the journal is bilingual. */
type Language='ru'|'kk'
const labels:Record<string,readonly [string,string]>={
 'motion-lab':['Геометрия движения','Қозғалыс геометриясы'],'astro-research':['Астрономия','Астрономия'],
 spatial:['Инженерная сцена','Инженерлік көрініс'],'int-research':['Математика и данные','Математика және деректер'],
 axis:['Ось','Ось'],scale:['Масштаб','Масштаб'],length:['Длина','Ұзындық'],projection:['Проекция','Проекция'],
 angle:['Угол','Бұрыш'],latitude:['Широта','Ендік'],fraction:['Освещённая доля','Жарық үлесі'],
 distance:['Расстояние','Қашықтық'],luminosity:['Светимость','Жарқырау қуаты'],background:['Фон','Фон'],
 subtract:['Вычесть фон','Фонды шегеру'],rawRatio:['A/B с фоном','Фонмен A/B'],
 sourceRatio:['A/B без фона','Фонсыз A/B'],ratio:['Выбранное отношение','Таңдалған қатынас'],
 lamp:['Угол лампы','Шам бұрышы'],filter:['Фильтр','Сүзгі'],exposure:['Выдержка','Экспозиция'],
 objects:['Объекты','Нысандар'],signal:['Сигнал','Сигнал'],quality:['Качество','Сапа'],status:['Состояние','Күй'],
 budget:['Лимит','Шек'],station:['Связь со станцией','Станциямен байланыс'],error:['Погрешность','Қателік'],
 red:['Красный','Қызыл'],green:['Зелёный','Жасыл'],blue:['Синий','Көк'],empty:['Не хватает деталей','Бөлшектер жетіспейді'],
 unpowered:['Нет питания','Қорек жоқ'],shade:['Тень','Көлеңке'],weak:['Слабый сигнал','Әлсіз сигнал'],clear:['Чёткий сигнал','Анық сигнал'],
 gravity:['Гравитация','Гравитация'],language:['Язык программы','Бағдарлама тілі'],paused:['Пауза','Кідіріс'],
 samples:['Точки ряда','Қатар нүктелері'],sample:['Последняя точка','Соңғы нүкте'],contacts:['Контактные ограничения','Жанасу шектеулері'],
 speed:['Скорость ленты','Таспа жылдамдығы'],height:['Высота тела','Дене биіктігі'],
 seed:['Ключ разбиения','Бөлу кілті'],rows:['Строки данных','Деректер жолдары'],rate:['Шаг обучения','Үйрету қадамы'],
 epochs:['Эпохи','Дәуірлер'],train:['Обучение','Үйрету'],validation:['Проверка','Тексеру'],test:['Тест','Сынақ'],
 n:['Количество','Саны'],loss:['Ошибка','Шығын'],accuracy:['Точность','Дәлдік'],
 count:['',''],epoch:['',''],tick:['такт','такт'],grid:['кл.','ұяшық'],cm:['см','см'],'cm/grid':['см/кл.','см/ұяшық'],
 'grid/grid':['кл./кл.','ұяшық/ұяшық'],step:['усл. шаг','шартты қадам'],'a.u.':['усл. ед.','шартты бірлік'],
 'm/s²':['м/с²','м/с²'],'m/s':['м/с','м/с'],m:['м','м'],nat:['нат','нат'],
}
export function observationLabel(code:string,language:Language){
 const tr=(s:string)=>labels[s]?.[language==='ru'?0:1]??s
 if(Object.hasOwn(labels,code))return tr(code)
 return code.split('.').map((s,i)=>!i&&/^\d+$/.test(s)?'№'+(Number(s)+1):tr(s)).join(' · ')
}
export function observationValue(key:string,value:string|number,unit:string,language:Language){
 if(unit==='0/1')return language==='ru'?(value?'Да':'Нет'):(value?'Иә':'Жоқ')
 if(key==='status'&&value==='distance')return language==='ru'?'Вне диапазона':'Ауқымнан тыс'
 if(typeof value==='string')return observationLabel(value,language)
 return String(value).replace('.',',')+(unit==='/100'?'':' ')+observationLabel(unit,language)
}
