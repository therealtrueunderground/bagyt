export const commands = {
  new: ['Новый проект', 'Жаңа жоба'], open: ['Открыть…', 'Ашу…'],
  recent: ['Недавние проекты', 'Соңғы жобалар'], save: ['Сохранить', 'Сақтау'],
  saveAs: ['Сохранить как…', 'Басқаша сақтау…'], import: ['Импорт…', 'Импорттау…'],
  export: ['Экспорт…', 'Экспорттау…'], close: ['Закрыть', 'Жабу'],
  undo: ['Отменить', 'Болдырмау'], redo: ['Повторить', 'Қайталау'],
  copy: ['Копировать', 'Көшіру'], paste: ['Вставить', 'Қою'],
  duplicate: ['Дублировать', 'Көшірмесін жасау'], delete: ['Удалить', 'Жою'],
  preferences: ['Настройки…', 'Баптаулар…'],
  zoomIn: ['Приблизить', 'Жақындату'], zoomOut: ['Отдалить', 'Алыстату'],
  camera: ['Камера', 'Камера'], overlays: ['Наложения', 'Қосымша белгілер'],
  grid: ['Сетка', 'Тор'], panels: ['Панели', 'Панельдер'],
  maximize: ['Развернуть сцену', 'Сахнаны кеңейту'],
  projectSettings: ['Настройки проекта…', 'Жоба баптаулары…'],
  info: ['Сведения о проекте', 'Жоба туралы мәлімет'],
  properties: ['Свойства сцены', 'Сахна қасиеттері'],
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
  undo: 'Ctrl+Z', redo: 'Ctrl+Shift+Z', copy: 'Ctrl+C', paste: 'Ctrl+V',
  duplicate: 'Ctrl+D', delete: 'Delete', preferences: 'Ctrl+,', maximize: 'Ctrl+Space',
  zoomIn: '+', zoomOut: '−', camera: 'Ctrl+0', docs: 'F1',
}
