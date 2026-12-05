import numpy as np
SR=22050
x=np.fromfile('pcm.raw',dtype=np.float32)
print('samples',len(x),'dur',len(x)/SR)

# ---- spectral-flux onset envelope ----
N,HOP=2048,256
win=np.hanning(N).astype(np.float32)
nf=(len(x)-N)//HOP
S=np.empty((nf,N//2+1),np.float32)
for i in range(nf):
    S[i]=np.abs(np.fft.rfft(x[i*HOP:i*HOP+N]*win))
S=np.log1p(S*8)
flux=np.maximum(S[1:]-S[:-1],0).sum(1)
flux=(flux-flux.mean())/(flux.std()+1e-9)
fps=SR/HOP

# ---- tempo via autocorrelation of the onset envelope ----
f=flux-flux.mean()
ac=np.correlate(f,f,'full')[len(f)-1:]
ac/=ac[0]+1e-9
lo,hi=int(fps*60/200),int(fps*60/60)     # 60..200 BPM
lag=lo+int(np.argmax(ac[lo:hi]))
bpm=60*fps/lag
print(f'BPM ~ {bpm:.2f}   (beat = {60/bpm:.4f}s)')
for m in (1,2,0.5):
    b=bpm*m
    if 60<=b<=200: print(f'   candidate {b:.2f} BPM -> bar(4/4) {4*60/b:.4f}s')

# ---- beat phase: best offset for a comb at this lag ----
best,bo=-1e9,0
for off in range(lag):
    idx=np.arange(off,len(flux),lag)
    v=flux[idx].mean()
    if v>best: best,bo=v,off
print(f'first beat at {bo/fps:.3f}s, beat strength {best:.3f}')
np.save('onset.npy',flux); np.save('meta.npy',np.array([fps,bpm,bo]))
