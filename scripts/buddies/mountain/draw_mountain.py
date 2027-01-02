"""The mountain: one wide, sharp peak in teal rock, built from big angular planes of light and shade, in Dougy's pixel
style. Our own drawing; JT's reference pictures were only a direction. pix.py draws the sun, clouds, birds and ice."""
import os,random
from PIL import Image as _I,ImageDraw as _D
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else '/tmp','pix.py')).read())
OLD=glacier
# sheets.py draws him smaller than the plan below, with pixels as big as Dougy's: every point times K, and OY further down
K,OY=globals().get('K',1),globals().get('OY',0)
if K!=1:W,H,GY=math.ceil(224*K),math.ceil(174*K+OY+2),172*K+OY;Y,X=np.mgrid[0:H,0:W]+.5
fit=lambda p:[(float(x)*K,float(y)*K+OY) for x,y in p]
ROCK=[rgb(c) for c in('173642','1f5567','2b7c90','4aa5b5','8ad0d2')]  # crease, shade, middle, sun, ridge edge
ICY=[rgb(c) for c in('1f5567','8fa9d8','c3d6f2','ffffff','ffffff')]   # the same planes under snow
CAP=[rgb(c) for c in('5f87a8','93b2cc','b9d0e0','fffaf0','ffffff')]
GR=[rgb(c) for c in('3b7a3a','67a84a','97cc5f')]
def rough(p,amp=.13,least=5,closed=False):
    """Breaks straight lines into crooked ones; the same line always breaks the same way, so planes that share an edge fit."""
    def go(a,b):
        l=math.hypot(b[0]-a[0],b[1]-a[1])
        if l<least:return [a]
        s,t=sorted((a,b));r=random.Random(repr((round(s[0],2),round(s[1],2),round(t[0],2),round(t[1],2))));k=r.uniform(-amp,amp);u=r.uniform(.4,.6)
        m=(s[0]+(t[0]-s[0])*u+(t[1]-s[1])*k,s[1]+(t[1]-s[1])*u-(t[0]-s[0])*k);return go(a,m)+go(m,b)
    q=list(p)+([p[0]] if closed else []);o=[]
    for a,b in zip(q,q[1:]):o+=go(a,b)
    return o+([] if closed else [q[-1]])
def poly(p,amp=.13):
    i=_I.new('1',(W,H));_D.Draw(i).polygon([(round(x),round(y)) for x,y in rough(fit(p),amp,closed=True)],fill=1);return np.array(i)
