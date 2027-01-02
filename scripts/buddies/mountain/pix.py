"""The mountain as a kid would draw it: round peaks, flat colours, a few big patches. Same pixel size as Dougy and Sheila."""
import math, numpy as np
from PIL import Image
W,H,GY=224,180,172; TAU=2*math.pi
def rgb(h): return tuple(int(h[i:i+2],16) for i in(0,2,4))
INK=rgb('14100f');P1,P2,P3=rgb('a78be0'),rgb('8a6cc9'),rgb('c4b0ee');SN,SN2=rgb('ffffff'),rgb('dcd6f3')
GR,GR2=rgb('8fc77a'),rgb('6fae63');TR,TR2=rgb('3f8a58'),rgb('8a5a3a');WA,WA2=rgb('5db4ee'),rgb('c8ecff')
SU,SU2=rgb('ffcb45'),rgb('f6a52a');IC,IC2=rgb('bfe6f8'),rgb('8fc9ea');WI,WI2=rgb('bfe3f5'),rgb('7fb8dc')
Y,X=np.mgrid[0:H,0:W]+.5
def grow(m):
    o=m.copy();o[1:]|=m[:-1];o[:-1]|=m[1:];o[:,1:]|=m[:,:-1];o[:,:-1]|=m[:,1:];return o
def put(a,m,c,ink=True):
    if ink:a[grow(m)&~m]=(*INK,255)
    a[m]=(*c,255)
ROCK=[rgb(c) for c in('4a3088','6747ae','8a68cc','ad8fe4')];FAR=[rgb(c) for c in('3b2670','523894','6f50b4','9175d0')]
SNOW=[rgb(c) for c in('9f98c8','cbc6e4','f1effa','ffffff')];GRASS=[rgb(c) for c in('2f6b3c','478a48','68aa56','93c96c')]
PINE=[rgb(c) for c in('12402c','1c5a3a','2b7a4a','4b9c5c')];WAT=[rgb(c) for c in('1f4f9a','2f74c4','49a6e6','a8e0fa')]
SUNR=[rgb(c) for c in('d9741c','f09a28','f9c23c','ffe27a')];ICER=[rgb(c) for c in('4f8fc4','7db9e0','b0def3','e8f8ff')]
BARK=[rgb(c) for c in('5a3320','7b4a2c')];WINDR=[rgb('7fb4d8'),rgb('a9d3ea'),rgb('d2ebf7')]
def nz(a,b,s=0):
    v=np.sin(a*127.1+b*311.7+s*74.7)*43758.5453;return v-np.floor(v)
def locks(slant,w=3,l=8,s=0):
    """Short strokes that run down the slope, the way Dougy's fur is shaded: -1, 0 or 1 for each."""
    p=np.floor((X-slant*Y)/w+.35*np.sin(Y/5+s));q=np.floor(Y/l+nz(p,0,s)*3);v=nz(p,q,s+1)
    return np.where(v<.24,-1,np.where(v>.78,1,0))
def part(a,m,lv,ramp,ink=True):
    if ink:a[grow(m)&~m]=(*INK,255)
    n=len(ramp)-1;a[m]=np.c_[np.array(ramp,np.uint8)[np.clip(lv,0,n).astype(int)[m]],np.full(m.sum(),255)]
def crag(L,R,seed,gap=8):
    """A rock between two outlines, both lists of (x, y) from the top down. Its edges have ledges that point downhill."""
    y=Y[:,0];xl=np.interp(y,[p[1] for p in L],[p[0] for p in L]);xr=np.interp(y,[p[1] for p in R],[p[0] for p in R])
    top=max(L[0][1],0);o=np.minimum(1,(y-top)/14);rng=np.random.default_rng(seed)
    def ledges():
        out=np.zeros(H);k=int(top)
        while k<H:                                              # no two ledges alike: some long, some short, some deep
            g=int(rng.integers(5,17));d=rng.uniform(1,4.2)*(g/11)**.5;n=min(g,H-k);out[k:k+n]=(np.arange(n)/g-.5)*d+rng.uniform(-.8,.8);k+=n
        return out
    xl=xl-ledges()*o;xr=xr+ledges()*o
    return (X>xl[:,None])&(X<xr[:,None])&(Y>top),xl[:,None],xr[:,None]
def spl(P,n=30):
    P=np.array(P,float);P=np.r_[[2*P[0]-P[1]],P,[2*P[-1]-P[-2]]];o=[]
    for k in range(1,len(P)-2):
        t=np.linspace(0,1,n)[:,None];p,b,c,d=P[k-1:k+3]
        o.append(.5*(2*b+(c-p)*t+(2*p-5*b+4*c-d)*t*t+(3*b-p-3*c+d)*t**3))
    return np.concatenate(o)
