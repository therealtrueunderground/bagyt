export const commands = {
  new: ['Новый проект', 'Жаңа жоба'], open: ['Открыть…', 'Ашу…'],
  recent: ['Недавние проекты', 'Соңғы жобалар'], save: ['Сохранить', 'Сақтау'],
  saveAs: ['Сохранить как…', 'Басқаша сақтау…'], import: ['Импорт…', 'Импорттау…'],
  export: ['Экспорт…', 'Экспорттау…'],
  exportImage: ['Картинка сцены PNG', 'Көрініс суреті PNG'], exportModel: ['3D-модель GLB', '3D үлгі GLB'], close: ['Закрыть', 'Жабу'],
  undo: ['Отменить', 'Болдырмау'], redo: ['Повторить', 'Қайталау'],
  cut: ['Вырезать', 'Қиып алу'], copy: ['Копировать', 'Көшіру'], paste: ['Вставить', 'Қою'],
  duplicate: ['Дублировать', 'Көшірмесін жасау'], delete: ['Удалить', 'Жою'],
  selectAll: ['Выделить всё', 'Бәрін таңдау'],
  preferences: ['Настройки…', 'Баптаулар…'],
  zoomIn: ['Приблизить', 'Жақындату'], zoomOut: ['Отдалить', 'Алыстату'],
  camera: ['Камера', 'Камера'], overlays: ['Наложения', 'Қосымша белгілер'],
  focus: ['К выделенному', 'Таңдалғанға өту'], isometric: ['Изометрия', 'Изометрия'],
  theme: ['Тёмная тема', 'Қараңғы тақырып'],
  vectors: ['Стрелки скорости', 'Жылдамдық көрсеткілері'],
  grid: ['Сетка', 'Тор'], panels: ['Панели', 'Панельдер'],
  maximize: ['Развернуть сцену', 'Көріністі кеңейту'],
  add: ['Из библиотеки…', 'Кітапханадан…'], addBox: ['Коробка', 'Қорап'], addConveyor: ['Конвейер', 'Конвейер'],
  addSensor: ['Датчик', 'Датчик'], addSwitch: ['Переключатель', 'Ауыстырып-қосқыш'], addModel: ['Модель GLB, glTF, OBJ…', 'GLB, glTF, OBJ үлгісі…'],
  group: ['Сгруппировать', 'Топтау'], component: ['Сохранить как компонент…', 'Компонент ретінде сақтау…'],
  projectSettings: ['Настройки проекта…', 'Жоба баптаулары…'],
  info: ['Сведения о проекте', 'Жоба туралы мәлімет'],
  properties: ['Свойства сцены', 'Көрініс қасиеттері'],
  run: ['Запустить', 'Іске қосу'], pause: ['Пауза', 'Кідірту'],
  stop: ['Остановить', 'Тоқтату'], step: ['Один шаг', 'Бір қадам'], reset: ['Сбросить', 'Бастапқы күйге қайтару'],
  simulationSettings: ['Настройки симуляции…', 'Симуляция баптаулары…'],
  restore: ['Восстановить расположение панелей', 'Панельдердің орнын қалпына келтіру'],
  docs: ['Документация', 'Құжаттама'], tutorials: ['Уроки', 'Сабақтар'],
  knowledge: ['Маршрут исследования', 'Зерттеу бағыты'],
  shortcuts: ['Сочетания клавиш', 'Пернелер тіркесімдері'], about: ['О программе', 'Бағдарлама туралы'],
  guide: ['Помощник', 'Көмекші'],
} as const

export type Command = keyof typeof commands
export type StudioActions = Partial<Record<Command, (() => void) | undefined>>

export const shortcuts: Partial<Record<Command, string>> = {
  new: 'Ctrl+N', open: 'Ctrl+O', save: 'Ctrl+S', saveAs: 'Ctrl+Shift+S',
  undo: 'Ctrl+Z', redo: 'Ctrl+Shift+Z', cut: 'Ctrl+X', copy: 'Ctrl+C', paste: 'Ctrl+V',
  duplicate: 'Ctrl+D', delete: 'Delete', selectAll: 'Ctrl+A', focus: 'F', preferences: 'Ctrl+,', maximize: 'Ctrl+Space',
  add: 'Shift+A', group: 'Ctrl+G', zoomIn: '+', zoomOut: '−', camera: 'Ctrl+0', docs: 'F1',
}
