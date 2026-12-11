# Cuts the generated sheets into parts: python3 cut.py. Writes parts/<sheet>_<n>.png (quarter size) and parts.json.
import json, sys
from PIL import Image
import numpy as np
U='/root/.claude/uploads/26d9ca3e-a1eb-5ad1-a047-d8dd333a9e07/'
SHEETS={'front':'6f0c7dc2-image.png','back':'d8d7c4fc-image.png','gear':'a9283853-image.png'}
NAMES={'front':['head','torso','hips','uarm_n','farm_n','hand_n','uarm_f','farm_f','hand_f','thigh_n','shin_n','foot_n','thigh_f','shin_f','foot_f'],
       'gear':['knife','sword','shield','shield_in','staff','hood','cloak','chest','fist_n','fist_f']}
NAMES['back']=NAMES['front']
K=4; out={}
for sh,f in SHEETS.items():
    im=Image.open(U+f).convert('RGBA'); a=np.array(im).astype(np.float32)
    al=a[...,3]>128; s=8; h,w=al.shape
    small=al.reshape(h//s,s,w//s,s).any(axis=(1,3)); lab=np.zeros(small.shape,int); n=0; boxes=[]
    for y in range(small.shape[0]):
        for x in range(small.shape[1]):
            if small[y,x] and not lab[y,x]:
                n+=1; st=[(y,x)]; ys=[];xs=[]
                while st:
                    i,j=st.pop()
                    if i<0 or j<0 or i>=small.shape[0] or j>=small.shape[1] or not small[i,j] or lab[i,j]: continue
                    lab[i,j]=n; ys.append(i); xs.append(j); st+=[(i+1,j),(i-1,j),(i,j+1),(i,j-1)]
                if len(ys)>20: boxes.append((n,min(xs)*s,min(ys)*s,(max(xs)+1)*s,(max(ys)+1)*s))
    # grid order: rows by centre y (clustered), then x
    boxes.sort(key=lambda b:(b[2]+b[4])/2); rows=[]
    for b in boxes:
        cy=(b[2]+b[4])/2
        if rows and abs(cy-rows[-1][0])<140: rows[-1][1].append(b)
        else: rows.append([cy,[b]])
    order=[b for r in rows for b in sorted(r[1],key=lambda b:b[1])]
    assert len(order)==len(NAMES[sh]),(sh,len(order))
    big=np.kron(lab,np.ones((s,s),int))
    for name,(n,x0,y0,x1,y1) in zip(NAMES[sh],order):
        x0=max(0,x0-8);y0=max(0,y0-8);x1=min(w,x1+8);y1=min(h,y1+8)
        c=a[y0:y1,x0:x1].copy(); m=(big[y0:y1,x0:x1]==n)
        # keep only this part (dilated a little for soft edges)
        mm=m.copy()
        for d in range(6):
            p=np.pad(mm,1); mm=p[1:-1,1:-1]|p[:-2,1:-1]|p[2:,1:-1]|p[1:-1,:-2]|p[1:-1,2:]
        c[...,3]*=mm
        c[...,:3]*=c[...,3:4]/255.0
        pw,ph=(x1-x0)//K,(y1-y0)//K
        r=Image.fromarray(c.astype(np.uint8),'RGBA').resize((pw,ph),Image.BOX)  # premultiplied
        ra=np.array(r).astype(np.float32); al2=np.maximum(ra[...,3:4],1); ra[...,:3]=np.clip(ra[...,:3]*255/al2,0,255)
        Image.fromarray(ra.astype(np.uint8),'RGBA').save(f'parts/{sh}_{name}.png')
        out[f'{sh}_{name}']={'w':pw,'h':ph}
json.dump(out,open('parts.json','w'),indent=0)
print(out)
