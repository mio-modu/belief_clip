/* ============================================================
   견본 — 나레이션 + 커서 타이핑 (손글씨가 아닌 컨셉)
   왼쪽: 글이 찍히고 커서가 따라간다 / 오른쪽: 사진이 흘러간다
   녹음이 아직 없으므로 timing:'auto' — 음악 길이에서 역산한다.
   ============================================================ */
window.LETTER = {
  title: '어떤 하루',
  mode: { stage:'column', surface:'type', ending:'montage', timing:'auto' },

  blocks: [
    { lines: ['사람은 누구나', '자기만의 속도로 자란다.'] },
    { lines: ['어떤 날은 한 뼘,', '어떤 날은 티도 안 나게.'] },
    { lines: ['그래도 자란다.', '분명히, 자란다.'] },
    { lines: ['오늘 이 자리까지', '걸어온 걸음들을', '하나하나 세어 본다.'] },
    { lines: ['고마운 얼굴들이', '그 걸음마다 있었다.'] },
  ],
  signature: '2026. 12.',

  look: {
    letterW: 980,
    lineHeight: 84, fontSize: 50, titleSize: 62, signSize: 40,
    ink: '#f4ece0',
    sheetW: 880, sheetH: 930, sheetX: 60, sheetY: 80,
    padX: 46, padY: 44, paraGap: 62, signGap: 90,
  },
  pace: { intro: 2.0, ending: 18 },

  voiceEnd: 52,
  duration: 70,

  photos: [
    'assets/p22.jpg','assets/p24.jpg','assets/p26.jpg','assets/p28.jpg',
    'assets/p30.jpg','assets/p31.jpg','assets/p33.jpg','assets/p34.jpg',
  ],
  photoAR: [0.75,0.75,0.75,0.75,0.75,0.75,0.75,0.75],
  ending: { lines: ['고맙습니다'], lineSize: 86, lineY: 846 },
};