def band(path,w0,w1):
    m=np.zeros((H,W),bool)
    for k,(x,y) in enumerate(path):m|=np.hypot(X-x,Y-y)<w0+(w1-w0)*k/len(path)
    return m
def mount(a,L,R,ridge,cap,ramp,seed,drip=7):
    """One peak: lit from the upper left, darker past the ridge, with a snow cap that runs down in points."""
    m,xl,xr=crag(L,R,seed);y=Y[:,0];rx=np.interp(y,[p[1] for p in ridge],[p[0] for p in ridge])[:,None]
    rx=rx+np.where(np.floor((Y+seed)/5)%2<1,1.5,-1)
    lit=X<rx;wide=np.maximum(xr-xl,8)
    lv=np.where(lit,np.where(X-xl<wide*.13,3,2),np.where(xr-X<wide*.12,0,1))
    lv=lv+np.where(lit,locks(-.55,3,8,seed),np.clip(locks(.5,3,8,seed+5),-1,1)*(nz(np.floor(Y/6),np.floor(X/9),seed)>.3))
    part(a,m,lv,ramp)
    # the nose of the ridge: a broken line of the darkest rock
    a[m&(np.abs(X-rx)<1)&(nz(np.floor(Y/5),3,seed)>.35)]=(*ramp[0],255)
    t=L[0][1];sl=np.floor(X/4);pt=((X%8)/8);edge=t+cap+drip*(1-np.abs(pt-.5)*2)*(.35+nz(np.floor(X/8),1,seed))+4*np.sin(X/11+seed)
    s=m&(Y<edge);sv=np.where(lit,3,1)+np.where(lit,-1*(locks(-.5,3,7,seed+9)<0),locks(.5,3,6,seed+8)*1)
    sv=np.where(Y>edge-2.5,np.minimum(sv,1),sv);part(a,s,sv,SNOW,False)
    e=m&~s&grow(s);a[e]=(*ramp[0],255)
    return m
def pine(a,x,y,s,lean=0,snow=False):
    part(a,(np.abs(X-x)<1.6)&(Y>y-4)&(Y<y+1),(X<x)*1,BARK)
    m=np.zeros((H,W),bool)
    for k in range(3):                                          # three ragged tiers
        b=y-3-k*5.2*s;h=9*s-k*.8;q=(b-Y)/h;m|=(q>0)&(q<1)&(np.abs(X-x-lean*(y-Y)/20)<(6.6-k*1.35)*s*(1-q)+.6+((X+k)%3<1)*(q<.16)*.0)
    lv=np.where(X-x-lean*(y-Y)/20<-1,2,1)+locks(0,2,3,x);lv=np.where(np.isin(np.round((y-3-Y)/(5.2*s)%1*5),[0]),0,lv)
    part(a,m,lv,PINE)
    if snow:part(a,m&(Y<y-11*s+(np.floor(X/2)%2)*2),np.where(X<x,3,1),SNOW,False)
