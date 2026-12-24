import os
here=os.path.dirname(os.path.abspath(__file__)); root=os.path.dirname(here)
import datetime
R=open(os.path.join(here,'relay.js')).read()
L=open(os.path.join(here,'lantern.js')).read()  # 풍등 그래픽 엔진 (모바일·외벽)
BUILD=(datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9)))).strftime('%m%d-%H%M')  # 화면 구석 버전 표시 (한국 시간 빌드 시각)
for f in ['mobile.html','console.html','game.html']:
    s=open(os.path.join(here,f)).read().replace('/*RELAY*/', R).replace('/*LANTERN*/', L).replace('__BUILD__', BUILD)
    open(os.path.join(root,f),'w').write(s)
print('built')
