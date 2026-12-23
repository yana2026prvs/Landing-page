"""Split the meadow picture into layers for js/meadow.js. Run from the repository root."""
import cv2,numpy as np,json
from PIL import Image
K=2880/2576
B={'A':(362,850,565,1012),'B':(1660,268,1846,422),'C':(638,390,792,518),'D':(2052,1030,2495,1382),'E':(1254,584,1356,672),'F':(488,1152,642,1270),'G':(1985,860,2142,968),'H':(2124,102,2234,188),
'I':(2158,574,2242,638),'J':(192,527,260,580),'K':(2330,296,2394,350),'L':(1113,284,1171,330)}
B={k:tuple(round(v*K) for v in b) for k,b in B.items()}
im=cv2.cvtColor(np.array(Image.open('assets/img/meadow.webp').convert('RGB')),cv2.COLOR_RGB2BGR);H,W=im.shape[:2]
AX={'A':((165,285),(235,205)),'B':((262,295),(200,208)),'C':((150,292),(240,233)),'D':((268,262),(213,172)),'E':((160,285),(212,215)),'F':((160,288),(240,200)),'G':((268,268),(200,200)),'H':((245,222),(200,150))}
hole=np.zeros((H,W),np.uint8);meta={}
for k,(a,b,c,d) in B.items():
    r=im[b:d,a:c];h,w=r.shape[:2];m=np.zeros((h,w),np.uint8)
    cv2.grabCut(r,m,(4,4,w-8,h-8),np.zeros((1,65)),np.zeros((1,65)),8,cv2.GC_INIT_WITH_RECT)
    m=((m==1)|(m==3)).astype(np.uint8);s=min(425/w,425/h)
    patch=None
    if k=='D':   # a daisy overlaps the lower right wing: cut it out and round the wing off again
        m=cv2.morphologyEx(m,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(33,33)))
        cv2.ellipse(m,(int(396/s),int(252/s)),(int(36/s),int(28/s)),-28,0,360,0,-1)
        part=m.copy();part[:int(150/s)]=0;part[:,:int(262/s)]=0
        hull=cv2.convexHull(cv2.findNonZero(part));fill=m.copy();cv2.fillConvexPoly(fill,hull,1);fill[:,:int(345/s)]=m[:,:int(345/s)]
        patch=fill&(1-m);m=fill
    full=m.copy()
    n,l,st,_=cv2.connectedComponentsWithStats(m);keep=(l==1+np.argmax(st[1:,4])).astype(np.uint8)
    if k=='D': full=keep
    g=hole[b:d,a:c];g|=cv2.dilate(full,np.ones((3,3)),iterations=9 if k=='D' else 5)
    if k in AX:
        if patch is not None: r=cv2.inpaint(r,cv2.dilate(patch,np.ones((3,3)),iterations=4)*255,9,cv2.INPAINT_TELEA)
        e=cv2.erode(keep,np.ones((3,3)),iterations=2 if k=='D' else 1)
        al=cv2.GaussianBlur(e.astype(np.float32)*255,(0,0),1.6 if k=='D' else .8)
        # bleed colour outwards so soft edges carry wing colour, not background
        col=cv2.inpaint(r,(1-e)*255,3,cv2.INPAINT_TELEA) if k!='D' else cv2.inpaint(r,((1-e)&cv2.dilate(e,np.ones((3,3)),iterations=6))*255,3,cv2.INPAINT_TELEA)
        Image.fromarray(np.dstack([col[...,::-1],al.astype(np.uint8)]),'RGBA').save(f'assets/img/meadow/bf-{k}.webp',quality=90,method=6)
        p,q=AX[k];meta[k]=dict(x=(a+c)/2/W,y=(b+d)/2/H,w=w/W,ar=w/h,ax=[p[0]/s/w,p[1]/s/h,q[0]/s/w,q[1]/s/h])
