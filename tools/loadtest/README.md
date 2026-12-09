# 동시 접속 시뮬레이션 도구

실제 Supabase(운영 데이터·무료 한도)를 건드리지 않고, 내 PC에서 「많은 관객이 한꺼번에 쓰는 상황」을 재현하는 도구예요.

| 파일 | 하는 일 |
|---|---|
| `mock-supabase.js` | 모의 Supabase 서버. 앱이 쓰는 부분(목록·접수·RPC·파일 저장소·실시간 알림)만 흉내 내고, **무료 플랜 한도**(실시간 동시 연결 200, 초당 메시지 100 → 넘으면 모든 연결을 끊음)도 똑같이 적용. 저장소 html을 SB_URL만 바꿔서 `:8080`으로 제공 |
| `phones.js` | 가상 관객 폰 (실제 supabase-js 사용). mobile.html과 같은 순서로 접속·촬영(1~3분)·업로드·상태 확인 |
| `staff.js` | 실제 Chrome으로 검수 콘솔 + 외벽 화면을 띄우고 검수자를 자동으로 흉내. 15초마다 메모리·화면 상태 기록 |
| `feeder.js` | 외벽 장시간 점검용: 대기 메시지를 늘 N건으로 유지해 외벽을 최대 속도로 돌림 |
| `blobcheck.js` | 외벽을 돌리면서 `chrome://blob-internals`로 남아 있는 파일(Blob) 수 확인 |
| `sim6h.js` | 6시간 행사 수치 시뮬레이션 (1초 단위, 6시간을 20초 만에 계산) |

## 준비
```bash
cd tools/loadtest && npm i
mkdir -p media out
ffmpeg -f lavfi -i "testsrc2=size=720x1280:rate=30" -t 5 -c:v libvpx -b:v 900k -an media/v.webm          # 안드로이드 영상 (~0.6MB)
ffmpeg -f lavfi -i "testsrc2=size=720x1280:rate=30" -t 5 -c:v libx264 -b:v 2500k -pix_fmt yuv420p -an media/v_ios.mp4  # 아이폰 영상 (~1.5MB)
ffmpeg -f lavfi -i "testsrc2=size=720x1280" -vf "noise=alls=20:allf=t" -frames:v 1 -q:v 4 media/p.jpg   # 사진 (~0.34MB)
```
Playwright·Chrome 위치는 `PLAYWRIGHT`, `CHROME` 환경변수로 지정.

## 자정 몰림 15분 재현
```bash
LOG=out/mock.jsonl node mock-supabase.js ../.. &               # 모의 서버 (ENFORCE=0 이면 한도 끔)
node phones.js 15,20,25,34,34,34,34,34,34,34,34,30,25,20,15 out/phones.json &   # 분당 접수 수
REVIEWERS=2 REVIEW_SEC=3 MULTI=auto HOLD=10 node staff.js 20 out/staff.json
curl localhost:54321/__metrics                                 # 요청 수·데이터 사용량·실시간 끊김 횟수
```

## 6시간 수치
```bash
node sim6h.js
```