TOP=(110,40)
LEFT=[TOP,(102,51),(96,57),(91,68),(83,75),(78,87),(69,95),(64,107),(52,118),(45,130),(32,141),(21,153),(9,166)]
RIGHT=[TOP,(117,50),(122,54),(128,66),(136,71),(142,84),(152,92),(158,105),(169,115),(177,129),(190,139),(199,153),(211,166)]
BODY=LEFT[::-1]+RIGHT[1:]+[(206,170),(170,171),(128,172),(90,172),(48,171),(18,170)]
# the planes, from far to near: 1 shade, 2 middle, 3 sun
PLANES=[
 (3,[(91,68),(96,76),(90,94),(84,112),(74,132),(62,154),(50,172),(24,172),(40,150),(56,128),(68,108),(78,87)]),      # left buttress
 (1,[(78,87),(69,95),(64,107),(52,118),(45,130),(32,141),(21,153),(9,166),(18,170),(34,158),(47,140),(58,124),(68,108)]), # its far side
 (1,[(96,76),(103,92),(99,112),(92,130),(88,150),(80,172),(60,172),(66,154),(76,134),(86,112),(91,94)]),            # left gully
 (3,[(99,112),(103,122),(99,142),(97,158),(96,172),(80,172),(88,150),(92,130)]),
 (1,[TOP,(112,56),(108,74),(112,92),(104,104),(110,126),(112,150),(118,172),(100,172),(101,146),(103,122),(99,112),(103,92),(100,74),(104,56)]), # under his main ridge
 (3,[TOP,(117,50),(122,54),(128,66),(131,82),(126,100),(134,122),(138,146),(146,172),(118,172),(112,150),(110,126),(104,104),(112,92),(108,74),(112,56)]), # his sunny face
 (1,[(131,82),(139,98),(143,116),(152,136),(158,156),(166,172),(146,172),(138,146),(134,122),(126,100)]),        # right gully
 (3,[(136,71),(142,84),(152,92),(158,105),(163,122),(172,142),(184,160),(190,171),(166,172),(158,156),(152,136),(143,116),(139,98),(131,82)]),
 (1,[(158,105),(167,122),(178,138),(190,154),(202,170),(190,171),(184,160),(172,142),(163,122)]),
]
# darker facets cut into the light planes, lighter ones into the dark
CUTS=[(2,[(84,90),(82,108),(70,128),(58,150),(50,160),(62,132),(74,110)]),(2,[(118,62),(122,80),(118,100),(124,124),(128,150),(134,172),(126,172),(120,148),(116,124),(112,104),(116,84)]),
 (1,[(141,92),(148,104),(152,120),(162,140),(168,158),(160,146),(152,130),(146,114)]),(2,[(104,60),(106,74),(104,90),(101,76)]),
 (2,[(152,98),(158,112),(166,132),(178,150),(186,166),(176,156),(166,140),(158,122)]),(2,[(66,132),(72,136),(60,160),(56,166),(58,148)]),(1,[(124,112),(130,126),(131,142),(126,130)]),
 (2,[(34,150),(40,146),(28,164),(18,168)]),(2,[(108,130),(110,146),(114,166),(106,156)]),(1,[(44,150),(50,142),(44,160),(36,168)]),(2,[(146,142),(152,152),(156,168),(150,162)])]
CREASE=[[(89,80),(86,90),(80,99)],[(75,116),(71,124),(68,128)],[(60,138),(55,147)],[(145,96),(149,105),(151,112)],[(155,118),(159,128),(163,134)],[(168,146),(174,155)],[(180,142),(187,150)],
 [(121,64),(123,74),(121,82)],[(126,104),(129,112)],[(133,148),(136,158)],[(95,128),(93,138)],[(46,136),(39,146)],[(106,84),(104,94)]]
GRASS_=[(40,162,11,5),(73,139,7,4),(176,164,12,5),(150,131,7,4),(86,101,6,4)]
RIDGE=[[TOP,(112,56),(108,74),(112,92),(104,104),(110,126),(112,150),(118,172)],[(91,68),(96,76),(91,94),(86,112),(76,134),(66,154),(60,172)],[(136,71),(131,82),(139,98),(143,116),(152,136),(158,156)]]
# the stream: from his top right shoulder, across to the split halfway down, then one stream or two legs
TOPR=[(137,73),(131,77),(129,84),(121,89),(117,94),(114,101),(107,108)]
ONE=[[(107,108),(106,115),(110,123),(109,131),(103,139),(102,148),(108,157),(107,164),(104,173)]]
LEGS=[[(107,108),(99,114),(96,122),(94,131),(85,139),(82,147),(81,156),(73,164),(71,173)],[(107,108),(113,114),(115,124),(122,131),(124,140),(125,149),(134,157),(137,164),(138,173)]]
def near(p):
    p=spl(fit(p));L=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))];d=np.hypot(X[...,None]-p[:,0],Y[...,None]-p[:,1]);k=d.argmin(2)
    return d.min(2),L[k],X-p[k,0],L[-1]
