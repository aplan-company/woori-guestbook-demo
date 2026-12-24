# 원본 소스
- relay.js: 중간지점 공통 코드 → 각 HTML의 `/*RELAY*/` 자리에 삽입
- lantern.js: 풍등 그래픽(WebGL) → mobile/game.html의 `/*LANTERN*/` 자리에 삽입. 그림 재료는 `assets/lantern/`
- 빌드: 저장소 루트에서 `python3 _src/build_repo.py` → 루트의 mobile/console/game.html 갱신
