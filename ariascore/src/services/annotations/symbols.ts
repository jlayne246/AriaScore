// SMuFL glyph names and code points from W3C glyphnames.json. Rendered with Bravura.
export const symbolGroups = [
  {
    "group": "Accidentals",
    "symbols": [
      {
        "id": "accidentalSharp",
        "label": "Sharp",
        "character": ""
      },
      {
        "id": "accidentalFlat",
        "label": "Flat",
        "character": ""
      },
      {
        "id": "accidentalNatural",
        "label": "Natural",
        "character": ""
      },
      {
        "id": "accidentalDoubleSharp",
        "label": "Double sharp",
        "character": ""
      },
      {
        "id": "accidentalDoubleFlat",
        "label": "Double flat",
        "character": ""
      }
    ]
  },
  {
    "group": "Dynamics",
    "symbols": [
      {
        "id": "dynamicPP",
        "label": "pp",
        "character": ""
      },
      {
        "id": "dynamicPiano",
        "label": "Piano",
        "character": ""
      },
      {
        "id": "dynamicMP",
        "label": "mp",
        "character": ""
      },
      {
        "id": "dynamicMF",
        "label": "mf",
        "character": ""
      },
      {
        "id": "dynamicForte",
        "label": "Forte",
        "character": ""
      },
      {
        "id": "dynamicFF",
        "label": "ff",
        "character": ""
      },
      {
        "id": "dynamicSforzando",
        "label": "Sforzando",
        "character": ""
      },
      {
        "id": "dynamicFortePiano",
        "label": "Forte-piano",
        "character": ""
      }
    ]
  },
  {
    "group": "Articulation",
    "symbols": [
      {
        "id": "articAccentAbove",
        "label": "Accent above",
        "character": ""
      },
      {
        "id": "articStaccatoAbove",
        "label": "Staccato above",
        "character": ""
      },
      {
        "id": "articTenutoAbove",
        "label": "Tenuto above",
        "character": ""
      },
      {
        "id": "articMarcatoAbove",
        "label": "Marcato above",
        "character": ""
      },
      {
        "id": "articStaccatissimoAbove",
        "label": "Staccatissimo above",
        "character": ""
      },
      {
        "id": "fermataAbove",
        "label": "Fermata above",
        "character": ""
      }
    ]
  },
  {
    "group": "Navigation",
    "symbols": [
      {
        "id": "segno",
        "label": "Segno",
        "character": ""
      },
      {
        "id": "coda",
        "label": "Coda",
        "character": ""
      },
      {
        "id": "repeatLeft",
        "label": "Left (start) repeat sign",
        "character": ""
      },
      {
        "id": "repeatRight",
        "label": "Right (end) repeat sign",
        "character": ""
      },
      {
        "id": "dalSegno",
        "label": "Dal segno",
        "character": ""
      },
      {
        "id": "daCapo",
        "label": "Da capo",
        "character": ""
      }
    ]
  },
  {
    "group": "Fingering",
    "symbols": [
      {
        "id": "fingering0",
        "label": "Fingering 0 (open string)",
        "character": ""
      },
      {
        "id": "fingering1",
        "label": "Fingering 1 (thumb)",
        "character": ""
      },
      {
        "id": "fingering2",
        "label": "Fingering 2 (index finger)",
        "character": ""
      },
      {
        "id": "fingering3",
        "label": "Fingering 3 (middle finger)",
        "character": ""
      },
      {
        "id": "fingering4",
        "label": "Fingering 4 (ring finger)",
        "character": ""
      },
      {
        "id": "fingering5",
        "label": "Fingering 5 (little finger)",
        "character": ""
      }
    ]
  },
  {
    "group": "Organ pedalling",
    "symbols": [
      {
        "id": "keyboardPedalToe1",
        "label": "Pedal toe 1",
        "character": ""
      },
      {
        "id": "keyboardPedalHeel1",
        "label": "Pedal heel 1",
        "character": ""
      },
      {
        "id": "keyboardPedalToe2",
        "label": "Pedal toe 2",
        "character": ""
      },
      {
        "id": "keyboardPedalHeel2",
        "label": "Pedal heel 2",
        "character": ""
      }
    ]
  },
  {
    "group": "Bowing and breath",
    "symbols": [
      {
        "id": "stringsDownBow",
        "label": "Down bow",
        "character": ""
      },
      {
        "id": "stringsUpBow",
        "label": "Up bow",
        "character": ""
      },
      {
        "id": "breathMarkComma",
        "label": "Breath mark (comma)",
        "character": ""
      },
      {
        "id": "breathMarkTick",
        "label": "Breath mark (tick-like)",
        "character": ""
      },
      {
        "id": "caesura",
        "label": "Caesura",
        "character": ""
      }
    ]
  },
  {
    "group": "Clefs and notation",
    "symbols": [
      {
        "id": "gClef",
        "label": "G clef",
        "character": ""
      },
      {
        "id": "fClef",
        "label": "F clef",
        "character": ""
      },
      {
        "id": "cClef",
        "label": "C clef",
        "character": ""
      },
      {
        "id": "ornamentTrill",
        "label": "Trill",
        "character": ""
      },
      {
        "id": "ornamentTurn",
        "label": "Turn",
        "character": ""
      }
    ]
  }
];

export const symbolsById = new Map(symbolGroups.flatMap(({ symbols }) => symbols.map((symbol) => [symbol.id, symbol] as const)));
