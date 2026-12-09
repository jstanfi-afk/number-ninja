import json, pathlib, subprocess, wave, array, sys, tempfile
root=pathlib.Path(__file__).resolve().parent
assets=root/'app/src/main/assets'
raw=(assets/'audio-data.js').read_text()
data=json.loads(raw[raw.index('{'):raw.rindex('}')+1])
out=assets/'audio'
out.mkdir(exist_ok=True)
def synth(text, target, isolated=False):
    with tempfile.TemporaryDirectory() as td:
        tmp=pathlib.Path(td)/'sound.wav'
        subprocess.run(['espeak-ng','-v','en-us','-s','138','-w',str(tmp),text],check=True)
        with wave.open(str(tmp),'rb') as w:
            rate=w.getframerate(); samples=array.array('h',w.readframes(w.getnframes()))
        if sys.byteorder!='little': samples.byteswap()
        peak=max(map(abs,samples),default=0)
        if peak<300: return False
        threshold=max(20,peak*.014)
        audible=[i for i,x in enumerate(samples) if abs(x)>threshold]
        if not audible: return False
        samples=samples[max(0,audible[0]-int(rate*.06)):min(len(samples),audible[-1]+int(rate*.12))]
        factor=min(7,24000/peak)
        samples=array.array('h',(max(-32767,min(32767,round(x*factor))) for x in samples))
        if sys.byteorder!='little': samples.byteswap()
        with wave.open(str(target),'wb') as w:
            w.setnchannels(1);w.setsampwidth(2);w.setframerate(rate);w.writeframes(samples.tobytes())
        return True
for i,name in enumerate(data['names']):
    assert synth(name,out/('letter-'+chr(97+i)+'.wav')), name
for group,items in data['groups'].items():
    for i,item in enumerate(items):
        label,phoneme,word,*position=item
        direction=position[0] if position else 'first'
        count='three sounds' if group=='triple' else 'two sounds' if group.endswith('blends') else 'sound'
        if label in ['x','qu']: count='two sounds'
        cue=f'Listen to the {direction} {count} in {word}.'
        ident=f'{group}-{i}'
        assert synth(cue,out/(ident+'-example.wav')), cue
        # Plosive and approximant clips can be silent or misleading without context.
        # Clusters are voiced in a real word to avoid synthetic release-vowel artifacts.
        contextual=group.endswith('blends') or group=='triple' or phoneme in ['b','d','g','r','dZ','kw','ks','w','j','h']
        target=out/(ident+'.wav')
        if contextual or not synth('[['+phoneme+']]',target,True):
            target.write_bytes((out/(ident+'-example.wav')).read_bytes())
assert all(p.stat().st_size>1000 for p in out.glob('*.wav'))
print('Generated',len(list(out.glob('*.wav'))),'offline American English voice clips')
