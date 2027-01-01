# Step 2, in the same folder (needs pillow, numpy, scipy, scikit-image). M says which closed areas, largest first, get which colour.
# Bakes the transforms, rounds the numbers and adds the traced colour areas: classes t top, u second colour, s skin, h hair, w white.
import re,json,numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as N
from skimage import measure
M={'b_StripedShirt':{'s':[3,4,7]},'b_Coffee':{'s':[1,3],'u':[2]},'b_Explaining':{'s':[0,1,6]},'b_ShirtCoat':{'s':[2],'u':list(range(3,16))},'b_Hoodie':{},'b_Device':{'s':[2,3,5,6],'u':[4]},'b_BlazerBlackTee':{'s':[3]},'b_FurJacket':{'w':[1,2,3],'u':[0]},'b_Sweater':{'s':[2,3,9,13]},'b_Shirt':{'s':[1]},
 'h_GrayBun_Smile':{'h':[0,2]},'h_GrayBun_Calm':{'h':[0,2]},'h_ShortVolumed_Smile':{},'h_ShortVolumed_Calm':{},'h_ShortVolumed_Tired':{}}
Z=1100/365
NECK={'b_Hoodie':[(160,185),(224,185),(224,212),(197,254),(160,214)],'b_FurJacket':[(160,180),(212,180),(210,200),(212,238),(205,258),(172,256),(182,222),(154,214)]}
def paths(svg):
    st=[(0,0)];out=[]
    for m in re.finditer(r'<(/?)(g|path)\b([^>]*)>',svg):
        t=re.search(r'translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)',m[3]);d=(float(t[1]),float(t[2])) if t else (0,0)
        if m[2]=='g':
            if m[1]:st.pop()
            else:st.append((st[-1][0]+d[0],st[-1][1]+d[1]))
        elif not m[1]:out.append(('#fffffe' in m[3],re.search(r' d="([^"]*)"',m[3])[1],st[-1][0]+d[0],st[-1][1]+d[1],m[3]))
    return out
def bake(d,x,y):
    o=[];
    for c,a in re.findall(r'([A-Za-z])([^A-Za-z]*)',d):
        assert c in 'MLCHVZQ',c
        n=[float(v) for v in re.findall(r'-?\d*\.?\d+(?:e-?\d+)?',a)]
        n=[v+(x if c=='H' else y if c=='V' else (x,y)[i%2]) for i,v in enumerate(n)]
        o.append(c+' '.join(str(round(v)) for v in n).replace(' -','-'))
    return ''.join(o)
def trace(m):
    m=N.binary_dilation(m,iterations=5);r=''
    for c in measure.find_contours(np.pad(m,1).astype(float),.5):
        if len(c)<25:continue
        q=measure.approximate_polygon(c,1.4);r+='M'+' '.join(f'{round(x-101)} {round(y-101)}' for y,x in q[:-1]).replace(' -','-')+'Z'
    return r
R={}
for n,mp in M.items():
    ps=paths(open(f'px/{n}.svg').read());b=''.join(bake(d,x,y) for f,d,x,y,_ in ps if f);k=''.join(bake(d,x,y) for f,d,x,y,_ in ps if not f and not 0)
    ink=np.array(Image.open(f'px/{n}.ink.png').convert('L'))<128;al=np.array(Image.open(f'px/{n}.all.png').convert('L'))<128
    lab,c=N.label(al&~ink);sz=N.sum(np.ones_like(lab),lab,range(1,c+1));o=[i+1 for i in np.argsort(-sz) if sz[i]>150]
    P={c:np.isin(lab,[o[i] for i in v if i<len(o)]) for c,v in mp.items()}
    if n in NECK:
        im=Image.new('1',(1200,1400));ImageDraw.Draw(im).polygon([(x*Z,(y-20)*Z) for x,y in NECK[n]],fill=1);P['s']=np.array(im)&al
    R[n]=[b,k,{c:trace(v) for c,v in P.items()}]
    print(n,len(b),len(k),{c:len(v) for c,v in R[n][2].items()})
json.dump(R,open('people.json','w'),separators=(',',':'));print(len(json.dumps(R)))
