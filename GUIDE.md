# 편지 영상 만들기 — 사용 설명서

손으로 편지를 써 내려가는 영상을 만드는 도구입니다.
**글·배경·음악만 바꾸면** 나머지(페이지 나누기, 글씨 쓰는 속도, 장 넘기는 타이밍,
엔딩까지)는 전부 자동으로 맞춰집니다.

---

## 0. 한 번만 해 두는 준비

터미널에서 이 폴더로 들어간 뒤:

```bash
npm install playwright && npx playwright install chromium
```

```bash
python3 -m pip install pillow numpy
```

`ffmpeg` 도 필요합니다. (맥: `brew install ffmpeg` / 우분투: `sudo apt install ffmpeg`)

---

## 1. 글만 바꾸기 — 가장 많이 쓰는 경우

`config/letter.config.js` 파일 하나만 엽니다.

```js
  title: '우리의 멘토님들께',          // 제목

  paragraphs: [
    [ '첫 문단의 첫 문장입니다.',
      '첫 문단의 둘째 문장입니다.' ],   // ← 문단 하나 = 대괄호 한 묶음

    [ '둘째 문단입니다.' ],
  ],

  closing  : '주님의 사랑으로 마음을 전합니다.',
  signature: '온 마음을 다해, 빌리프 올림',
```

* **문장 단위로 줄을 나눠 적어 주세요.** 한 줄에 몰아 쓰면 연필이 쉬지 않고 달립니다.
  마침표에서 손이 멈추고 쉼표에서 살짝 늦춰지는 건 자동입니다.
* 페이지는 **알아서 나뉩니다.** 글이 늘면 페이지가 늘고, 전체 시간은 음악 길이에 맞춰
  다시 배분됩니다.

고쳤으면:

```bash
node src/scene/probe.js
```

이렇게 나오면 정상입니다.

```
페이지  줄   글자  높이/여유   넘침   쓰는구간(초)        초당글자
  1    11    168    936/ 980    OK         6 ~  54.75    3.45
```

* `넘침!` 이 뜨면 → 문장을 줄이거나 `look.fontSize` 를 45 → 42 로 낮춥니다.
* `초당글자` 가 **8 이 넘으면** 너무 빨라 보입니다 → 글을 줄이거나 음악을 길게 씁니다.
  (편안한 범위는 **3 ~ 6** 입니다)

그다음:

```bash
bash make.sh out/우리편지.mp4
```

---

## 2. 배경 그림 바꾸기

페이지 수만큼 그림을 준비하면 한 장마다 다른 배경이 깔립니다.
밝은 자연·햇살·수채화 느낌이 가장 잘 어울립니다.

```bash
python3 -I src/build/scenes.py ~/내그림폴더
```

폴더 안의 그림을 **이름순**으로 `sc1.jpg, sc2.jpg …` 로 만들어 줍니다.
순서를 직접 정하려면:

```bash
python3 -I src/build/scenes.py ~/내그림폴더 나무.jpg 햇살.jpg 들판.jpg 바다.jpg
```

그리고 `config/letter.config.js` 의 `scenes` 를 개수에 맞춰 줍니다.

```js
  scenes: ['assets/sc1.jpg', 'assets/sc2.jpg', 'assets/sc3.jpg', 'assets/sc4.jpg'],
```

> 그림이 페이지보다 적으면 마지막 그림을 계속 씁니다. 한 장만 넣어도 됩니다.

**AI 로 배경을 만들 때 쓰는 프롬프트 예시**

```
soft watercolor painting, early morning sunlight through leaves,
warm ivory and honey tones, lots of empty space in the centre,
no people, no text, gentle paper grain, 16:9
```

가운데를 비워 달라고 꼭 적어 주세요. 그 자리에 편지지가 올라갑니다.

---

## 3. 음악 바꾸기

```bash
bash src/build/audio.sh ~/음악.mp3
```

소리 크기를 고르게 맞추고, 앞 2.4초 페이드인·끝 4.8초 페이드아웃까지 해서
`src/scene/assets/bgm.m4a` 로 저장합니다. 마지막에 이런 줄이 나옵니다.

```
config/letter.config.js 에 이렇게 적으세요:  duration: 157.397,
```

**이 숫자를 설정 파일의 `duration` 에 그대로 옮겨 적어야 합니다.**
(영상 길이 = 음악 길이. 이게 어긋나면 끝이 잘리거나 남습니다)

앞뒤를 잘라 쓰려면 시작·끝 초를 덧붙입니다.

```bash
bash src/build/audio.sh ~/음악.mp3 14.06 251.2
```

### 음악을 중간에서 줄이고 싶을 때

길이를 많이 줄이려면 중간을 들어내야 하는데, **박자에 맞춰 잘라야** 이음새가
안 들립니다.

```bash
python3 -I src/build/tempo.py ~/음악.mp3
```

BPM 과 첫 박의 위치를 알려줍니다. 예를 들어 69.84 BPM 이면 4/4 한 마디는
`60 ÷ 69.84 × 4 = 3.436초` 입니다. 첫 박이 0.313초라면 잘라도 되는 지점은
`0.313 + 3.436 × (마디 수)` 가 됩니다. **그 지점끼리만** 이어 붙이세요.

---

## 4. 속도와 길이 조절

`config/letter.config.js` 의 `pace` 입니다.

