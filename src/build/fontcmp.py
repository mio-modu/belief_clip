from PIL import Image, ImageDraw, ImageFont
F='/tmp/claude-0/s/638982585425/scratchpad/fonts'
S='나무가 자라는 시기에는 비바람을 견디게 해 줄 단단한 지주목이 필요합니다.'
S2='온 마음을 다해, 빌리프 올림'
names=[('NanumPenScript.ttf',46),('Gaegu.ttf',40),('NanumBrushScript.ttf',52),
       ('SingleDay.ttf',42),('GowunBatang.ttf',34),('NanumMyeongjo.ttf',34)]
W,H=1500,len(names)*130+30
im=Image.new('RGB',(W,H),(250,247,240)); d=ImageDraw.Draw(im)
y=20
for n,sz in names:
    f=ImageFont.truetype(f'{F}/{n}',sz)
    fs=ImageFont.truetype(f'{F}/{n}',int(sz*0.72))
    d.text((24,y),n.replace('.ttf',''),font=ImageFont.load_default(),fill=(170,140,110))
    d.text((24,y+18),S,font=f,fill=(58,50,44))
    d.text((24,y+18+sz+14),S2,font=fs,fill=(58,50,44))
    y+=130
im.save('/tmp/claude-0/s/638982585425/scratchpad/fontcmp.png'); print('ok')
