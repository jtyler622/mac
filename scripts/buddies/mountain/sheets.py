"""Draws the two sheets the moving mountain uses: mountain.png (him) and mountain-bits.png (sun, clouds, birds...)."""
import os
HERE=os.path.dirname(os.path.abspath(__file__));__file__=os.path.join(HERE,'draw_mountain.py');exec(open(__file__).read())
Y0,HH,C_=36,142,64
def ray_sun(r,rot,long):
    a=np.zeros((H,W,4),np.uint8);cx=cy=32
    for k in range(9):
        t=k/9*TAU+rot;d=(X-cx)*math.cos(t)+(Y-cy)*math.sin(t);o=np.abs(-(X-cx)*math.sin(t)+(Y-cy)*math.cos(t));l=(6 if k%2 else 4.5)+long
        part(a,(d>r+2.5)&(d<r+2.5+l)&(o<2.3*(1-(d-r-2.5)/(l+1.5))),np.ones((H,W)),SUNR)
    lv=np.where((X-cx)+(Y-cy)<-r*.45,3,np.where((X-cx)+(Y-cy)>r*.75,1,2))+(-1*(nz(np.floor(X/3),np.floor(Y/3),8)>.82))+(long>0)
    part(a,np.hypot(X-cx,Y-cy)<r,lv,SUNR);return a
def ice(f):
    a=np.zeros((H,W,4),np.uint8);rng=np.random.default_rng(3);x=14;n=0
    while x<216:
        w=rng.uniform(5,8);h=rng.uniform(8,13)+max(0,x-172)*.2+(1.2 if (n+f)%4==0 else 0);y=GY+2;tp=rng.uniform(-.5,.5)*w
        m=(np.abs(X-x)<w)&(Y<y)&(Y>y-h+np.abs(X-x-tp)*.7);part(a,m,np.where(X<x-w*.2,3,np.where(X<x+w*.45,2,1))-(Y>y-3)*1,ICER);x+=w*1.65;n+=1
    return a
def bow():
    a=np.zeros((H,W,4),np.uint8);d=np.hypot(X-111,(Y-82))
    for k,c in enumerate(('e8596a','f6a52a','ffd95a','7cc576','4fa8e0','8f6fd0')):
        m=(d<62-k*2.6)&(d>=59.4-k*2.6)&(Y<130);a[m]=(*rgb(c),255)
    return a
rows=[[peak(f,cap=True) for f in range(8)],[peak(f,True,cap=True) for f in range(8)],[peak(f,True,True) for f in range(8)],[ice(f) for f in range(4)]+[bow()]]
S=np.zeros((HH*4,W*8,4),np.uint8)
for j,r in enumerate(rows):
    for i,a in enumerate(r):S[j*HH:(j+1)*HH,i*W:(i+1)*W]=a[Y0:Y0+HH] if not(j==3 and i==4) else a[12:12+HH]
Image.fromarray(S).save(HERE+'/mountain.png',optimize=True)
B=np.zeros((C_*4,C_*8,4),np.uint8)
def cell(a,c,r):B[r*C_:(r+1)*C_,c*C_:(c+1)*C_]=a[:C_,:C_]
new=lambda:np.zeros((H,W,4),np.uint8)
for f in range(8):
    cell(ray_sun(12,.2+.16*math.sin(f/8*TAU),0),f,0);cell(ray_sun(12.6,.2+.3*math.sin(f/8*TAU),2+1.2*math.sin(f/8*TAU*2)),f,1)
for i,s in enumerate((1.05,.9,1.65)):a=new();cloud(a,32,32,s);cell(a,i,2)
DUCKS=[[".....ww....",".GG..wwg...","yDk..wwgg..",".GGrwwwwwss","..rrwwwwgs.","....gggg..."],["...........",".GG........","yDk...ww...",".GGrwwwwwss","..rrwwwwgs.","....gggg..."],
 ["...........",".GG........","yDk........",".GGrwwwwwss","..rrgwwwgs.","....wwgg...",".....wg...."]]
for i,d in enumerate(DUCKS):ART['dk']=d;a=new();stamp(a,'dk',32,30+len(d)-6);cell(a,i,3)
ART['b0']=["t...t",".t.t.","..t.."];ART['b1']=[".....","ttttt","..t.."]
for i in(0,1):a=new();stamp(a,'b%d'%i,32,32,ink=False);cell(a,3+i,3)
a=new();swirl(a,4,34,36);cell(a,5,3)
a=new()
for x,y,r in((32,40,5),(40,33,6),(29,27,4),(41,23,4)):part(a,np.hypot(X-x,Y-y)<r,np.where(X-x+Y-y<0,3,np.where(Y-y>r*.4,1,2)),SNOW)
cell(a,6,3)
Image.fromarray(B).save(HERE+'/mountain-bits.png',optimize=True)