```js
  pace: {
    intro : 6.0,    // 편지지가 떠오르고 첫 글자가 써지기까지
    turn  : 5.0,    // 한 장 넘기는 시간
    ending: 14.4,   // 연필이 떠난 뒤 하트 → 금모래 → 암전까지
    pageWeights: [1.42, 1.00, 0.86, 0.80],   // 페이지별 가감 (클수록 천천히)
  },
```

`pageWeights` 는 **페이지 수와 개수를 맞춰야** 합니다. 지우면 글자 수에 비례해
자동으로 나눕니다. 앞쪽을 여유 있게 두면 도입이 차분해집니다.

페이지를 손으로 나누고 싶으면:

```js
  pageBreaks: [3, 5, 6],   // 블록 3번·5번·6번 앞에서 장을 넘긴다
```

블록 번호는 **제목(0번) → 문단들 → 맺음말 → 서명** 순서입니다.
`null` 로 두면 편지지 높이에 맞춰 자동으로 나눕니다.

---

## 5. 글씨 크기·색

```js
  look: {
    // ── 글자 ──
    lineHeight: 100,       // 줄 간격. 편지지의 줄도 같이 움직입니다
    fontSize  : 68,        // 본문
    titleSize : 84,
    signSize  : 92,
    ink       : '#231c11', // 더 진하게: '#1a140b'

    // ── 편지지 ── (1920x1080 화면 기준)
    sheetW: 1700, sheetH: 1012,
    sheetX:  110, sheetY:   34,
    padX  :   66, padY  :   40,   // 편지지 안쪽 여백

    // ── 간격 ──
    paraGap: 56,           // 문단 사이
    signGap: 120,          // 서명 위
    penScale: 0.98,        // 연필 크기
  },
```

줄 간격을 바꾸면 **인쇄된 줄도 함께** 바뀌므로 글씨가 줄에서 벗어나지 않습니다.

### 글씨를 더 크게 하고 싶을 때

영상은 멀리서 보게 되므로 글씨는 큰 편이 낫습니다. 키우는 순서:

1. `fontSize` 를 올리고, `lineHeight` 를 그 **1.45배쯤**으로 맞춥니다
   (글자보다 줄 간격을 덜 키워야 한 장에 더 들어갑니다)
2. `titleSize` ≈ 본문×1.25, `signSize` ≈ 본문×1.35
3. 그래도 넘치면 `sheetW/H` 를 키우고 `padX/padY`, `paraGap` 을 줄입니다
4. `penScale` 도 같이 올립니다 (글씨가 커지면 연필도 커져야 어울립니다)
5. `node src/scene/probe.js` 로 `넘침!` 이 없는지 확인

> 편지지를 키우면 그만큼 배경이 덜 보입니다. 배경을 살리고 싶으면
> 편지지를 줄이는 대신 글을 나눠 페이지를 늘리세요.

---

## 6. 편지지 질감

```bash
python3 -I src/build/paper.py
```

> `sheetW/H` 를 바꿨다면 `src/build/paper.py` 위쪽의 `W, H` 도 같은 값으로
> 맞춘 뒤 다시 돌리세요.

`src/build/paper.py` 위쪽 세 숫자만 만지면 됩니다.

```python
TOOTH   = 0.80   # 종이 올의 세기  (0.4 잔잔 ~ 1.4 거칠게)
MOTTLE  = 0.70   # 펄프가 뭉친 구름무늬
DECKLE  = 3.4    # 가장자리가 찢긴 정도 (0 이면 반듯한 직선)
```

---

## 7. 엔딩

```js
  ending: { kind: 'heart' },   // 금색 하트가 모였다 금모래로 흩날림
  // ending: { kind: 'fade' }, // 하트 없이 빛만 머금고 암전
```

---

## 8. 미리보기

전체를 다 그리지 않고 몇 장면만 확인할 때:

```bash
node src/scene/shot.js 8 40 95 146
```

초 단위로 적으면 `preview/` 폴더에 png 로 나옵니다.

---

## 자주 생기는 문제

| 증상 | 원인과 해결 |
|---|---|
| 글씨가 편지지 밖으로 넘침 | `probe.js` 가 `넘침!` 표시. `lineHeight`·`paraGap` 을 줄이거나 `sheetW/H` 를 키웁니다 |
| 글씨가 너무 빨리 써짐 | `초당글자`가 8 이상. 글을 줄이거나 음악을 길게 합니다 |
| 끝이 잘림 / 음악이 남음 | `duration` 이 음악 길이와 다릅니다. `audio.sh` 가 알려준 숫자를 그대로 넣으세요 |
| 편지지가 통째로 안 보임 | 찢긴 가장자리 마스크가 깨진 경우. `python3 -I src/build/paper.py` 를 다시 돌립니다 |
| 글씨가 배경에 묻힘 | `ink` 를 `'#1a140b'` 로 진하게, 또는 `scenes.py` 의 `BRIGHT` 를 1.06 으로 |
| 렌더가 너무 느림 | `JOBS=6 bash make.sh` 로 일꾼 수를 늘립니다 (CPU 코어 수까지) |

---

## 폴더 구조

```
config/letter.config.js   ← 거의 여기만 고칩니다
make.sh                   ← 영상 만들기 (한 줄)
src/scene/
  index.html              화면 구성과 꾸밈
  engine.js               시간 t 를 넣으면 그 순간의 화면을 그리는 엔진
  render.js  shot.js  probe.js
  assets/                 배경·글꼴·종이질감·음악
src/build/
  scenes.py   배경 그림 다듬기
  audio.sh    음악 다듬기
  tempo.py    BPM·박자 찾기
  paper.py    편지지 질감 만들기
```
