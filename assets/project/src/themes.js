const pink = {
  title: 'Pink Christmas',
  stem: 'Pink_Christmas',
  soundtrack: 'pink-christmas-score.wav',
  foliage: [0x423e36,0x6c6254,0x928570,0xbaab99,0xd0b4bc,0xe6c3ce,0xf9e8e9],
  ornaments: {
    mirror:0xebb0c3, mirrorMetalness:.94, mirrorRoughness:.135,
    satin:0xf7b6cd, satinSheen:0xffe0ea, frosted:0xf2afca,
    paper:[0xd3849d,0xf4b7cc,0xe7d6ba], paperSheen:0xffd3e3,
    glass:0xfffafc, glassTint:0xf4deeb,
    ribbon:0xf7b6cd, ribbonSheen:0xffe5ee, ribbonCenter:0xe997b9, ribbonEdge:0xffe6f0,
    ribbonGlow:0xef95b7, flower:0xf2a0bf, flowerSheen:0xffe4ed,
    petalBase:0xbe638c, petalTip:0xf9bed4, snowflake:0xffdce9,
  },
  particles: {
    nebula:[0xf676ab,0xffe2b3], assembly:[0xf49bbd,0xffe8ba],
    snow:[0xf3a1c0,0xffead2], ground:[0xbe7993,0xffe0b7],
  },
  set: {
    background:0x08070a, floor:0x77606b, reflection:0xffeef1, haze:0xb88a80,
    key:0xfff4ef, rim:0xe8edff, ambient:0xfff3f8, ambientGround:0x34323e,
  },
};

export const themes = {
  pink,
  classic: {
    title:'Classic Christmas',
    stem:'Classic_Christmas',
    soundtrack:'classic-christmas-score.wav',
    pacing:{macroEnd:8.82,flatCorner:10.75,returnToTree:14.06,wideHero:17.5},
    foliage:[0x122b22,0x1d4432,0x28533b,0x3d6648,0x4e7753,0x6d8861,0xa0a88b],
    ornaments: {
      mirror:0xc72c36, mirrorMetalness:.83, mirrorRoughness:.15,
      satin:0xb52430, satinSheen:0xf3827c, frosted:0xe0ae59,
      paper:[0xaf1f2d,0x27513b,0xf0dfbb], paperSheen:0xf5796d,
      glass:0xfffdfa, glassTint:0xf9ebd7,
      ribbon:0xd9ac59, ribbonSheen:0xffe6b8, ribbonCenter:0xbb8c3e, ribbonEdge:0xffe7ac,
      ribbonGlow:0xd6a857, flower:0xb92031, flowerSheen:0xee847d,
      petalBase:0x731420, petalTip:0xdb4046, snowflake:0xfff5ea,
    },
    particles: {
      nebula:[0xe47a59,0xffe0a1], extraTurn:.44,
      assembly:[0xf1b074,0xffe9bd],
      snow:[0xd8e6f1,0xffeed5], ground:[0xb68355,0xffdca3],
    },
    set: {
      background:0x080809, floor:0x746047, reflection:0xffeed3, haze:0xb58c63,
      key:0xfff3e9, rim:0xe1eff9, ambient:0xfaf2e6, ambientGround:0x303837,
    },
  },
};
