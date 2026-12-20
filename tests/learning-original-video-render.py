#!/usr/bin/env python3
"""Original, silent classroom diagrams. No download, templates, photos, logos or external fonts."""
from pathlib import Path
from hashlib import sha256
from html import escape
import argparse
import json
import subprocess

root=Path(__file__).resolve().parents[1]
source=root/'tests/learning-original-video-source.json'
work=root/'.cache/EDU04/frames-r2'
generated=root/'.cache/EDU04/rendered-r2'
spec=json.loads(source.read_text())
palette=('101d2c','173445','9fe8db','ffe395','e8f3f6','63869c')
dark,panel,mint,gold,ink,muted=('#'+p for p in palette)

def as_json(p,o): p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n')
def glyph(x,y,value,size=36,color=ink):
    return f'<text x="{x}" y="{y}" fill="{color}" font-size="{size}">{escape(str(value))}</text>'
def rect(x,y,w,h,color,stroke=None,r=0):
    border=f' stroke="{stroke}" stroke-width="3"' if stroke else ''
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{color}"{border}/>'
def wrap(lines,title):
    return '\n'.join([
     '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">',
     f'<title>{escape(title)}</title>',rect(0,0,960,540,dark),
     '<defs><pattern id="h" width="8" height="8" patternUnits="userSpaceOnUse">',
     rect(0,0,8,8,'#513d21'),
     f'<path d="M-1 1l2-2m-2 10l10-10m-2 10l2-2" stroke="{gold}" stroke-width="1.6"/></pattern></defs>',
     '<g font-family="DejaVu Sans, sans-serif" font-weight="650" text-anchor="middle">',
     *lines,'</g></svg>',''])
def panel_graph(left,right,mark=True):
    def g(n,x,y):
        cell=22;length=n*cell
        shapes=[rect(x,y,length,length,panel,mint)]
        for i in range(1,n):
            shapes.append(f'<path d="M{x+i*cell} {y}v{length} M{x} {y+i*cell}h{length}" fill="none" stroke="{muted}"/>')
        if mark:
            offset=(n-2)//2*cell
            shapes.append(rect(x+offset,y+offset,2*cell,2*cell,'url(#h)',gold))
        return shapes
    return [glyph(250,74,'A · 1×',48),glyph(710,74,'B · 2×',48),
            *g(4,206,171),*g(8,622,127),
            glyph(250,366,left,38),glyph(710,366,right,38)]
def bars(a,b,background,top,ratio,muted_bg=False):
    shapes=[glyph(480,64,top,38),glyph(135,187,'A',44),glyph(135,311,'B',44)]
    scale=1800
    for y,n in [(142,a),(266,b)]:
        shapes.append(rect(210,y,n*scale,54,panel,mint,8))
        if background:
            shapes.append(rect(210+n*scale,y,background*scale,54,'url(#h)',gold,0))
        total=(n+background if not muted_bg else n)
        msg=f'{total:.4f}'.rstrip('0').rstrip('.').replace('.',',')
        shapes.append(glyph(215+(n+background)*scale, y+83,msg,31))
    shapes.append(glyph(480,432,ratio,40,gold) if ratio else '')
    return shapes
def photo(n):
    if n==0:
        return wrap([glyph(250,68,'A',50),glyph(710,68,'B',50),
                    *[f'<circle cx="{x}" cy="158" r="46" fill="{gold}"/>' for x in (250,710)],
                    *[rect(x-33,y,66,28,panel,mint,4) for x,y in ((250,261),(710,378))],
                    *[f'<path d="M{x} 208V{y-9}" stroke="{muted}" stroke-width="3" stroke-dasharray="6 7"/>' for x,y in ((250,261),(710,378))],
                    glyph(352,262,'1×'),glyph(812,378,'2×')],'Same source, two distances')
    if n in (1,2):
        return wrap(panel_graph('16' if n==1 else '4 / 16 = 0,25','64' if n==1 else '4 / 64 = 0,0625'),'Scaled areas and fixed detector')
    if n==3:
        return wrap(bars(.25,.0625,0,'A · B','A / B = 4'),'Distance changes the signal')
    if n==4:
        return wrap(bars(.25,.0625,.1,'+ 0,1',''),'Add the same background')
    if n==5:
        return wrap(bars(.25,.0625,.1,'0,35 / 0,1625','A / B ≈ 2,15'),'Ratio with background')
    if n==6:
        return wrap(bars(.25,.0625,0,'− 0,1','A / B = 4'),'Remove the known background')
    return wrap(bars(.25,.0625,0,'A · B','?'),'Predict a different background')
def samples(n, s):
    data=s['worksheet']['data']
    rows_a=s['worksheet']['rowsA']; rows_b=s['worksheet']['rowsB']
    use_a=n in (2,3,5,6,7); use_b=n in (4,5,6,7)
    shapes=[glyph(480,68,'n = 8',42)] if n==0 else [glyph(213,68,'n = 8',42),glyph(647,68,'51 ÷ 8 = 6,375',42)]
    for i,value in enumerate(data,1):
        x=89+(i-1)*111
        shapes.extend([rect(x-43,113,86,102,panel,muted,11),glyph(x,150,f'#{i}',22),glyph(x,195,value,40)])
        if use_a and i in rows_a:
            shapes.extend([f'<circle cx="{x-17}" cy="244" r="8" fill="{mint}"/>',glyph(x+7,251,'A',22,mint)])
        if use_b and i in rows_b:
            shapes.extend([rect(x-25,265,16,16,gold,r=1),glyph(x+7,280,'B',22,gold)])
    if n in (2,3):shapes.extend([glyph(480,342,'A: n = 4',37,mint),glyph(480,413,'(2 + 5 + 7 + 9) / 4 = 5,75',38) if n==3 else ''])
    if n==4:shapes.append(glyph(480,369,'B: n = 4',37,gold))
    if n>=5:
        shapes.extend([glyph(255,343,'A: n = 4',37,mint),glyph(705,343,'B: n = 4',37,gold)])
        shapes.extend([glyph(255,414,'5,75',38,mint),glyph(705,414,'7,25',38,gold)])
    return wrap(shapes, 'Same data, different samples')