def hill(f=0,split=False,icy=False):
    a=np.zeros((H,W,4),np.uint8);e=14 if icy else 0
    mount(a,[(48,101),(44,107),(35,120),(25,138),(8,166)],[(49,101),(55,108),(66,126),(74,140),(92,166)],[(49,101),(53,118),(49,132),(56,150),(52,168)],13+e,FAR,2)
    mount(a,[(176,92),(170,99),(158,118),(150,134),(134,166)],[(177,92),(183,100),(190,112),(203,134),(218,166)],[(177,92),(181,106),(177,124),(186,142),(182,168)],15+e,FAR,5)
    m=mount(a,[(110,54),(104,61),(96,78),(84,96),(74,120),(58,144),(44,168)],[(112,54),(119,62),(128,77),(135,92),(149,114),(160,138),(180,168)],
      [(111,54),(116,70),(110,84),(119,100),(113,118),(124,138),(120,168)],26+e*1.6,ROCK,3)
    # a few big patches, all different: bare rock low on the right and high on the left, moss on the left
    GREY=[rgb(c) for c in('4d4a66','6b6885','8f8ca6','b5b3c6')]
    for L,R_,l,ra in(([(150,122),(142,129),(139,138),(145,147),(150,151)],[(151,122),(155,129),(158,138),(156,147),(151,151)],1,GREY),
                     ([(99,86),(91,95),(90,101),(95,105)],[(101,86),(107,93),(103,100),(96,105)],2,GREY),
                     ([(84,112),(74,121),(67,132),(66,141),(76,146)],[(87,112),(95,119),(92,128),(97,136),(80,146)],2,GRASS)):
        q,_,_=crag(L,R_,int(L[0][0]));q&=m&(Y<L[-1][1])
        part(a,q,l+locks(-.3,3,6,11),ra,False);e=grow(q)&m&~q&(X>L[0][0]-4);a[e&(nz(np.floor(X/3),np.floor(Y/3),5)>.3)]=(*ROCK[0],255)
    foot=(Y<GY-2-8*np.abs((X-112)/106)**4+nz(np.floor(X/6),0,3)*1.5)&(np.abs(X-112)<105)
    tuft=((X%4)/4)*1.6
    for base,cx,w,sd in((150,54,54,1),(148,172,56,2),(160,112,110,3)):
        t=base+13*((X-cx)/w)**2+tuft;g=(Y>t)&foot&(np.abs(X-cx)<w+ (60 if sd==3 else 0))
        part(a,g,np.where(Y-t<3,3,np.where(Y>GY-7,1,2))+locks(.2,3,5,sd+20),GRASS)
    P=[(127,76),(131,86),(126,98),(128,108),(118,118),(117,126),(110,134)];top=spl(P)
    ends=[spl([(110,134),(101,141),(101,150),(92,159),(89,172)]),spl([(110,134),(120,141),(121,150),(131,159),(134,172)])] if split else [spl([(110,134),(104,143),(112,153),(107,162),(112,173)])]
    r=band(top,1.6,3.4)
    for q in ends:r|=band(q,3.7,4.8 if split else 5.8)
    r&=(a[...,3]>0)&(Y<GY-2)
    # water: darker at the right bank, light streaks that run down with it
    alo=np.zeros((H,W));off=np.zeros((H,W));best=np.full((H,W),1e9);c=0
    for p in [top]+ends:
        st=c if p is top else c0
        for k in range(len(p)):
            d=np.hypot(X-p[k][0],Y-p[k][1]);n=d<best;best[n]=d[n];alo[n]=(st+k)*.42;off[n]=(X-p[k][0])[n]
        if p is top:c0=len(p)
    lane=np.round(off/2);fl=(alo-f*1.5+nz(lane,0,4)*12)%12
    part(a,r,np.where(fl<3.4,3,np.where(off>1.8,1,2)),WAT,False);rim=grow(~r)&r;a[rim&(off>0)]=(*WAT[0],255);a[rim&(off<=0)]=(*WAT[1],255)
    a[grow(r)&~r&(a[...,3]>0)]=(*INK,255)
    for n,(x,y,s) in enumerate([(24,161,.95),(39,157,1.2),(69,163,1),(151,163,1),(187,157,1.2),(203,162,.95)]):
        pine(a,x,y,s,1.8*math.sin(f/8*TAU+n)+(1.5 if icy else 0),icy)
    a[~foot&(Y>GY-12)]=0
    s=a[...,3]>0;a[grow(s)&~s]=(*INK,255)
    return a
def swirl(a,cx,cy,L):
    e=cx+L;p=[(cx+L*k/40,cy+1.6*math.sin(k/40*TAU)) for k in range(41)]+[(e+6*math.cos(t),cy-6+6*math.sin(t)) for t in np.linspace(math.pi/2,-math.pi,26)]
    m=band(p,.4,1.5);part(a,m,np.where(grow(~m)&(nz(np.floor(X/5),np.floor(Y/3),2)<.7),0,2),WINDR,False)
def cloud(a,cx,cy,s):
    m=np.zeros((H,W),bool);lv=np.zeros((H,W))
    for dx,dy,r in((-12,1,6),(-4,-3,8),(6,-2,7.5),(13,1.5,5.5)):
        d=np.hypot(X-cx-dx*s,Y-cy-dy*s);n=d<r*s;m|=n;lv=np.where(n,np.where((X-cx-dx*s)+(Y-cy-dy*s)*1.3<r*s*.45,3,2),lv)
    m&=Y<cy+5*s;lv=np.where(Y>cy+2.4*s,1,lv);lv=np.where((Y>cy+.5*s)&(nz(np.floor(X/3),np.floor(Y/2),6)>.7),lv-1,lv);part(a,m,lv,SNOW)
