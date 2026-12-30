import numpy as np,wave
sr=44100;N=sr*60;t=np.arange(N)/sr;rng=np.random.default_rng(3)
dry=np.zeros(N+sr*4);wet=np.zeros(N+sr*4)
f=lambda m:440*2**((m-69)/12)
def add(x,at,g,w=.4):
    i=int(at*sr);x=x[:len(dry)-i];dry[i:i+len(x)]+=x*g;wet[i:i+len(x)]+=x*g*w
def pluck(m,d=1.6):
    u=np.arange(int(d*sr))/sr;h=f(m);a=np.minimum(u/.004,1)
    return a*(np.sin(2*np.pi*h*u)*np.exp(-u*3.2)+.35*np.sin(4*np.pi*h*u)*np.exp(-u*6)+.12*np.sin(2*np.pi*h*5.4*u)*np.exp(-u*18))
def pad(m,d):
    u=np.arange(int(d*sr))/sr;e=np.minimum(u/1.1,1)*np.minimum((d-u)/1.2,1);return e*sum(np.sin(2*np.pi*f(m)*k*u+k+c)/3 for c,k in((0,1),(1,1.003),(2,.997)))
def kick():
    u=np.arange(int(.35*sr))/sr;return np.sin(2*np.pi*(48*u+28*(1-np.exp(-u*30))/30*3))*np.exp(-u*11)*np.minimum(u/.003,1)
def noise(d,lo,hi):
    n=int(d*sr);F=np.fft.rfft(rng.standard_normal(n));q=np.fft.rfftfreq(n,1/sr);F[(q<lo)|(q>hi)]=0;x=np.fft.irfft(F,n);return x/abs(x).max()
CH=[(53,57,60,64),(48,55,60,64),(50,57,60,65),(55,59,62,65)]
for b in range(15):
    c=CH[b%4] if b<14 else CH[1]
    for m in c:add(pad(m,5),b*4,.045,.5)
    add(pad(c[0]-12,4.6),b*4,.09,.1)
    pat=[0,2,3,1,2,3,1,2]
    for j in range(8):
        if b==14 and j>4:break
        g=.13 if j%4==0 else .085
        add(pluck(c[pat[j]]+12+(12 if j==6 else 0)),b*4+j*.5,g,.6)
    if 1<=b<14:
        for j in range(4):add(kick(),b*4+j,.20 if j%2==0 else .12,.05)
        for j in range(8):
            x=noise(.07,5000,11000);add(x*np.exp(-np.arange(len(x))/sr*60),b*4+j*.5+.25,.022,.2)
for at in(4,22,42,56):
    x=noise(1.2,300,3000);u=np.linspace(0,1,len(x));add(x*np.sin(np.pi*u)**3,at-.6,.10,.5)
for at in(4.15,8.65,13.15,17.65,22.3,27.1,32.1,37.1,42.3,45.55,49.05,52.55):add(pluck(84,.6),at,.09,.6)
for at in(22.42,27.42,32.42,37.42,9.3):add(pluck(50,.4),at,.13,.2);add(pluck(51,.4),at+.09,.10,.2)
for at in(25.08,30.08,35.08,40.08,10.8):add(pluck(79),at,.12,.6);add(pluck(84),at+.11,.12,.6)
n=int(1.8*sr);u=np.arange(n)/sr;ir=rng.standard_normal(n)*np.exp(-u*3.6);ir/=np.sqrt((ir**2).sum())
L=2**22;W=np.fft.rfft(wet,L);R=[]
for s in(1,2):
    ir2=np.roll(ir,s*400)*(1 if s==1 else np.sign(np.sin(u*900+1)));R.append((dry+.55*np.fft.irfft(W*np.fft.rfft(ir2,L),L)[:len(dry)])[:N])
y=np.stack(R,1);y*=np.minimum(t/.3,1)[:,None]*np.minimum((60-t)/1.8,1)[:,None];y=np.tanh(y/abs(y).max()*1.1)*.8
w=wave.open('a.wav','wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((y*32767).astype('<i2').tobytes())