def stamp(sec):
    return f'{sec//3600:02}:{(sec//60)%60:02}:{sec%60:02}.000'
def prepare():
    work.mkdir(exist_ok=True,parents=True);generated.mkdir(exist_ok=True,parents=True)
    cards={}
    for key,s in spec.items():
        assert s['duration']==40 and s['fps']==25 and s['size']==[960,540] and s['audio']=='none'
        assert [(x['start'],x['end']) for x in s['intervals']]==[(0,20),(20,40)]
        cards[key]={k:s[k] for k in ('lesson','task','duration','fps','title','caveat','intervals')}
        cards[key]['scenes']=[{k:item[k] for k in ('from','to','ru','kk')} for item in s['scenes']]
        temp=work/key
        temp.mkdir(exist_ok=True)
        for i,step in enumerate(s['scenes']):
            assert step['from']==i*5 and step['to']==(i+1)*5
            assert set(step)>= {'ru','kk','visual'}
            (temp/f'{i:02}.svg').write_text(photo(i) if key=='photometry' else samples(i,s))
        poster=photo(2) if key=='photometry' else samples(3,s)
        (generated/f'{key}.svg').write_text(poster)
        for lang in ('ru','kk'):
            cues=['WEBVTT','']
            for i,z in enumerate(s['scenes'],1):
                lines=z[lang]
                assert 1<=len(lines)<=2 and all(0<len(x)<=44 for x in lines)
                assert sum(map(len,lines))/(z['to']-z['from'])<=17
                cues.extend([str(i),stamp(z['from'])+' --> '+stamp(z['to']),*lines,''])
            (generated/f'{key}.{lang}.vtt').write_text('\n'.join(cues).rstrip()+'\n')
    as_json(generated/'cards.json',cards)
    print('Prepared original SVG scenes and localized WebVTT metadata.',flush=True)
def command(*args):
    return subprocess.run(args,cwd=root,check=True,encoding='utf-8',capture_output=False)
def probe(path,frames=True):
    args=['ffprobe','-v','error']
    if frames:args+=['-count_frames']
    args+=['-show_entries','stream=codec_type,codec_name,width,height,r_frame_rate,nb_read_frames,nb_frames,duration','-of','json',str(path)]
    raw=subprocess.check_output(args,encoding='utf-8')
    [v]=json.loads(raw)['streams']
    assert v['codec_type']=='video' and v['codec_name']=='h264' and (v['width'],v['height'])==(960,540)
    assert v['r_frame_rate']=='25/1' and float(v['duration'])==40.0 and int(v['nb_frames'])==1000
    if frames:assert int(v['nb_read_frames'])==1000
    return v
def render(only):
    checks={}
    for key in spec:
        dst=generated/f'{key}.mp4'
        if (only and only!=key) or dst.exists():
            continue
        guard=subprocess.run(['bash','apps/native/arch-build.sh','--probe'],cwd=root)
        if guard.returncode:raise SystemExit(guard.returncode)
        temp=work/key
        outline=[]
        for i in range(8):
            png=f'{i:02}.png'
            command('rsvg-convert','--format=png','-o',str(temp/png),str(temp/f'{i:02}.svg'))
            outline.extend([f"file '{png}'",'duration 5'])
        outline.append("file '07.png'")
        seq=temp/'concat.txt'
        seq.write_text('\n'.join(outline)+'\n')
        partial=temp/'video.mp4'
        command('ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-threads','1',
                '-f','concat','-safe','1','-i',str(seq),'-vf','fps=25,format=yuv420p','-filter_threads','1',
                '-an','-frames:v','1000','-c:v','libx264','-preset','veryfast','-crf','18','-threads','1',
                '-movflags','+faststart',str(partial))
        checks[key]=probe(partial)
        partial.rename(dst)
        # Unaltered app-readable decoded evidence around the interval boundary.
        for marker,t in (('first','0.00'),('last-a','19.96'),('first-b','20.00'),('last','39.96')):
            command('ffmpeg','-nostdin','-hide_banner','-loglevel','error','-threads','1','-ss',t,'-i',str(dst),
                    '-frames:v','1','-threads','1',str(temp/f'decoded-{marker}.png'))
        as_json(temp/'ffprobe.json',checks[key])
    available={key:probe(generated/f'{key}.mp4',frames=False) for key in spec if (generated/f'{key}.mp4').exists()}
    assert available
    hashes={key:sha256((generated/f'{key}.mp4').read_bytes()).hexdigest() for key in available}
    as_json(generated/'hashes.json',hashes)
    print('Rendered and verified signatures:',hashes,flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--render',action='store_true')
    p.add_argument('--only',choices=sorted(spec))
    a=p.parse_args()
    if a.only and not a.render:p.error('--only is valid with --render')
    prepare()
    if a.render:render(a.only)