for b in [(1370,476,1420,506),(1682,556,1722,584),(1530,608,1570,638),(912,676,960,706),(2450,674,2500,704),(2500,746,2560,784),(606,750,666,792),(1322,796,1400,858),(1780,758,1856,822),(1036,678,1066,702)]:
    a0,b0,c0,d0=[int(v*K) for v in b];cv2.ellipse(hole,((a0+c0)//2,(b0+d0)//2),((c0-a0)//2,(d0-b0)//2),0,0,360,1,-1)
# ground: green-dominant, connected to the bottom
f=cv2.GaussianBlur(im,(0,0),1.2).astype(np.float32);bl,gr,rd=cv2.split(f)
g=((gr-bl)>12).astype(np.uint8);g[hole>0]=0
g=cv2.morphologyEx(g,cv2.MORPH_CLOSE,np.ones((25,25)))
for x in range(W):   # solid below the ridge
    ys=np.flatnonzero(g[int(.40*H):,x]); 
# ridge: highest y from which the column stays green for 40px
ridge=np.zeros(W)
for x in range(W):
    c=g[:,x];run=0
    for y in range(int(.40*H),H):
        run=run+1 if c[y] else 0
        if run>=40: ridge[x]=y-39;break
r0=cv2.medianBlur(ridge.astype(np.float32).reshape(1,-1),5).ravel()
sm=np.array([np.median(ridge[max(0,x-40):x+41]) for x in range(W)]);bad=np.abs(ridge-sm)>14;ridge[bad]=sm[bad]
yy=np.arange(H)[:,None];gm=np.clip((yy-ridge[None]+1.5)/3,0,1).astype(np.float32)
gm=cv2.GaussianBlur(gm,(0,0),1.3)
# flowers poking over the ridge belong to the ground: warm/bright details within 34px above
hp=np.abs(im.astype(np.float32)-cv2.medianBlur(im,31)).max(2)
band=((yy<ridge[None]+2)&(yy>ridge[None]-34))
fl=np.clip((hp-14)/18,0,1)*band*(hole==0);gm=np.maximum(gm,cv2.GaussianBlur(fl.astype(np.float32),(0,0),.8))
# ---- fill holes in grass from the best matching neighbour patch
plate=im.copy();gs=(gm>.5)
n,l,st,_=cv2.connectedComponentsWithStats(hole)
small=cv2.resize(im,None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA).astype(np.float32)
for i in range(1,n):
    x,y,w,h,_=st[i];m=(l==i)
    if gs[y+h//2:y+h,x:x+w].mean()<.5: continue
    p=14;x0,y0,x1,y1=max(0,x-p),max(0,y-p),min(W-1,x+w+p),min(H-1,y+h+p)
    ring=(cv2.dilate(m[y0:y1,x0:x1].astype(np.uint8),np.ones((3,3)),iterations=12)>0)&~m[y0:y1,x0:x1]
    best=None
    for dy in range(-260,261,13):
        for dx in range(-800,801,20):
            a,b,c,d=x0+dx,y0+dy,x1+dx,y1+dy
            if a<0 or b<0 or c>=W or d>=H or hole[b:d,a:c].any() or not gs[b:d,a:c].all(): continue
            e=((im[b:d,a:c].astype(np.float32)-im[y0:y1,x0:x1])[ring]**2).mean()+.6*im[b:d,a:c][m[y0:y1,x0:x1]].astype(np.float32).var(0).mean()+dy*dy*.03+dx*dx*.0005
            if best is None or e<best[0]: best=(e,dx,dy)
    print('hole',i,(x,y,w,h),best)
    if best is None: continue
    _,dx,dy=best;src=im[y0+dy:y1+dy,x0+dx:x1+dx]
    plate=cv2.seamlessClone(src,plate,(m[y0:y1,x0:x1]*255).astype(np.uint8),tuple(int(v) for v in ((x+w/2),(y+h/2))),cv2.NORMAL_CLONE) if x>1 and x+w<W-1 else plate
    hole[m]=0
plate=cv2.inpaint(plate,(hole*255).astype(np.uint8),7,cv2.INPAINT_TELEA)
# ---- sky model
F=plate.astype(np.float32)[...,::-1]/255;yy,xx=np.mgrid[0:H,0:W].astype(np.float32);u=xx/W;v=yy/H
sky=gm<.02;sat=F[...,2]-F[...,0]
def basis(u,v): return np.stack([np.ones_like(u),u,v,u*u,u*v,v*v,v*v*v,u*v*v],-1)
sel=sky&(sat>.44);idx=np.flatnonzero(sel)[::37];Bm=basis(u.ravel()[idx],v.ravel()[idx]);Y=F.reshape(-1,3)[idx]
wt=np.ones(len(idx))
for _ in range(12):
    co=np.linalg.lstsq(Bm*wt[:,None],Y*wt[:,None],rcond=None)[0];res=(Y-Bm@co)[:,0]
    wt=np.where(res>0,np.exp(-(res/.03)**2),1.)
S=np.clip(basis(u,v)@co,0,1).astype(np.float32);print('coef',co.T.round(5).tolist())
CR=.93;a=np.clip((F[...,0]-S[...,0])/(CR-S[...,0]),0,1);a=np.clip((a-.03)/.97,0,1)
col=np.where(a[...,None]>.04,(F-(1-a[...,None])*S)/np.maximum(a[...,None],.04),1.);col=np.clip(col,0,1)
# continue clouds below the ridge
bad=(gm>.01);bad=cv2.dilate(bad.astype(np.uint8),np.ones((3,3)),iterations=3)>0
sc=.25;ss=lambda z:cv2.resize(z,None,fx=sc,fy=sc,interpolation=cv2.INTER_AREA)
CA=ss(np.dstack([col,a]).astype(np.float32));bd=cv2.resize(bad.astype(np.float32),None,fx=sc,fy=sc)>.001
for x in range(CA.shape[1]):
    ys=np.flatnonzero(bd[:,x])
    if len(ys): CA[ys[0]:,x]=CA[max(0,ys[0]-1),x]
bl=cv2.GaussianBlur(CA,(0,0),9);w8=cv2.GaussianBlur(bd.astype(np.float32),(0,0),2)[...,None]*bd[...,None];CA=CA*(1-w8)+bl*w8
big=cv2.resize(CA,(1440,806),interpolation=cv2.INTER_CUBIC);hi=cv2.resize(np.dstack([col,a]).astype(np.float32),(1440,806),interpolation=cv2.INTER_AREA)
b2=cv2.resize(bad.astype(np.float32),(1440,806))[...,None];CL=np.clip(hi*(1-b2)+big*b2,0,1)
Image.fromarray((CL[...,:3]*255).astype(np.uint8)).save('assets/img/meadow/clouds.webp',quality=84,method=6)
mk=np.vstack([CL[...,3],cv2.resize(gm,(1440,806),interpolation=cv2.INTER_AREA)]);Image.fromarray((mk*255).astype(np.uint8)).convert('RGB').save('assets/img/meadow/masks.webp',quality=88,method=6)
# ground colours bled over the ridge
G=plate.copy()
for x in range(W):
    r=int(ridge[x])+5;keep=gm[:r,x]>.12;c=G[:r,x].copy();c[~keep]=G[min(H-1,r),x];G[:r,x]=c
Image.fromarray(G[...,::-1]).save('assets/img/meadow/ground.webp',quality=80,method=6)
