import sys,glob
from PIL import Image
files=sorted(glob.glob(sys.argv[1])); out=sys.argv[2]; cols=int(sys.argv[3]) if len(sys.argv)>3 else 3; W=int(sys.argv[4]) if len(sys.argv)>4 else 640
ims=[Image.open(f).convert('RGB') for f in files]
h=int(W*ims[0].height/ims[0].width); rows=(len(ims)+cols-1)//cols; g=8
sheet=Image.new('RGB',(cols*W+(cols+1)*g,rows*h+(rows+1)*g),(40,40,40))
for i,im in enumerate(ims):
    sheet.paste(im.resize((W,h)),(g+(i%cols)*(W+g),g+(i//cols)*(h+g)))
sheet.save(out,quality=88); print(out,sheet.size)
