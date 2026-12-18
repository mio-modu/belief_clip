# belief_clip — 편지영상 작업 규칙

## 소리

### 두 곡을 이어 붙일 때
**앞곡은 페이드아웃, 뒷곡은 페이드인.** 크로스페이드로 겹치지 않는다.
사이에 0.5초쯤 숨을 둔다. (`src/build/mix.sh` 의 `FO` / `JGAP` / `FI`)

```bash
SRC2=뒷곡.mp3 SEGS2="184.190:15" BAR2=1.8400 MUSEND=215.90 \
  bash src/build/mix.sh 앞곡.mp3
```

### 한 곡 안에서 토막을 이을 때
마디 경계에서만 자르고, 1.2초쯤 겹쳐서(`acrossfade`) 박자가 끊기지 않게 한다.
`SEGS="시작초:마디수 …"` — 조용해야 할 대목엔 절, 차올라야 할 대목엔 후렴.

### 낭독과 음악
낭독이 나오는 동안 음악이 저절로 물러나게 한다(`sidechaincompress`).
음악 볼륨을 통으로 깎지 않는다.

## 그림

- 모든 화면 상태는 `renderAt(t)` 하나로 결정된다. CSS 전환(transition)을 쓰지 않는다.
  그래야 프레임을 여러 일꾼이 나눠 긁어도 결과가 같다.
- 전환은 **들어오는 숏과 물러나는 숏이 짝**이어야 한다.
  들어오는 쪽만 움직이고 나가는 쪽이 멈춰 있으면 영상이 아니라 슬라이드가 된다.
  (`ENTRIES[].exit` — defocus / drift / recede / smear / blowout / hold)
- 와이프는 `clip-path` 로 자르지 않는다. 칼자국이 남는다.
  `mask-image: linear-gradient(...)` 에 10% 번짐 띠를 둔다.
- 가로 사진을 세로 칸에 꽉 채우지 않는다. 가로 두 장은 위아래로 짝지어 붙이고,
  혼자 남은 가로 사진은 레터박스 + 자기 사진을 흐리게 깐 배경으로 받는다.
- 영상 토막을 프레임으로 긁을 때는 `seeked` 가 아니라
  `requestVideoFrameCallback` 을 기다린다. 안 그러면 검은 프레임이 섞인다.
  영상은 전부 키프레임으로 인코딩해 둔다(`-g 1 -sc_threshold 0`).

## 엔진

**`src/letter/` 하나만 쓴다.** `src/scene/`(멘토용)과 `src/birthday/`(생일용)는
합치기 전의 복사본이다. 새 영상은 설정만 새로 쓴다. 복사하지 않는다.

설정의 `mode` 네 축으로 갈라진다. 없으면 넣어 둔 재료를 보고 알아서 고른다.

| 축 | 값 |
|---|---|
| `stage` | `column` 오른쪽 사진 기둥 / `plate` 배경 그림판 |
| `surface` | `paper` 편지지+연필 손글씨 / `type` 커서 타이핑 |
| `ending` | `montage` 사진 몽타주 / `finale` 단체사진 / `fade` |
| `timing` | `voice` 녹음에 맞춤(블록에 at/end) / `auto` 음악 길이에서 역산 |

```bash
LETTER_CFG=이름 JOBS=6 bash make-bd.sh out/영상.mp4   # config/이름.config.js 를 읽는다
```
브라우저로 볼 때는 `src/letter/index.html?c=이름`.

파일은 역할대로 나뉘어 있다 — `core.js`(뼈대) / `stage-*.js` / `surface-*.js` /
`ending-*.js` / `fx-*.js` / `engine.js`(조립). 플레인 스크립트라 `file://` 에서
그냥 읽힌다. ES 모듈로 바꾸지 말 것 — `file://` 에서 막힌다.

**같은 이름의 `const` 를 두 파일에 두면 안 된다.** 전역이 하나다.
표면끼리는 `drawPaper` / `drawType` 처럼 이름을 달리 두고 `engine.js` 가 고른다.

## 사진을 그림으로

```bash
python3 -I src/build/illust.py src/letter/assets --style 수채 --arc 1.0:0.0
```
`--arc` 는 첫 장에서 끝 장으로 가며 그림의 세기를 기울인다. 오래된 사진은
그림으로, 최근 사진은 사진 그대로 — 영상이 흐르는 동안 그림이 사진이 된다.

**얼굴은 반드시 되살려 섞는다(`--face`).** 안 그러면 입매가 뭉개지고 눈이
검은 덩어리가 된다. 고전 필터의 한계이지 설정 문제가 아니다.
원본은 `orig/` 에 남는다.

## 지켜야 할 것

- 가족 사진, 음성, 받아쓴 내용, 내보낸 영상은 git 에 올리지 않는다(`.gitignore` 확인).
- 사진 고르기는 내 취향이 아니라 팀장님 판단이 우선이다.