def peak(f=0,split=False,icy=False,cap=False):
    body=poly(BODY);lev=np.full((H,W),2)
    for t,p in PLANES+CUTS:lev[poly(p,.17)]=t
    i=_I.new('L',(W,H));d=_D.Draw(i)
    for r in RIDGE:d.line([(round(x),round(y)) for x,y in rough(fit(r),.17)],fill=1)
    e=(np.array(i)>0)&(lev!=1)&(nz(X//5,Y//6,5)>.35);lev[e]=4
    i=_I.new('L',(W,H));d=_D.Draw(i)
    for r in CREASE:d.line([(round(x),round(y)) for x,y in rough(fit(r),.2,4)],fill=1,width=2 if K>.8 else 1)
    lev[np.array(i)>0]=0
    a=np.zeros((H,W,4),np.uint8)
    def fill(m,ra,l):a[m]=np.c_[np.array(ra,np.uint8)[l[m]],np.full(m.sum(),255)]
    fill(body,ICY if icy else ROCK,lev)
    if cap:
        sn=poly([TOP,(117,50),(122,54),(128,66),(136,71),(142,84),(152,92),(158,105),(166,116),(159,112),(155,104),(149,98),(150,108),(143,98),(138,86),(136,92),(129,84),(126,76),(122,84),(120,98),(115,86),(111,78),(108,88),(104,74),(100,68),(96,78),(92,70),(84,80),(91,68),(96,57),(102,51)],.1)&body
        lit=poly([(109,38),(112,56),(108,74),(112,92),(180,130),(180,40)],.17);l=np.where(lit,3,1);l[poly([(104,56),(108,50),(106,62),(100,68)])&~lit]=2
        l[poly([(117,58),(120,66),(118,76),(115,68)])]=2;fill(sn,CAP,l)
    if not icy:
        for gx,gy,rx,ry in GRASS_:
            side=.3 if gx>110 else -.3;(gx,gy),=fit([(gx,gy)]);rx,ry=rx*K,ry*(.5+K/2)
            t=Y-gy-np.round((X-gx)*side/2)*2;top=ry*np.sqrt(np.clip(1-((X-gx)/rx)**2,0,1))*(.55+.9*nz(X//2,0,int(gx)))
            m=(t>-top)&(t<=np.round(1+1.5*nz(X//3,1,int(gx))))&(abs(X-gx)<rx)&body;fill(m,GR,np.where(t>0,0,np.where(t<1.6-top,2,1)))
    D,A,S,L=near(TOPR);ww=.25+.75*K;wd=(1.6+1.5*A/L)*ww
    for p in(LEGS if split else ONE):
        dd,aa,ss,l2=near(p);n=dd<D;D=np.where(n,dd,D);A=np.where(n,aa+L,A);S=np.where(n,ss,S);wd=np.where(n,(3.1+(.6 if split else 1.5)*np.clip(aa/l2,0,1))*ww,wd)
    wd=wd+(nz(np.floor(A/7),0,71)-.5)*1.1
    w=(D<wd)&body;bank=(D>=wd)&(D<wd+1.1)&body;fl=(A-f*2+np.floor(nz(np.round(S/1.6),0,4)*16))%16
    l=np.where(fl<5.5,3,np.where(S>1.4,1,2));l[bank]=0;fill(w|bank,WAT,l)
    a[grow(body)&~body]=(*INK,255);return a
def rest(f=0,cap=False):
    a=peak(f,cap=cap);swirl(a,18,62,34);swirl(a,166,48,36)
    for x,y in((150,30),(167,21),(184,12)):stamp(a,'duck',x,y)
    for n,x,y in(('bird1',50,28),('bird2',62,20),('bird1',73,31)):stamp(a,n,x,y,ink=False)
    return a
def tip(a):y=np.where(a[...,3].any(1))[0][0];return int(np.where(a[y,:,3])[0].mean()),y
def awake(f=0,cap=False):
    a=peak(f,True,cap=cap);px,py=tip(a);b=np.zeros_like(a);sun(b,px,py-16,12);m=a[...,3]>0;b[m]=a[m];cloud(b,px-26,py-11,1.05);cloud(b,px+27,py-18,.9);return b
def glacier(f=0):
    g=globals();old=g['hill'];g['hill']=lambda f,s,i:peak(f,s,i);a=OLD(f);g['hill']=old;return a