def sun(a,cx,cy,r):
    for k in range(9):
        t=k/9*TAU+.2;d=(X-cx)*math.cos(t)+(Y-cy)*math.sin(t);o=np.abs(-(X-cx)*math.sin(t)+(Y-cy)*math.cos(t));l=6 if k%2 else 4.5
        part(a,(d>r+2.5)&(d<r+2.5+l)&(o<2.3*(1-(d-r-2.5)/(l+1.5))),np.ones((H,W)),SUNR)
    d=np.hypot(X-cx,Y-cy);lv=np.where((X-cx)+(Y-cy)<-r*.45,3,np.where((X-cx)+(Y-cy)>r*.75,1,2))+(-1*(nz(np.floor(X/3),np.floor(Y/3),8)>.82));part(a,d<r,lv,SUNR)
C={'k':INK,'w':rgb('f6f6f2'),'g':rgb('cfcfc8'),'s':rgb('9a9a94'),'h':rgb('7d655b'),'b':rgb('bd5a2a'),'d':rgb('9c4120'),'c':rgb('ead9c4'),'n':rgb('b8998b'),'m':rgb('9d8073'),'G':rgb('2f8f52'),'D':rgb('145c32'),'y':rgb('f2c12e'),'r':rgb('7b3a1d'),'t':rgb('4d5a80')}
ART={'goat':["..hh......",".hwww.....","wwkww....w",".wwwwwwww.","..wwwwwwgg","..gwwwwgg.","..wg..wg..","..h...h..."],'kid':[".hw....","wkw...w",".wwwwg.","..wwgg.","..w.g.."],
'deer':["h.h.......",".hbb......","bbkb.....c",".bbbbbbbb.","..bbbbbbdd","..ccbbbdd.","..b...bd..","..d...d..."],'rabbit':["n.m..","nkn..","nnnnc",".nnmm",".c.m."],
'duck':[".....ww....",".GG..wwg...","yDk..wwgg..",".GGrwwwwwss","..rrwwwwgs.","....gggg..."],'bird1':["t...t",".t.t.","..t.."],'bird2':["tt.tt","..t.."]}
def stamp(a,n,x,y,flip=False,ink=True):
    R=[q[::-1] if flip else q for q in ART[n]];x0,y0=int(x-len(R[0])//2),int(y-len(R)+1);m=np.zeros((H,W),bool)
    px=[(y0+j,x0+i,C[c]) for j,q in enumerate(R) for i,c in enumerate(q) if c!='.']
    for j,i,_ in px:m[j,i]=True
    if ink:a[grow(m)&~m]=(*INK,255)
    for j,i,c in px:a[j,i]=(*c,255)
def rest(f=0):
    a=hill(f);swirl(a,16,60,34);swirl(a,160,52,36)
    for n,x,y,fl in(('goat',82,137,0),('kid',88,145,0),('goat',176,138,1),('deer',54,164,0),('rabbit',86,168,0),('rabbit',136,169,1),('deer',170,165,1)):stamp(a,n,x,y,fl)
    for x,y in((150,30),(167,21),(184,12)):stamp(a,'duck',x,y)
    for n,x,y in(('bird1',50,28),('bird2',62,20),('bird1',73,31)):stamp(a,n,x,y,ink=False)
    return a
def awake(f=0):
    a=hill(f,True);b=np.zeros_like(a);sun(b,111,33,12);m=a[...,3]>0;b[m]=a[m];cloud(b,86,39,1.05);cloud(b,138,31,.9);return b
def glacier(f=0):
    a=hill(f,True,True)
    for x,y,L in((14,64,34),(40,30,40),(150,40,38)):swirl(a,x,y,L)
    for x,y,r in((9,167,5),(17,160,6),(6,154,4),(18,148,4),(26,168,6)):part(a,np.hypot(X-x,Y-y)<r,np.where(X-x+Y-y<0,3,np.where(Y-y>r*.4,1,2)),SNOW)
    rng=np.random.default_rng(3);x=30
    while x<216:
        w=rng.uniform(5,8);h=rng.uniform(8,13)+max(0,x-172)*.2;y=GY+2-5*abs((x-112)/104)**4;tip=rng.uniform(-.5,.5)*w
        m=(np.abs(X-x)<w)&(Y<y)&(Y>y-h+np.abs(X-x-tip)*.7);part(a,m,np.where(X<x-w*.2,3,np.where(X<x+w*.45,2,1))-(Y>y-3)*1,ICER);x+=w*1.65
    for x,y in((60,52),(84,20),(140,24),(196,62),(206,90),(26,90),(200,24),(122,14),(160,88),(70,80)):
        m=np.abs(X-x)+np.abs(Y-y)<2.1;a[grow(m)&(a[...,3]==0)]=(*WINDR[0],255);a[m]=(*SNOW[3],255)
    return a
