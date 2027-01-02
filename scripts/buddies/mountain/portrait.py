"""The mountain's round picture (public/avatars/buddy-mountain.png): his snowy peak and stream with the sun and clouds
behind him, redrawn small so the pixels are as big as the ones in Dougy's and Sheila's pictures."""
import os,sys
HERE=os.path.dirname(os.path.abspath(__file__));__file__=os.path.join(HERE,'draw_mountain.py');exec(open(__file__).read())
R=30
SKY=[rgb(c) for c in('cdb8ea','e6d6f5','fbe3ef')]  # lilac down to pink
def small(p,amp=.1):return poly(p,amp)[:2*R,:2*R]
def portrait():
    y,x=np.mgrid[0:2*R,0:2*R]+.5;d=np.hypot(x-R,y-R);b=np.zeros((H,W,4),np.uint8);s=b[:2*R,:2*R]
    s[...,3]=255;s[...,:3]=np.array(SKY,np.uint8)[np.clip((y+x*.2)//15,0,2).astype(int)]
    sun(b,31,15,8);cloud(b,13,21,.62);cloud(b,50,25,.55)
    body=small([(29,13),(33,18),(36,20),(39,26),(43,29),(47,36),(52,41),(56,48),(62,54),(62,62),(-3,62),(-3,55),(4,48),(9,42),(13,38),(16,32),(21,26),(24,19)])
    lev=np.full(body.shape,2)
    for t,p in((1,[(29,13),(24,19),(21,26),(26,30),(23,40),(18,50),(15,62),(28,62),(27,46),(30,34),(27,24)]),
               (3,[(29,13),(33,18),(36,20),(39,26),(37,36),(41,46),(44,62),(34,62),(31,46),(30,34),(28,24)]),
               (3,[(21,26),(16,32),(13,38),(6,50),(2,62),(9,62),(15,50),(20,38),(24,30)]),
               (1,[(-3,55),(4,48),(9,42),(13,38),(8,47),(2,56),(-3,62)]),
               (1,[(39,28),(42,38),(47,50),(51,62),(43,62),(40,48),(37,36)]),
               (3,[(43,30),(47,37),(52,43),(57,52),(59,62),(54,62),(49,50),(44,40)]),
               (0,[(18,41),(20,42),(16,50),(14,50)]),(0,[(47,43),(49,44),(52,51),(50,50)])):lev[small(p)]=t
    def fill(m,ra,l):s[m,:3]=np.array(ra,np.uint8)[l[m]]
    fill(body,ROCK,lev)
    snow=small([(29,13),(33,18),(36,20),(39,26),(43,29),(47,36),(50,41),(45,37),(43,40),(40,34),(38,40),(35,33),(33,38),(30,31),(28,35),(26,29),(23,32),(21,29),(17,33),(21,26),(24,19)])&body
    l=np.where(x>28.5+(y-13)*.06,3,1);l[(x>25)&(x<28)&(y>17)&(y<27)&(l==1)]=2;fill(snow,CAP,l)
    D,A,S,L=near([(42,30),(37,35),(33,38),(29,43),(31,49),(29,55),(30,63)]);D,A,S=(v[:2*R,:2*R] for v in(D,A,S));wd=1.7+1.6*A/L
    w=(D<wd)&body;bank=(D>=wd)&(D<wd+.9)&body;l=np.where((A+S)%8<3,3,np.where(S>1,1,2));l[bank]=0;fill(w|bank,WAT,l)
    for gx,gy in((21,54),(47,54)):
        g=(np.hypot((x-gx)/4.5,(y-gy)/2)<1)&body;fill(g,GR,np.where(y<gy-.6,2,np.where(y<gy+.8,1,0)))
    full=np.zeros((H,W),bool);full[:2*R,:2*R]=body;edge=(grow(full)&~full)[:2*R,:2*R];s[edge,:3]=INK
    s[d>R-1.7,:3]=INK;s[...,3]=(d<=R)*255
    return Image.fromarray(s.copy()).resize((480,480),0)
if __name__=='__main__':portrait().save(sys.argv[1],optimize=True)
