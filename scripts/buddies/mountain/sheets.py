"""Draws the two sheets the moving mountain uses: mountain.png (him) and mountain-bits.png (sun, clouds, birds...)."""
import os,sys
K,OY=.66,8 # his size next to the plan in draw_mountain.py (JT, 2027-01-01: considerably smaller), and room for the sun
HERE=os.path.dirname(os.path.abspath(__file__));__file__=os.path.join(HERE,'draw_mountain.py');exec(open(__file__).read())
Y0=20;HH=H-Y0;C_=64
def cells(f):
    """Runs a drawing on a canvas big enough for the small things."""
    global W,H,X,Y;old=W,H,X,Y;W,H=100,100;Y,X=np.mgrid[0:H,0:W]+.5;a=f();W,H,X,Y=old;return a
def ray_sun(r,rot,long):
    a=np.zeros((H,W,4),np.uint8);cx=cy=32
    for k in range(9):
        t=k/9*TAU+rot;d=(X-cx)*math.cos(t)+(Y-cy)*math.sin(t);o=np.abs(-(X-cx)*math.sin(t)+(Y-cy)*math.cos(t));l=(6 if k%2 else 4.5)+long
        part(a,(d>r+2.5)&(d<r+2.5+l)&(o<2.3*(1-(d-r-2.5)/(l+1.5))),np.ones((H,W)),SUNR)
    lv=np.where((X-cx)+(Y-cy)<-r*.45,3,np.where((X-cx)+(Y-cy)>r*.75,1,2))+(-1*(nz(np.floor(X/3),np.floor(Y/3),8)>.82))+(long>0)
    part(a,np.hypot(X-cx,Y-cy)<r,lv,SUNR);return a
def ice(f):
    a=np.zeros((H,W,4),np.uint8);rng=np.random.default_rng(3);x=10;n=0
    while x<W-5:
        w=rng.uniform(4,6.5);h=rng.uniform(6,10)+max(0,x-W*.77)*.2+(1.2 if (n+f)%4==0 else 0);y=GY+2;tp=rng.uniform(-.5,.5)*w
        m=(np.abs(X-x)<w)&(Y<y)&(Y>y-h+np.abs(X-x-tp)*.7);part(a,m,np.where(X<x-w*.2,3,np.where(X<x+w*.45,2,1))-(Y>y-3)*1,ICER);x+=w*1.65;n+=1
    return a
def bow():
    a=np.zeros((H,W,4),np.uint8);d=np.hypot(X-73,Y-63)
    for k,c in enumerate(('e8596a','f6a52a','ffd95a','7cc576','4fa8e0','8f6fd0')):
        m=(d<42-k*2)&(d>=40-k*2)&(Y<96);a[m]=(*rgb(c),255)
    return a
rows=[[peak(f,cap=True) for f in range(8)],[peak(f,True,cap=True) for f in range(8)],[peak(f,True,True) for f in range(8)],[ice(f) for f in range(4)]+[bow()]]
S=np.zeros((HH*4,W*8,4),np.uint8)
for j,r in enumerate(rows):
    for i,a in enumerate(r):S[j*HH:(j+1)*HH,i*W:(i+1)*W]=a[Y0:Y0+HH]
Image.fromarray(S).save(sys.argv[1]+'/mountain.png',optimize=True)
B=np.zeros((C_*4,C_*8,4),np.uint8)
def cell(a,c,r):B[r*C_:(r+1)*C_,c*C_:(c+1)*C_]=a[:C_,:C_]
def small():
    new=lambda:np.zeros((H,W,4),np.uint8)
    for f in range(8):
        cell(ray_sun(9,.2+.16*math.sin(f/8*TAU),0),f,0);cell(ray_sun(9.5,.2+.3*math.sin(f/8*TAU),2+1.2*math.sin(f/8*TAU*2)),f,1)
    for i,s in enumerate((.78,.68,1.5)):a=new();cloud(a,32,32,s);cell(a,i,2)
    DUCKS=[[".....ww....",".GG..wwg...","yDk..wwgg..",".GGrwwwwwss","..rrwwwwgs.","....gggg..."],["...........",".GG........","yDk...ww...",".GGrwwwwwss","..rrwwwwgs.","....gggg..."],
     ["...........",".GG........","yDk........",".GGrwwwwwss","..rrgwwwgs.","....wwgg...",".....wg...."]]
    for i,d in enumerate(DUCKS):ART['dk']=d;a=new();stamp(a,'dk',32,30+len(d)-6);cell(a,i,3)
    ART['b0']=["t...t",".t.t.","..t.."];ART['b1']=[".....","ttttt","..t.."]
    for i in(0,1):a=new();stamp(a,'b%d'%i,32,32,ink=False);cell(a,3+i,3)
    a=new();swirl(a,4,34,36);cell(a,5,3)
    a=new()
    for x,y,r in((32,40,3.6),(37,35,4.4),(29,32,3),(38,28,3)):part(a,np.hypot(X-x,Y-y)<r,np.where(X-x+Y-y<0,3,np.where(Y-y>r*.4,1,2)),SNOW)
    cell(a,6,3)
cells(small)
Image.fromarray(B).save(sys.argv[1]+'/mountain-bits.png',optimize=True)
