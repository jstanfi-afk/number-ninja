"""Generate natural neural audio at build time, never on the tablet."""
import json, pathlib, shutil, hashlib
import numpy as np
import soundfile as sf
import torch
from kokoro import KPipeline
root=pathlib.Path(__file__).resolve().parent
assets=root/'app/src/main/assets'
raw=(assets/'audio-data.js').read_text()
data=json.loads(raw[raw.index('{'):raw.rindex('}')+1])
out=assets/'audio'
if out.exists(): shutil.rmtree(out)
out.mkdir()
torch.set_num_threads(2)
pipe=KPipeline(lang_code='a',device='cpu')
voice='af_heart'
rate=24000
manifest={}
def samples(text, phonemes=False):
    generator=pipe.generate_from_tokens(text,voice=voice,speed=.88) if phonemes else pipe(text,voice=voice,speed=.92)
    pieces=[]
    for result in generator:
        if phonemes: assert result.phonemes==text,(text,result.phonemes)
        audio=result.audio.detach().cpu().numpy().reshape(-1)
        if len(audio): pieces.append(audio)
    if not pieces: raise RuntimeError('No audio: '+text)
    audio=np.concatenate(pieces)
    assert np.isfinite(audio).all()
    peak=np.max(np.abs(audio))
    if peak<.001: raise RuntimeError('Silent audio: '+text)
    active=np.flatnonzero(np.abs(audio)>max(.0003,peak*.009))
    audio=audio[max(0,active[0]-int(rate*.045)):min(len(audio),active[-1]+int(rate*.10))]
    return audio*min(5,.82/peak)
def write(ident,audio,answer,phoneme,example=None):
    p=out/(ident+'.wav')
    sf.write(p,audio,rate,subtype='PCM_16')
    assert p.stat().st_size>1000
    manifest[ident]={'answer':answer,'phoneme':phoneme,'example':example,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
assert len(data['names'])==len(data['namePhones'])==26
assert data['namePhones'][8]=='ˈI'
assert data['groups']['vowels'][2][:3]==['i','ɪ','ink']
for name,phones in zip(data['names'],data['namePhones']):
    write('letter-'+name.lower(),samples(phones,True),name,phones)
for group,items in data['groups'].items():
    for i,item in enumerate(items):
        label,phoneme,word,*position=item
        direction=position[0] if position else 'first'
        is_cluster=group.endswith('blends') or group=='triple' or label in ('x','qu')
        count='three sounds' if group=='triple' else 'two sounds' if is_cluster else 'sound'
        cue=f'Listen to the {direction} {count} in {word}. {word}.'
        ident=f'{group}-{i}'
        example=samples(cue)
        write(ident+'-example',example,label,phoneme,word)
        # Neural models can add a release vowel or distort a very short isolated
        # consonant. Use real-word contexts for these and all consonant clusters.
        if group=='vowels' or phoneme in ('f','s','ʃ','m','n','v','z','ŋ','θ','l'):
            try:
                raw_sound=samples(('ˈ' if group=='vowels' else '')+phoneme,True)
                # Always include the matching context so an isolated synthetic
                # sound is not the only clue students receive.
                primary=np.concatenate([raw_sound,np.zeros(int(rate*.23),dtype=np.float32),example])
            except (RuntimeError,ValueError,AssertionError) as e:
                print('Using contextual cue for',ident,str(e))
                primary=example
        else:
            primary=example
        write(ident,primary,label,phoneme,word)
assert manifest['letter-i']['phoneme']=='ˈI'
assert manifest['vowels-2']['phoneme']=='ɪ'
assert manifest['vowels-2']['sha256']!=manifest['letter-i']['sha256']
(assets/'audio-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
print('Generated and mapped',len(manifest),'neural voice clips')
