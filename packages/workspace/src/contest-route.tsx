import { ContestShell, type ContestSection } from './contest-shell';
import { contestStorage } from './contest-storage';
import { EngineeringLab, IntelligenceLab } from './lab-system';
import { CommunityLab } from './community-lab';
import { ReadingLab } from './reading';
import type {GuideContext} from './guide-core';
import type {StudioChromeProps} from './studio-chrome';

type Locale = 'ru' | 'kk';
export function ContestRoute({ locale, section, onNavigate, onExplore, onGuideContext, complexity, onOpenLesson, directReading=false, studioChrome, onReadingDirty }: {
  locale: Locale;
  section: ContestSection;
  onNavigate: (section: ContestSection) => void;
  onExplore: (catalog: 'subject' | 'profession') => void;
  onGuideContext:(context:Partial<GuideContext>)=>void;
  complexity:'simple'|'advanced';
  onOpenLesson:(id:string)=>void;
  directReading?:boolean;
  onReadingDirty?:((value:boolean)=>void)|undefined;
  studioChrome?:StudioChromeProps|undefined;
}) {
  const props = { locale, storage: contestStorage, onGuideContext };
  if(studioChrome&&section==='engineering')return <EngineeringLab {...props} onNavigate={onNavigate} complexity={complexity} studioChrome={studioChrome}/>;
  if(studioChrome&&section==='intelligence')return <IntelligenceLab {...props} onNavigate={onNavigate} complexity={complexity} studioChrome={studioChrome}/>;
  return <ContestShell locale={locale} section={section} onExplore={onExplore} embedded guide={null}>
    {section === 'engineering' ? <EngineeringLab {...props} onNavigate={onNavigate} complexity={complexity}/>
      : section === 'intelligence' ? <IntelligenceLab {...props} onNavigate={onNavigate} complexity={complexity}/>
      : section === 'community' ? <CommunityLab {...props} onOpenLab={onNavigate} complexity={complexity} onOpenLesson={onOpenLesson}/>
      : <ReadingLab {...props} initialBook={directReading?'tolstoy':undefined} onOpenLesson={onOpenLesson} onDirty={onReadingDirty}/>}
  </ContestShell>;
}
